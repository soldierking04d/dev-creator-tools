"use strict";

const samples = {
  initial: `-- Widen the customer ID
ALTER TABLE orders
  ALTER COLUMN customer_id TYPE bigint;

-- Add a tracking field
ALTER TABLE orders
  ADD COLUMN tracking_code text;

-- Index recent orders
CREATE INDEX CONCURRENTLY idx_created
  ON orders (created_at);`,
  broken: `-- Large, busy production tables
ALTER TABLE orders
  ALTER COLUMN total TYPE numeric(14, 2);

ALTER TABLE customers
  ALTER COLUMN email SET NOT NULL;

CREATE UNIQUE INDEX customers_email_idx
  ON customers (email);

ALTER TABLE orders DROP COLUMN legacy_id;`,
  clean: `-- Run separately with autocommit enabled
CREATE INDEX CONCURRENTLY orders_created_idx
  ON orders (created_at);

-- Check existing rows after adding a NOT VALID check
ALTER TABLE orders
  VALIDATE CONSTRAINT orders_total_check;`
};

const AX = "ACCESS EXCLUSIVE", SUE = "SHARE UPDATE EXCLUSIVE", SRE = "SHARE ROW EXCLUSIVE";
const severity = score => score >= 67 ? "high" : score >= 33 ? "medium" : "low";
const levels = { high: "High", medium: "Medium", low: "Low" };
const keywords = new Set(("ALTER TABLE IF EXISTS ONLY ADD COLUMN DROP NOT NULL SET DEFAULT CONSTRAINT CHECK VALIDATE VALID UNIQUE PRIMARY KEY FOREIGN REFERENCES CREATE INDEX CONCURRENTLY ON USING TYPE DATA RENAME TO WHERE INCLUDE AND OR IS BEGIN COMMIT ROLLBACK AS IN SELECT FROM LIMIT FOR UPDATE SKIP LOCKED WITH JOIN BY ORDER RESET CASCADE GENERATED ALWAYS").split(" "));
const types = new Set(("INT INTEGER BIGINT SMALLINT TEXT VARCHAR CHARACTER VARYING BOOLEAN BOOL UUID TIMESTAMP TIMESTAMPTZ DATE TIME ZONE INTERVAL NUMERIC DECIMAL REAL FLOAT DOUBLE PRECISION JSONB JSON BYTEA SERIAL BIGSERIAL").split(" "));

// The scanner records original source offsets. Quoted SQL and comments are
// single tokens so punctuation in them never splits a statement or action.
function scan(sql) {
  const tokens = [];
  const word = /[a-z_\u0080-\uffff][a-z_0-9$\u0080-\uffff]*/iy;
  const dollar = /\$(?:[a-z_\u0080-\uffff][a-z_0-9\u0080-\uffff]*)?\$/iy;
  const number = /\d+(?:\.\d+)?/y;
  let i = 0, line = 1, depth = 0, error = "";
  while (i < sql.length) {
    const start = i, ch = sql[i], pair = sql.slice(i, i+2);
    if (/\s/.test(ch)) { if (ch === "\n") line++; i++; continue; }
    let kind = "", closed = true;
    word.lastIndex = number.lastIndex = dollar.lastIndex = i;
    if (pair === "--") {
      kind = "comment";
      i = sql.indexOf("\n", i);
      if (i < 0) i = sql.length;
    } else if (pair === "/*") {
      kind = "comment";
      let nesting = 1;
      i += 2;
      while (i < sql.length && nesting) {
        const next = sql.slice(i, i+2);
        if (next === "/*") { nesting++; i += 2; }
        else if (next === "*/") { nesting--; i += 2; }
        else i++;
      }
      closed = !nesting;
    } else if (ch === "'" || ch === '"' || /^[eE]'$/.test(pair)) {
      const escape = ch !== "'" && ch !== '"';
      if (escape) i++;
      const quote = sql[i++];
      kind = quote === '"' ? "name" : "str";
      closed = false;
      while (i < sql.length) {
        if (escape && sql[i] === "\\") { i = Math.min(i+2,sql.length); continue; }
        if (sql[i++] === quote) {
          if (sql[i] === quote) i++;
          else { closed = true; break; }
        }
      }
    } else if (ch === "$" && dollar.test(sql)) {
      const tag = sql.slice(i, dollar.lastIndex);
      const end = sql.indexOf(tag, dollar.lastIndex);
      closed = end !== -1;
      i = closed ? end+tag.length : sql.length;
      kind = "str";
    } else if (word.test(sql)) {
      i = word.lastIndex;
      const key = sql.slice(start,i).toUpperCase();
      kind = keywords.has(key) ? "kw" : types.has(key) ? "type" : "word";
    } else if (number.test(sql)) { i = number.lastIndex; kind = "num"; }
    else {
      i++;
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (depth < 0 || (ch === ";" && depth)) error ||= "Unbalanced parentheses";
    }
    const raw = sql.slice(start,i);
    if (!closed) error ||= "Unterminated quote or comment";
    tokens.push({raw, key:kind === "str" || kind === "name" ? raw : raw.toUpperCase(), kind, line, start, end:i});
    line += raw.split("\n").length - 1;
  }
  if (depth) error ||= "Unbalanced parentheses";
  return { tokens, error };
}

function splitAt(tokens, separator) {
  const groups = [];
  let depth = 0, part = [];
  for (const t of tokens) {
    if (t.key === "(" || t.key === "[") depth++;
    if (t.key === ")" || t.key === "]") depth--;
    if (t.key === separator && (!depth || separator === ";")) {
      if (part.length || separator === ",") groups.push(part);
      part = [];
    } else part.push(t);
  }
  if (part.length || separator === ",") groups.push(part);
  return groups;
}

const identifier = t => ["word","name","type","kw"].includes(t?.kind) && !/[\r\n]/.test(t.raw);
const match = (ts, start, phrase) => phrase.split(" ").every((w,i) => ts[start+i]?.key === w);
const fragment = (sql, ts) => ts.length ? sql.slice(ts[0].start,ts.at(-1).end) : "";
function relation(ts, i) {
  if (!identifier(ts[i])) return {};
  let table = ts[i++].raw;
  if (ts[i]?.key === "." && identifier(ts[i+1])) { table += "." + ts[i+1].raw; i += 2; }
  return {table, i};
}
function helperName(t, suffix) {
  const base = t.kind === "name" ? t.raw.slice(1,-1).replaceAll('""','"') : t.raw.toLowerCase();
  const chars = Array.from(base);
  // Keep helper names within PostgreSQL's 63-byte identifier limit.
  let stem = base;
  if (chars.length > 12) {
    let hash = 0;
    for (const ch of chars) hash = (Math.imul(hash,31)+ch.codePointAt(0)) >>> 0;
    stem = chars.slice(0,12).join("")+"_"+hash.toString(36);
  }
  return '"' + stem.replaceAll('"','""') + suffix + '"';
}
const review = (line, why = "This pattern is outside the supported rules.", lock = "UNKNOWN") => ({
  line, title:"Manual review required", score:55, lock, detail:why,
  plan:"-- Review manually. No automatic SQL generated."
});

function analyzeIndex(sql, ts, inTransaction) {
  const unique = ts[1].key === "UNIQUE";
  const at = unique ? 2 : 1;
  let i = at+1;
  const concurrent = ts[i]?.key === "CONCURRENTLY";
  if (concurrent) i++;
  if (match(ts,i,"IF NOT EXISTS")) i += 3;
  if (identifier(ts[i]) && ts[i].key !== "ON") i++;
  const line = ts[0].line;
  if (ts[i++]?.key !== "ON") return review(line, "Expected ON and an index target.");
  if (ts[i]?.key === "ONLY") i++;
  const target = relation(ts,i);
  i = target.i;
  if (ts[i]?.key === "USING") i += 2;
  if (!target.table || ts[i]?.key !== "(" || !ts[i+1] || ts[i+1].key === ")" ||
      ts.slice(i).some(t => ["ALTER","CREATE","DROP"].includes(t.key))) return review(line, "Check the index definition and statement separators.");
  const invalid = concurrent && inTransaction;
  const tail = fragment(sql,ts).slice(ts[at].end-ts[0].start);
  return {
    line, table:target.table, lock:concurrent ? SUE : "SHARE",
    title:invalid ? "Concurrent index in transaction" : concurrent ? "Concurrent index build" : "Blocking index build",
    score:invalid ? 99 : concurrent ? 15 : 82,
    detail:(invalid ? "PostgreSQL rejects CREATE INDEX CONCURRENTLY in a transaction block. " :
      concurrent ? "Normal reads and writes can continue. Two scans and waits for older snapshots can add load." :
      "A standard index build blocks writes for the entire build. Use CONCURRENTLY outside a transaction.") +
      (unique ? " Check for duplicates first." : "") + " Check for an invalid index after a failed build.",
    plan:["-- Build independently, outside any transaction. Check for an existing or invalid index.",
      unique ? "-- Verify uniqueness first. Concurrent writes can still cause a duplicate-key failure." : "",
      (concurrent ? fragment(sql,ts) : "CREATE " + (unique ? "UNIQUE " : "") + "INDEX CONCURRENTLY" + tail) + ";"
    ].filter(Boolean).join("\n")
  };
}

function notNullPlan(table, column, name) {
  return `-- Expand after writers supply non-null values and existing NULLs are repaired.
ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (${column} IS NOT NULL) NOT VALID;
-- Validate separately so the scan allows writes.
ALTER TABLE ${table} VALIDATE CONSTRAINT ${name};
-- Contract in separate commits. Keep the validated check through SET NOT NULL.
ALTER TABLE ${table} ALTER COLUMN ${column} SET NOT NULL;
ALTER TABLE ${table} DROP CONSTRAINT ${name};`;
}

function analyzeAction(sql, ts, table, line) {
  const keys = ts.map(t => t.key);
  const has = phrase => ts.some((_,i) => match(ts,i,phrase));
  const raw = fragment(sql,ts);
  const ddl = `ALTER TABLE ${table} `;
  const entry = (title, score, detail, plan, lock = AX) => ({table,line,title,score,detail,plan,lock});
  const manual = () => review(line,"Check syntax, object type and dependencies. Assume the strongest lock until verified.","ACCESS EXCLUSIVE?");
  if (!ts.length || keys.some((k,i) => i && (k === "CREATE" || (k === "ALTER" && keys[i+1] === "TABLE")))) return manual();
  if (match(ts,0,"VALIDATE CONSTRAINT") && identifier(ts[2]) && ts.length === 3) {
    return entry("Constraint validation",18,"Scans existing rows while allowing normal reads and writes. Run separately from ADD CONSTRAINT.",ddl+raw+";",SUE);
  }
  if (keys[0] === "ALTER") {
    const i = keys[1] === "COLUMN" ? 2 : 1;
    if (!identifier(ts[i])) return manual();
    const col = ts[i].raw;
    const typeStart = match(ts,i+1,"SET DATA TYPE") ? i+4 : keys[i+1] === "TYPE" ? i+2 : 0;
    if (typeStart && ts[typeStart]) {
      const using = keys.indexOf("USING",typeStart);
      const type = fragment(sql,ts.slice(typeStart,using < 0 ? undefined : using));
      const shadow = helperName(ts[i],"_new");
      const supported = type && !/[\n\r]/.test(type) && ts.slice(typeStart,using < 0 ? undefined : using).every(t =>
        identifier(t) || t.kind === "num" || ["(",")",",","[","]","."].includes(t.key));
      const plan = supported ? `-- Expand · Check that ${shadow} is unused and the target type accepts the data.
${ddl}ADD COLUMN ${shadow} ${type};
-- Deploy dual writes before backfilling. Rebuild defaults, constraints, indexes and grants.
${using < 0 ? `-- Repeat this batch in separate commits. Verify the cast first.
-- WITH batch AS (
--   SELECT ctid FROM ${table} WHERE ${shadow} IS NULL AND ${col} IS NOT NULL
--   LIMIT 1000 FOR UPDATE SKIP LOCKED
-- )
-- UPDATE ${table} AS dst SET ${shadow} = dst.${col}::${type}
-- FROM batch WHERE dst.ctid = batch.ctid;` : "-- Port the original USING expression to a reviewed, batched backfill and dual writes."}
-- Verify all rows, including skipped locks. Switch readers and keep a rollback window.
-- Contract only after dependency review and retirement of old writers.
-- ${ddl}DROP COLUMN ${col};` : "-- Review this type conversion and plan a shadow column manually.";
      return entry("Column type change",90,"May rewrite the table and rebuild indexes while blocking reads and writes. Binary-compatible changes can be faster. Migrate through a shadow column.",plan);
    }
    if (match(ts,i+1,"SET NOT NULL") && ts.length === i+4) {
      return entry("Enforce NOT NULL",85,"May scan every row under an exclusive lock. A validated CHECK proving non-null values can avoid that scan.",notNullPlan(table,col,helperName(ts[i],"_nn")));
    }
    if (match(ts,i+1,"SET DEFAULT") && ts[i+3] || match(ts,i+1,"DROP DEFAULT") || match(ts,i+1,"DROP NOT NULL")) {
      return entry("Change column metadata",45,"Usually brief, but reads and writes can queue until commit. Review application assumptions.","-- Apply separately after checking writer compatibility.\n"+ddl+raw+";");
    }
    if (match(ts,i+1,"SET STATISTICS")) return entry("Change statistics target",20,"Allows ordinary writes. Check the target and schedule ANALYZE separately.",ddl+raw+";",SUE);
    return manual();
  }
  if (keys[0] === "ADD") {
    const named = keys[1] === "CONSTRAINT";
    const start = named ? 3 : 1;
    const fk = match(ts,start,"FOREIGN KEY");
    const check = keys[start] === "CHECK";
    if (fk || check) {
      if ((named && !identifier(ts[2])) || !keys.includes("(") || (fk && !has("REFERENCES"))) return manual();
      const deferred = match(ts,ts.length-2,"NOT VALID");
      const name = named ? ts[2].raw : fk ? '"review_fk"' : '"review_check"';
      const add = named ? raw : "ADD CONSTRAINT "+name+" "+fragment(sql,ts.slice(1));
      const plan = `-- Expand · Check for name collisions and prepare writers for enforcement.
${ddl}${add}${deferred ? "" : " NOT VALID"};
-- Repair existing violations before a separate validation.
${ddl}VALIDATE CONSTRAINT ${name};`;
      return entry(fk ? "Add foreign key" : "Add check constraint",deferred ? 48 : fk ? 75 : 86,
        (fk ? "Blocks writes on both referencing and referenced tables. " : "Blocks reads and writes. ") +
        (deferred ? "NOT VALID defers scanning old rows but enforces new writes." : "Use NOT VALID to move the existing-row scan to a separate validation."),plan,fk ? SRE : AX);
    }
    if (named || ["PRIMARY","UNIQUE","EXCLUDE","LIKE"].includes(keys[1])) {
      if (keys[start] === "UNIQUE" || match(ts,start,"PRIMARY KEY")) {
        const attached = has("USING INDEX");
        const columns = ts.slice(start+(keys[start] === "UNIQUE" ? 1 : 2));
        const simple = columns[0]?.key === "(" && columns.at(-1)?.key === ")" && columns.slice(1,-1).every((t,i)=> i%2 ? t.key === "," : identifier(t));
        const constraint = named ? ts[2]?.raw : '"review_unique"';
        const plan = attached ? ddl+raw+";" : simple && constraint ?
          `-- Verify duplicates, nullability and index eligibility before building.
CREATE UNIQUE INDEX CONCURRENTLY "review_index" ON ${table} ${fragment(sql,columns)};
-- Contract in a separate short transaction. Prepare NOT NULL first for primary keys.
${ddl}ADD CONSTRAINT ${constraint} ${keys[start] === "UNIQUE" ? "UNIQUE" : "PRIMARY KEY"} USING INDEX "review_index";` :
          "-- Review index eligibility. Build a compatible unique index concurrently before attaching it.";
        return entry("Add key constraint",attached ? 58 : 88,"Building a backing index can block all traffic. Attaching an existing index still needs a lock and may check nullability.",plan);
      }
      return manual();
    }
    let i = keys[1] === "COLUMN" ? 2 : 1;
    if (match(ts,i,"IF NOT EXISTS")) i += 3;
    if (!identifier(ts[i]) || !identifier(ts[i+1])) return manual();
    const col = ts[i].raw;
    const boundary = keys.findIndex((k,n)=> n>i && ["DEFAULT","NOT","NULL","GENERATED","UNIQUE","PRIMARY","REFERENCES","CHECK","CONSTRAINT"].includes(k));
    const type = fragment(sql,ts.slice(i+1,boundary < 0 ? undefined : boundary));
    const def = keys.indexOf("DEFAULT",i+1);
    const nn = has("NOT NULL");
    const complex = ["GENERATED","PRIMARY","UNIQUE","CHECK","REFERENCES","CONSTRAINT","SERIAL","BIGSERIAL","SMALLSERIAL","SERIAL4","SERIAL8","SERIAL2"].some(k => keys.includes(k));
    const defaultEnd = match(ts,ts.length-2,"NOT NULL") ? ts.length-2 : ts.length;
    const simpleDefault = def >= 0 && (
      (defaultEnd === def+2 && (["num","str"].includes(ts[def+1]?.kind) ||
        ["TRUE","FALSE","NULL","CURRENT_TIMESTAMP","CURRENT_DATE"].includes(keys[def+1]))) ||
      (defaultEnd === def+4 && match(ts,def+1,"NOW ( )"))
    );
    if (!type || (def >= 0 && !ts[def+1])) return manual();
    if (complex || (def >= 0 && !simpleDefault) || (nn && (def < 0 || keys[def+1] === "NULL"))) {
      const plan = complex ? "-- Separate column, generation and constraint changes. Review identity, sequence and dependency semantics manually." :
        `-- Expand · Add a nullable field first. Verify the name is unused.
${ddl}ADD COLUMN ${col} ${type};
${def < 0 ? "-- Choose a business-safe value for new and existing rows." : ddl+"ALTER COLUMN "+col+" SET DEFAULT "+fragment(sql,ts.slice(def+1,match(ts,ts.length-2,"NOT NULL") ? -2 : undefined))+";"}
-- Deploy compatible writers. Backfill old rows in small committed batches and verify.
${nn ? notNullPlan(table,col,helperName(ts[i],"_nn")) : "-- Contract after new readers are deployed and the backfill is verified."}`;
      return entry("Add column with extra work",88,"A volatile default can rewrite every row. Required values, generated fields and constraints may scan data or fail on populated tables.",plan);
    }
    return entry("Add column",45,"Typically a metadata change on PostgreSQL 16. Even a fast ADD COLUMN must wait for exclusive access and can queue other sessions.","-- Expand in its own short transaction. Deploy readers after the column exists.\n"+ddl+raw+";");
  }
  if (keys[0] === "DROP" || keys[0] === "RENAME") {
    return entry(keys[0] === "DROP" ? "Destructive drop" : "Rename object",keys[0] === "DROP" ? 96 : 78,
      "Blocks reads and writes. Existing clients or dependencies may break immediately. Check backups and wait for old application versions to drain.",
      "-- Expand with a compatible replacement. Dual-write, backfill and switch readers.\n-- Contract only after dependency and rollback checks. Destructive SQL withheld.");
  }
  return manual();
}

function analyzeSQL(input) {
  const sql = input.replace(/\r\n?/g,"\n");
  const large = sql.length > 150000;
  const parsed = large ? {tokens:[],error:"Input exceeds 150,000 characters. Split it into smaller migrations"} : scan(sql);
  const statements = splitAt(parsed.tokens.filter(t => t.kind !== "comment"),";");
  const findings = [];
  let transaction = false, controls = false, rollback = false;
  if (statements.length > 300 || parsed.tokens.filter(t => t.key === ",").length > 1500) {
    parsed.error = "Too many statements or list items. Split the migration into smaller parts";
  }
  if (parsed.error) findings.push(review(1,parsed.error+". Fix the input before analysis."));
  else for (const ts of statements) {
    const head = ts[0].key, line = ts[0].line;
    if (head === "BEGIN" || match(ts,0,"START TRANSACTION")) { transaction = controls = true; continue; }
    if (transaction && ["SAVEPOINT","RELEASE"].includes(head)) continue;
    if (["COMMIT","END","ROLLBACK","ABORT"].includes(head)) {
      const next = ["TRANSACTION","WORK"].includes(ts[1]?.key) ? 2 : 1;
      if (head === "ROLLBACK" || head === "ABORT") rollback = true;
      if (ts[next]?.key !== "TO") transaction = match(ts,next,"AND CHAIN");
      controls = true;
      continue;
    }
    if (match(ts,0,"CREATE INDEX") || match(ts,0,"CREATE UNIQUE INDEX")) {
      findings.push(analyzeIndex(sql,ts,transaction));
      continue;
    }
    if (!match(ts,0,"ALTER TABLE")) { findings.push(review(line)); continue; }
    let i = 2;
    if (match(ts,i,"IF EXISTS")) i += 2;
    if (ts[i]?.key === "ONLY") i++;
    const target = relation(ts,i);
    if (!target.table || !ts[target.i] || target.table.length>512) { findings.push(review(line,"Check the table name and ALTER action.")); continue; }
    const table = (i>2 ? ts.slice(2,i).map(t=>t.key).join(" ")+" " : "") + target.table;
    const group = splitAt(ts.slice(target.i),",").map((action,n) =>
      analyzeAction(sql,action,table,n ? action[0]?.line || line : line));
    if (group.length > 1) {
      const locks = [SUE,SRE,AX,"ACCESS EXCLUSIVE?"];
      const strongest = group.reduce((a,b) => locks.indexOf(b.lock)>locks.indexOf(a.lock) ? b : a);
      for (const item of group) {
        item.detail += " Combined ALTER uses the strongest lock. Review dependencies before splitting actions.";
        item.lock = strongest.lock;
        item.score = Math.max(item.score,strongest.score);
      }
    }
    for (const item of group) {
      if (transaction && item.lock.startsWith(AX)) {
        item.score = Math.max(72,item.score);
        item.detail += " The explicit transaction can hold this lock until commit.";
      }
      // ONLY and IF EXISTS apply to ALTER TABLE, not SELECT or CREATE INDEX.
      if (i>2 && /WITH batch|CREATE UNIQUE INDEX/.test(item.plan)) {
        item.plan = "-- Review inheritance and conditional existence before rewriting this operation.";
      }
      findings.push(item);
    }
  }
  const score = findings.length ? findings.reduce((max,f) => Math.max(max,f.score),0) : null;
  for (const item of findings) item.severity = severity(item.score);
  const executable = findings.some(f=>/^(ALTER TABLE|CREATE )/m.test(f.plan));
  const plan = !findings.length ? "" : [
    "-- Review each phase separately in a dedicated autocommit session.",
    ...(controls ? ["-- Original transaction boundaries are omitted. Recheck atomicity and execution order."] : []),
    ...(executable ? ["-- Check generated names and dependencies. Stop on error.","SET lock_timeout = '2s';"] : []),
    ...findings.map((f,i)=>`\n-- ${i+1}. ${f.title} · line ${f.line}\n${f.plan}`),
    ...(executable ? ["\nRESET lock_timeout;"] : [])
  ].join("\n");
  const blocked = findings.some(f=>f.lock === "UNKNOWN" || f.lock.endsWith("?"));
  return {score, severity:score === null ? null : severity(score), findings,
    plan:rollback ? "-- Rollback detected. Isolate intended changes before generating SQL.\n-- Run concurrent index builds outside any transaction." :
      blocked ? "-- Resolve all unsupported or incomplete statements before generating SQL.\n"+
      findings.filter(f=>f.lock.includes("?") || f.lock === "UNKNOWN").map(f=>"-- Line "+f.line+" · "+f.detail).join("\n") : plan,
    statements:statements.length, tokens:parsed.tokens};
}

if (typeof module !== "undefined") module.exports = {analyzeSQL, samples};

if (typeof document !== "undefined") {
  const el = id => document.getElementById(id);
  const editor = el("sql");
  const svgIcon = (symbol, extra="") => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("class","icon "+extra);
    svg.setAttribute("aria-hidden","true");
    const use = document.createElementNS(svg.namespaceURI,"use");
    use.setAttribute("href","#"+symbol);
    svg.append(use);
    return svg;
  };
  function node(tag, cls, text) {
    const item = document.createElement(tag);
    item.className = cls;
    item.textContent = text;
    return item;
  }
  function paint(target, source, tokens) {
    const parts = document.createDocumentFragment();
    let cursor = 0;
    if (tokens.length < 12000) for (const t of tokens) {
      if (!t.kind) continue;
      parts.append(source.slice(cursor,t.start),node("span",t.kind === "word" ? "name" : t.kind,t.raw));
      cursor = t.end;
    }
    parts.append(source.slice(cursor));
    target.replaceChildren(parts);
  }
  function syncScroll() {
    el("highlight").scrollTop = el("lines").scrollTop = editor.scrollTop;
    el("highlight").scrollLeft = editor.scrollLeft;
  }
  const numbers = n => Array.from({length:n},(_,i)=>i+1).join("\n");
  let current, feedbackTimer;
  function render() {
    const source = editor.value;
    current = analyzeSQL(source);
    const {score,severity:level,findings,plan,statements,tokens} = current;
    const lineCount = source.split("\n").length;
    paint(el("highlight"),source+"\n",tokens);
    el("lines").textContent = numbers(lineCount);
    syncScroll();
    el("stats").textContent = `${statements} statement${statements === 1 ? "" : "s"}   ·   ${lineCount} line${lineCount === 1 ? "" : "s"}`;
    el("score").textContent = score ?? "–";
    el("bands").setAttribute("visibility",level ? "visible" : "hidden");
    el("marker").setAttribute("transform",`rotate(${(score || 0)*1.8} 80 80)`);
    el("level").className = level || "";
    el("level").textContent = level ? levels[level]+" risk" : "Ready to analyze";
    const worst = findings.find(f=>f.score === score);
    el("impact").textContent = !level ? "Paste DDL or load a sample." :
      worst.score === 99 ? "Invalid transaction boundary." :
      worst.lock === "UNKNOWN" || worst.lock.endsWith("?") ? "Check unsupported or incomplete SQL." :
      level === "low" ? "Normal reads and writes can continue." :
      [SRE,"SHARE"].includes(worst.lock) ? "May block concurrent writes." :
      level === "medium" ? "Brief exclusive lock possible." : "May block reads and writes.";
    const counts = el("counts");
    counts.replaceChildren();
    for (const [key,label] of Object.entries(levels)) {
      const count = findings.filter(f=>f.severity === key).length;
      const badge = node("span","",count+" "+label);
      badge.prepend(node("i",key,""));
      counts.append(badge);
    }
    const list = el("findings");
    list.replaceChildren();
    list.scrollTop = 0;
    if (!level) list.append(node("p","empty","Lock levels and statement details will appear here."));
    for (const f of findings) {
      const row = document.createElement("details");
      const summary = document.createElement("summary");
      const icon = node("span","signal "+f.severity,"");
      icon.append(svgIcon({high:"danger",medium:"warn",low:"check"}[f.severity]));
      const info = node("span","finding","");
      info.append(node("strong","",f.title),node("code",f.severity,f.lock));
      summary.setAttribute("aria-label",`${levels[f.severity]} risk, ${f.title}, ${f.lock}, line ${f.line}`);
      summary.append(icon,info,node("span","location","Line "+f.line),svgIcon("chevron","arrow"));
      row.append(summary,node("p","",(f.table ? f.table+" · " : "")+f.detail));
      list.append(row);
      row.addEventListener("toggle",()=>{
        if (row.open && row.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom)
          list.scrollTop += row.getBoundingClientRect().top-list.getBoundingClientRect().top;
      });
    }
    const output = plan || "-- Add a migration above to generate a plan.";
    paint(el("output"),output,scan(output).tokens);
    el("output-lines").textContent = numbers(output.split("\n").length);
    el("output").parentElement.scrollTo(0,0);
    el("copy").disabled = !plan;
    resetFeedback();
  }
  function resetFeedback() {
    clearTimeout(feedbackTimer);
    el("feedback").textContent = "";
    el("copy").querySelector("span").textContent = "Copy SQL";
  }
  function load(value) {
    editor.value = value;
    editor.setSelectionRange(0,0);
    editor.scrollTo(0,0);
    render();
  }
  editor.addEventListener("input",render);
  editor.addEventListener("scroll",syncScroll);
  el("broken").onclick = () => load(samples.broken);
  el("clean").onclick = () => load(samples.clean);
  el("clear").onclick = () => { load(""); editor.focus(); };
  el("guide").onclick = () => el("info").showModal();
  el("copy").onclick = async () => {
    const value = current.plan;
    let copied = false;
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(el("output"));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      try { copied = document.execCommand("copy"); } catch { /* Keep manual selection. */ }
      if (copied) selection.removeAllRanges();
    }
    if (value !== current.plan) return;
    resetFeedback();
    if (copied) el("copy").querySelector("span").textContent = "Copied!";
    else el("feedback").textContent = "Copy blocked. The plan is selected. Press Ctrl+C or ⌘C.";
    feedbackTimer = setTimeout(resetFeedback,3000);
  };
  load(samples.initial);
}
