"use strict";

const BROKEN = `{
  "mcpServers": {
    "github": {
      "command": "github-mcp-server",
      "env": {
        "GITHUB_TOKEN": "demo-not-a-real-token"
      }
    },
    "filesystem": {
      "command": "npx",
      "args": [
        "@modelcontextprotocol/server-filesystem",
        "/"
      ]
    },
    "shell": {
      "command": "mcp-shell",
      "args": ["--allow", "*"]
    }
  }
}`;
const CLEAN = JSON.stringify({
  mcpServers: {
    github: { command: "github-mcp-server", env: { GITHUB_TOKEN: "${env:GITHUB_TOKEN}" } },
    filesystem: { command: "mcp-server-filesystem", args: ["/srv/project/docs"] },
    shell: { command: "mcp-shell", args: ["--allow", "pwd"] }
  }
}, null, 2);

const rules = {
  secret: {
    title: "Hardcoded credential", icon: "key", severity: "critical",
    fix: "Rotate the exposed credential. Inject it at runtime using a secret store or a reference supported by your client."
  },
  root: {
    title: "Root filesystem mount", icon: "folder", severity: "critical",
    fix: "A server may reach the entire drive. Grant only the required project directory and mount it read-only when possible."
  },
  shell: {
    title: "Wildcard shell access", icon: "shell", severity: "critical",
    fix: "Replace wildcard permissions with an explicit list of commands and fixed arguments. Avoid passing untrusted input to a shell."
  },
  package: {
    title: "Unpinned package version", icon: "box", severity: "warning",
    fix: "A future launch could run different code. Pin the npx package to a reviewed exact version or use a verified local binary."
  }
};

const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const compact = key => key.toLowerCase().replace(/[^a-z0-9]/g, "");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const limit = 512 * 1024;
const tokenPattern = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

// JSON.parse validates syntax first. Index the original tokens so escaped keys,
// repeated values and compact JSON all point to the correct source line.
function indexJSON(text, config) {
  const tokens = text.matchAll(tokenPattern);
  let line = 1, cursor = 0;
  const positions = new WeakMap();
  function next() {
    const token = tokens.next().value;
    for (; cursor < token.index; cursor++) if (text[cursor] === "\n") line++;
    cursor += token[0].length;
    return token[0];
  }
  function visit(value, depth) {
    if (depth > 80) throw new Error("Nesting exceeds 80 levels.");
    next();
    if (value === null || typeof value !== "object") return;
    const keys = new Map();
    positions.set(value, keys);
    const array = Array.isArray(value);
    for (let i = 0; ; i++) {
      let lookahead = cursor;
      while (/\s/.test(text[lookahead])) lookahead++;
      if (text[lookahead] === (array ? "]" : "}")) { next(); break; }
      if (i) next();
      const key = array ? String(i) : JSON.parse(next());
      if (keys.has(key)) throw new Error(`Duplicate JSON key on line ${line}. Remove the duplicate to audit.`);
      if (!array) next();
      const before = line;
      let offset = cursor;
      while (/\s/.test(text[offset])) offset++;
      const start = before + (text.slice(cursor, offset).match(/\n/g) || []).length;
      keys.set(key, start);
      visit(value[key], depth + 1);
    }
  }
  visit(config, 0);
  return positions;
}

const sensitive = /(?:token|apikey|accesskey(?:id)?|privatekey|secret(?:key)?|password|passwd|passphrase|githubpat|authorization|credentials?|cookie|auth|bearer|connectionstring|dsn|clientkey|authkey)$/;
function literal(value) {
  const raw = value.trim().replace(/^(?:bearer|basic|token)\s+/i, "").trim().replace(/^(['"])(.*)\1$/, "$2");
  return !!raw && !/^(?:\$\{[\w:.-]+\}|\$[a-z_]\w*|%[\w]+%|\{\{\s*[\w:.-]+\s*\}\}|<[\w .-]+>|\*{3,}|\[redacted\])$/i.test(raw);
}
function credential(key, value, previous) {
  if (!literal(value)) return false;
  if (sensitive.test(key) || /^(?:pat|key)$/.test(key) ||
      (/^-/.test(previous) && sensitive.test(compact(previous)))) return true;
  if (/(?:\b(?:gh[pousr]_|github_pat_|sk-|sk_live_|xox[baprs]-|AKIA|glpat-)[\w-]{8,}|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----)/i.test(value)) return true;
  if (/^(?:Bearer|Basic)\s+\S+/i.test(value)) return true;
  const userinfo = value.match(/:\/\/[^/\s@:]*:([^/@\s]+)@/);
  if (userinfo && literal(userinfo[1])) return true;
  const query = value.indexOf("?");
  if (query >= 0) {
    for (const [param, part] of new URLSearchParams(value.slice(query + 1).split("#")[0])) {
      if ((sensitive.test(compact(param)) || /^key$/i.test(param)) && literal(part)) return true;
    }
  }
  for (const m of value.matchAll(/(?:^|[;\s])([-\w.]+)(?:[:=]\s*|\s+)(?:(?:Bearer|Basic)\s+)?([^\s;]+)/gi)) {
    if (sensitive.test(compact(m[1])) && literal(m[2])) return true;
  }
  return false;
}
function broadPath(value) {
  const path = value.trim().replace(/^["']|["']$/g, "").replace(/\\/g, "/")
    .replace(/^file:\/\/(?:localhost)?/i, "");
  const source = path.replace(/^([a-z]:)?(\/[^:]*):.*$/i, "$1$2");
  if (!/^(?:[a-z]:)?\//i.test(source)) return false;
  let depth = 0;
  for (const part of source.replace(/^[a-z]:/i, "").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") depth = Math.max(0, depth - 1);
    else if (!/^\*{1,2}$/.test(part)) depth++;
  }
  return depth === 0;
}
function rootMount(key, value, context) {
  if (/^(?:url|uri|endpoint|target|destination|containerpath|command|description)$/.test(key)) return false;
  if (/^(?:args?|mounts?|volumes?|paths?|roots?|allowedpaths|allowedroots|directories|alloweddirectories|directory|directorypath|source|src|hostpath|cwd|filesystem|workspaceroot|rootdir|rootpath|binds?|fsroots?|allowedroot|allowedpath|alloweddirs?|host|hostroot)$/.test(key) ||
      context.some(k => /^(?:mounts?|volumes?|binds?|filesystem)$/.test(k))) {
    if (broadPath(value)) return true;
  }
  return /^(?:--?(?:volume|mount|root|path|directory|dir|allow-dir|allowed-directory|allowed-path|bind)[= ]|-v=?)/i.test(value)
    ? broadPath(value.replace(/^(?:--?[\w-]+[= ]|-v=?)/, "")) || bindSource(value)
    : bindSource(value);
}
function bindSource(value) {
  const match = value.match(/(?:^|[,=\s])(?:source|src)=([^,\s]+)/i);
  return !!match && broadPath(match[1]);
}
function wildcard(key, value, context, previous, command) {
  if (!value.includes("*")) return false;
  const permission = /^(?:allow(?:ed)?(?:shell|commands?|tools?|patterns?|executables?|operations?|programs?)?|commands?(?:allowlist|whitelist)?|shell(?:commands?|allowlist)?|allowlist|whitelist|execute|exec|permissions?|bash|terminal|tools?)$/;
  if ([...context, key].some(k => /^(?:deny|disallow|deniedcommands|denylist|blocklist|excludedtools|disabledtools)$/.test(k))) return false;
  if (/^(?:shell|exec)(?:allow(?:ed)?commands?|whitelist)$/.test(key)) return true;
  if (/^(?:args|command)$/.test(key) && /(?:^|\s)--(?:allow(?:ed)?(?:-commands?|-shell)?|exec|shell)(?:[=\s]+)\S*\*/i.test(value)) return true;
  if (permission.test(key) || context.some(k => permission.test(k))) return true;
  if (/^(?:--?(?:allow|command|exec|shell|whitelist)|(?:bash|shell|exec)\()/i.test(value)) return true;
  if (key !== "args") return false;
  if (/^--(?:deny|block|exclude)/i.test(previous)) return false;
  return /^--?(?:allow|command|exec|shell|whitelist)/i.test(previous) ||
    /(?:^|[/\\-])(?:bash|sh|zsh|fish|cmd|powershell|pwsh|shell|terminal)(?:\.exe)?$/i.test(command) ||
    /^(?:\*{1,2}|(?:bash|shell)\(.*\*\))$/i.test(value);
}

function analyze(raw) {
  const invalid = (message, status = "Invalid configuration") =>
    ({ valid: false, status, message, findings: [], servers: 0, score: null, tone: "idle" });
  if (raw.length > limit) return invalid("Use a configuration under 512 KiB.", "Input too large");
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text.trim()) return invalid("Paste claude_desktop_config.json or mcp.json, or load a sample.", "Ready to audit");
  let config, positions;
  try { config = JSON.parse(text); }
  catch (error) {
    const location = error.message.match(/line (\d+) column (\d+)/);
    return invalid(location ? `Check line ${location[1]}, column ${location[2]}.` : "Check the quotes, commas and brackets.", "Invalid JSON");
  }
  try { positions = indexJSON(text, config); }
  catch (error) {
    return invalid(/^(?:Duplicate JSON key|Nesting exceeds)/.test(error.message) ? error.message : "Check the JSON structure.");
  }
  const groups = ["mcpServers", "servers"].filter(k => isObject(config) && Object.hasOwn(config, k));
  if (!groups.length || groups.some(k => !isObject(config[k]))) return invalid('Expected an "mcpServers" or "servers" object.');
  const findings = [];
  let servers = 0;
  for (const group of groups) {
    for (const [name, server] of Object.entries(config[group])) {
      servers++;
      if (!name.trim() || !isObject(server) ||
          !["command","url","serverUrl","httpUrl"].some(k => typeof server[k] === "string" && server[k].trim()) ||
          ["command","url","serverUrl","httpUrl"].some(k => Object.hasOwn(server,k) && (typeof server[k] !== "string" || !server[k].trim())) ||
          (Object.hasOwn(server,"args") && (!Array.isArray(server.args) || server.args.some(a => typeof a !== "string"))) ||
          ["env","headers"].some(k => Object.hasOwn(server,k) && !isObject(server[k]))) {
        return invalid(`Check server #${servers}. Provide a command or URL, string arguments, and object-shaped env and headers.`);
      }
      const command = server.command || "";
      const args = server.args || [];
      const packageIndex = /(?:^|[/\\])npx(?:\.cmd)?$/i.test(command) ?
        args.findIndex(a => /^(?:@[\w.-]+\/)?\w[\w.-]*(?:@.*)?$/.test(a)) : -1;
      function walk(parent, path = "", context = []) {
        for (const [field, child] of Object.entries(parent)) {
          const array = Array.isArray(parent);
          const key = array ? context.at(-1) : compact(field);
          const place = path + (array ? `[${field}]` : (path ? "." : "") + field);
          const line = positions.get(parent).get(field);
          const add = rule => findings.push({ rule, server: servers, name, place, line, ...rules[rule] });
          const mountEntry = !array && /^(?:mounts|volumes|binds)$/.test(context.at(-1)) && /^(?:[a-z]:)?[/\\]/i.test(field);
          if (mountEntry && broadPath(field)) add("root");
          if (child && typeof child === "object") {
            walk(child, place, [...context, key]);
            continue;
          }
          if (typeof child !== "string" && typeof child !== "number") continue;
          const value = String(child).trim();
          const previous = array && typeof parent[field - 1] === "string" ? parent[field - 1] : "";
          if (credential(key, value, previous)) add("secret");
          if (!mountEntry && rootMount(key, value, context)) add("root");
          if (wildcard(key, value, context, previous, command)) add("shell");
          if (parent === args && Number(field) === packageIndex && !/@\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(value)) add("package");
        }
      }
      walk(server);
    }
  }
  if (!servers) return invalid("Add at least one server to start the audit.", "No servers");
  findings.sort((a,b) => a.severity.localeCompare(b.severity) || a.line - b.line);
  const critical = findings.filter(f => f.severity === "critical").length;
  const warnings = findings.length - critical;
  const score = Math.min(100, critical * 25 + warnings * 15);
  return { valid: true, findings, servers, score, critical, warnings,
    tone: critical ? "critical" : warnings ? "warning" : "pass",
    status: critical ? "High risk" : warnings ? "Review needed" : "No risks detected",
    message: `${plural(findings.length, "finding")} across ${plural(servers, "server")}` };
}

// Only constants and computed numbers enter the clipboard. Even server names
// and input-derived parser messages could contain credentials.
function report(result) {
  if (!result.valid) return "";
  return [`MCP Config Auditor — ${result.status} (${result.score}/100)`, result.message,
    ...result.findings.map(f => `[${f.severity.toUpperCase()}] Server #${f.server}, line ${f.line}: ${f.title}\n${f.fix}`),
    "Static checks only. Configuration values and custom names omitted."].join("\n\n");
}

// Reindent validated tokens without changing numeric precision, key order or escapes.
function formatJSON(text) {
  let depth = 0, previous = "", output = "";
  for (const [token] of text.matchAll(tokenPattern)) {
    const closing = token === "}" || token === "]";
    const opened = previous === "{" || previous === "[";
    if (closing) depth--;
    if (previous === "," || closing !== opened) output += "\n" + "  ".repeat(depth);
    output += token === ":" ? ": " : token;
    if (token === "{" || token === "[") depth++;
    previous = token;
  }
  return output;
}

if (typeof module !== "undefined") module.exports = { analyze, report, formatJSON, BROKEN, CLEAN };
if (typeof document !== "undefined") setup();


function setup() {
  const byId = id => document.getElementById(id);
  const input = byId("input"), highlight = byId("highlight"), numbers = byId("numbers");
  const filters = byId("filters"), list = byId("findings"), copy = byId("copy");
  let result, timer, activeFilter;
  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#" + name);
    svg.append(use);
    return svg;
  }
  function notify(text) {
    clearTimeout(timer);
    byId("toast").textContent = text;
    byId("toast").hidden = false;
    timer = setTimeout(() => { byId("toast").hidden = true; }, 2700);
  }
  function syncScroll() {
    numbers.parentElement.scrollTop = input.scrollTop;
    highlight.parentElement.scrollTop = input.scrollTop;
    highlight.parentElement.scrollLeft = input.scrollLeft;
  }
  function paint(lines) {
    const marked = new Map();
    for (const f of result.findings) if (!marked.has(f.line)) marked.set(f.line, f.severity);
    const code = document.createDocumentFragment(), gutter = document.createDocumentFragment();
    const simple = lines.length > 3000 || input.value.length > 100000;
    if (simple) {
      highlight.textContent = input.value + "\n";
      numbers.textContent = lines.length > 20000 ? "" : lines.map((_,i) => i+1).join("\n");
      syncScroll();
      return;
    }
    lines.forEach((line, i) => {
      const tone = marked.get(i+1);
      const type = tone ? "flag " + tone : "";
      gutter.append(element("span", type, i+1));
      const row = element("span", type);
      let start = 0;
      for (const m of line.matchAll(/"(?:[^"\\]|\\.)*"|\b(?:true|false|null|-?\d+(?:\.\d+)?)\b/g)) {
        row.append(line.slice(start, m.index));
        start = m.index + m[0].length;
        const tag = m[0][0] !== '"' ? "em" : /^\s*:/.test(line.slice(start)) ? "b" : "i";
        row.append(element(tag, "", m[0]));
      }
      row.append(line.slice(start));
      code.append(row);
    });
    numbers.replaceChildren(gutter);
    highlight.replaceChildren(code);
    syncScroll();
  }
  function unmark() {
    highlight.querySelector(".current")?.classList.remove("current");
  }
  function renderList() {
    list.replaceChildren();
    unmark();
    for (const btn of filters.children) btn.setAttribute("aria-pressed", btn.dataset.filter === activeFilter);
    if (!result.findings.length) {
      const empty = element("div", "empty " + result.tone);
      empty.append(icon(result.valid ? "shield" : "braces"), element("p", "", result.valid ?
        "No matching risks found. Review server permissions and runtime behavior before use." :
        "Paste a JSON configuration with an mcpServers or servers object to see findings here."));
      list.append(empty);
      return;
    }
    const matches = result.findings.filter(f => activeFilter === "all" || f.severity === activeFilter);
    for (const [i,f] of matches.slice(0,200).entries()) {
      const item = element("div", "finding " + f.severity);
      const btn = element("button");
      const tile = element("span","tile");
      tile.append(icon(f.icon));
      const description = element("span", "description");
      description.append(element("strong","", f.title), element("small","", `${f.name} · ${f.place}`));
      btn.append(tile, description, element("span", "lineNo", `Ln ${f.line}`), icon("down"));
      const fix = element("p", "fix");
      fix.append(element("strong", "", f.severity === "critical" ? "Critical. " : "Warning. "), f.fix);
      fix.hidden = true;
      fix.id = "detail-" + i;
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", fix.id);
      btn.addEventListener("click", () => {
        const opening = fix.hidden;
        unmark();
        for (const other of list.querySelectorAll('[aria-expanded="true"]')) {
          other.setAttribute("aria-expanded","false");
          other.nextElementSibling.hidden = true;
        }
        if (!opening) return;
        btn.setAttribute("aria-expanded","true");
        fix.hidden = false;
        highlight.children[f.line - 1]?.classList.add("current");
        input.scrollTop = Math.max(0, (f.line - 1) * parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight/2 + 25);
        syncScroll();
        if (fix.offsetHeight + item.getBoundingClientRect().top + btn.offsetHeight > list.getBoundingClientRect().bottom)
          list.scrollTop += fix.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
      });
      item.append(btn, fix);
      list.append(item);
    }
    if (matches.length > 200) list.append(element("p", "hint", "Showing the first 200. Copy the report for all findings."));
    list.scrollTop = 0;
  }
  function update() {
    const text = input.value;
    result = analyze(text);
    const lines = text.split("\n");
    paint(lines);
    byId("validation").className = result.valid ? "pass" : text.trim() ? "warning" : "idle";
    byId("validation").textContent = result.valid ? "Valid JSON" : result.status;
    byId("metadata").textContent = ([BROKEN,CLEAN].includes(text) ? "Sample   ·   " : "") + (result.valid ? plural(result.servers, "server") + "   ·   " : "") + plural(lines.length, "line");
    byId("score").className = "score " + result.tone;
    byId("points").textContent = result.score ?? "—";
    byId("arc").setAttribute("stroke-dasharray", `${result.score || (result.valid ? 100 : 0)} 100`);
    byId("level").textContent = result.status;
    byId("summary").textContent = result.message;
    byId("help").textContent = result.findings.length ? "Select a finding to see the affected line and fix." : "Static checks only. No servers or commands are run.";
    copy.disabled = !result.valid;
    byId("format").disabled = !result.valid;
    activeFilter = "all";
    filters.replaceChildren();
    if (result.findings.length) {
      for (const [filter,label,count] of [["all","All findings",result.findings.length],["critical","Critical",result.critical],["warning","Warning",result.warnings]]) {
        const tab = element("button", filter);
        tab.dataset.filter = filter;
        if (filter !== "all") tab.append(element("span","dot"));
        tab.append(label, element("span","count",count));
        tab.disabled = count === 0;
        tab.addEventListener("click", () => { activeFilter = filter; renderList(); });
        filters.append(tab);
      }
    }
    renderList();
  }
  function load(text) {
    input.value = text;
    input.setSelectionRange(0,0);
    input.scrollTop = input.scrollLeft = 0;
    update();
  }
  input.addEventListener("paste", event => {
    if ((input.value === BROKEN || input.value === CLEAN) && input.selectionStart === input.selectionEnd &&
        /^\s*\{/.test(event.clipboardData?.getData("text/plain") || "")) input.select();
  });
  input.addEventListener("input", update);
  input.addEventListener("scroll", syncScroll);
  byId("broken").onclick = () => load(BROKEN);
  byId("clean").onclick = () => load(CLEAN);
  byId("clear").onclick = () => { load(""); input.focus(); };
  byId("format").onclick = () => {
    const formatted = formatJSON(input.value);
    if (formatted.length > limit) return notify("Formatted output exceeds the editor limit.");
    load(formatted);
    notify("JSON formatted");
  };
  copy.onclick = async () => {
    const text = report(result);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = element("textarea");
      area.className = "clipboard";
      area.value = text;
      document.body.append(area);
      area.select();
      let copied = false;
      try { copied = document.execCommand("copy"); }
      catch { /* Clipboard access blocked by browser. */ }
      area.remove();
      copy.focus();
      if (!copied) return notify("Clipboard blocked. Allow clipboard access and retry.");
    }
    notify("Redacted report copied");
  };
  for (const rule of Object.values(rules)) {
    const row = element("p");
    row.append(element("strong", "", rule.title + ". "), rule.fix);
    byId("ruleList").append(row);
  }
  byId("guide").onclick = () => byId("rules").showModal();
  byId("dismiss").onclick = () => byId("rules").close();
  load(BROKEN);
}

