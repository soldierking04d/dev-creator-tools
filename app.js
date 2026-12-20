'use strict';
const $ = id => document.getElementById(id);
const icons = {
  book: 'M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  terminal: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2 M6 9l3 3-3 3m6 0h5',
  video: 'M2 9h20v10q0 2-2 2H4q-2 0-2-2zM2 9l-1-4 19-4 1 4zM6 4l3 3m4-4 3 3',
  database: 'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0',
  shield: 'M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6zM8 12l3 3 5-6',
  file: 'M14 2H5v20h14V7l-5-5v6h5M9 12h6m-6 4h6',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  layers: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  spark: 'm10 3 2.5 7.5L20 13l-7.5 2.5L10 23l-2.5-7.5L0 13l7.5-2.5zM19 1v6m-3-3h6',
  box: 'm2 7 10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
  external: 'M14 3h7v7m0-7L10 14m0-10H4v16h16v-6',
  copy: 'M8 8h13v13H8zM4 16H3V3h13v1',
  github: 'M8 22v-4c-4 1-4-2-6-2m14 6v-4q0-1-1-2c5-1 7-3 7-7q0-2-2-4l-.2-3-4 1a14 14 0 0 0-8 0L4 2v3Q2 7 2 9c0 4 2 6 7 7q-1 1-1 2'
};
function icon(key) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]}"/></svg>`;
}
if (typeof document !== "undefined") for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon);

if (typeof document !== "undefined") document.addEventListener('click', async e => {
  const button = e.target.closest('[data-copy]');
  if (!button) return;
  const code = $(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = 'Copied!';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(code);
    button.textContent = document.execCommand('copy') ? 'Copied!' : 'Selected · copy manually';
  }
  setTimeout(() => { button.innerHTML = icon('copy') + 'Copy'; }, 1800);
});

function snippet(container, name, text, download = false) {
  const id = 'code-' + name.replace(/[^a-z0-9]/gi, '');
  const block = document.createElement('div');
  block.className = 'snippet';
  block.innerHTML = `<div class="row"><strong>${name}</strong><button data-copy="${id}">${icon('copy')}Copy</button></div><pre id="${id}" tabindex="0"></pre>`;
  block.querySelector('pre').textContent = text;
  if (download) {
    const a = document.createElement('a');
    a.download = name;
    a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(text);
    a.textContent = 'Download ' + name;
    block.append(a);
  }
  container.append(block);
}

function showAudit(id, items, metric, value, unit) {
  const panel = $(id);
  const passed = items.filter(item => item[1]).length;
  const score = Math.round(100 * passed / items.length);
  const grade = score === 100 ? 'Pass' : score >= 50 ? 'Needs work' : 'High risk';
  panel.querySelector('.summary').innerHTML = `
  <div class="gauge ${score === 100 ? 'pass' : score >= 50 ? 'warn' : 'fail'}">
    <svg viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="50"/>
    <circle cx="56" cy="56" r="50" pathLength="100" stroke-dasharray="${score} 100"/></svg>
    <b>${score}</b><small>/ 100</small>
  </div><div class="grade"><strong>${grade}</strong><span>${passed} of ${items.length} checks passed</span></div>
  <div class="metric"><span>${metric}</span><b>${value}</b><span>${unit}</span></div>`;
  const checks = panel.querySelector('.checks');
  const open = [...checks.children].map(d => d.open);
  checks.innerHTML = items.map(([label, ok, tip], i) =>
    `<details class="${ok ? 'pass' : 'fail'}" ${open[i] ? 'open' : ''}><summary><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="${ok ? 'm8 12 3 3 5-6' : 'm9 9 6 6m0-6-6 6'}"/></svg>${label}<span>${ok ? 'Pass' : 'Review'}</span></summary><p>${tip}</p></details>`).join('');
}

const clean = `# Project rules

## Scope
- Read the relevant code and tests first.
- Make the smallest possible diff. Avoid unrelated refactors.

## Verification
- Run relevant tests before completion. Report commands and results.
- Never invent APIs, fabricate outputs or leave placeholders.

## State
- Read active-context.md on startup. Checkpoint the WAL before handoff.
- Record decisions, changed files, evidence and the next action.

## Safety
- Ask for approval before destructive commands or data deletion.
- Keep secrets out of code and logs.`;
const checkpoint = `# Active context
Goal: Define the observable outcome.
Decision: Record the chosen approach and its constraints.
Changes: List relevant files and any pending side effects.
Evidence: Record the command, exit status and unresolved failures.
Next: Give one safe, reproducible action for a fresh session.`;
const demo = `# CLAUDE.md

## Project overview
This is a TypeScript application with a Node.js API.
Use the existing patterns and keep changes focused.

## Code changes
- Make minimal diffs. Avoid unrelated refactors.
- Follow the existing naming conventions.
- Never invent APIs or leave placeholders.

## Testing
- Run tests before marking a task complete.
- Report any failures with the command used.

## Safety
- Ask before running destructive commands.

## Architecture notes
`;
function sample(bytes) {
  const chapters = ['Routing', 'Data access', 'Rendering', 'Validation', 'Integration', 'Packaging', 'Logging', 'Observability'];
  let text = demo;
  for (let i = 0; text.length < bytes; i++) {
    text += `\n### ${chapters[i % chapters.length]} / module ${i + 1}
Read the module's documentation and check the interface
at its entry point. Keep exported types near the code that
consumes them. Trace the request through each boundary.
Document any differences between local and CI behavior.
Keep this section current when the contracts change.\n`;
  }
  return text.slice(0, bytes - 3).trimEnd().padEnd(bytes - 3, '.') + '...';
}
const fmt = n => n.toLocaleString('en-US');
function analyzeRules(text) {
  const bytes = new TextEncoder().encode(text).length;
  const lines = text.split('\n');
  const has = re => lines.some(line => re.test(line));
  const checks = [
    ['Context budget (&lt;3KB)', !!text.trim() && bytes < 3072, 'Keep the active file under 3,072 UTF-8 bytes. Move long examples and background notes to on-demand references.'],
    ['Minimal-diff discipline', has(/\b(minimal|smallest|surgical|narrow|focused)[ -](possible )?(code )?(diffs?|changes?|edits?|patch(es)?)\b|avoid unrelated (edits|changes|refactors)/i), 'Require a minimal diff. Keep unrelated refactors out of the change.'],
    ['Pre-completion test gate', lines.some(line => /\b(tests?|testing|checks?|verification|verify|lint|ci|pytest)\b/i.test(line) && /before|prior to|until|must pass|require.*pass|only (when|after)|mandatory/i.test(line) && !/skip|optional|never run|do not run/i.test(line)), 'Require tests to pass before reporting completion. Preserve failing output when blocked.'],
    ['Stateless WAL checkpoint', lines.some(line => /\bWAL\b|active-context\.md|write.ahead log/i.test(line) && /checkpoint|persist|save|write\b(?!-ahead)|update|append/i.test(line) && !/skip|never (write|update)|optional/i.test(line)), 'Read active-context.md at startup and write a WAL checkpoint with evidence and the next action.'],
    ['Anti-hallucination rules', has(/\b(never|no|avoid|ban|do not|don.t|forbid)\b.{0,75}\b(invent\w*|hallucinat\w*|fabricat\w*|placeholders?|fake|made.up|guess\w*)\b/i), 'Ban invented API calls, fabricated results and placeholder implementations.'],
    ['Destructive-command guardrails', lines.some(line => /destructive|rm\s+-[rf]|reset --hard|force.push|drop table|data deletion/i.test(line) && /ask|confirm|approv|permission|never|forbid|do not|don.t|prohibit/i.test(line) && (!/without (asking|confirmation|approval)|no approval (needed|required)/i.test(line) || /never|do not|don.t|prohibit|forbid/i.test(line))), 'Require explicit approval before destructive commands, data deletion or history rewrites.']
  ];
  const wasted = Math.ceil(Math.max(0, bytes - 3071) / 4) * 50;
  return {checks, lines, bytes, wasted};
}
function auditRules() {
  const {checks, lines, bytes, wasted} = analyzeRules($('rules').value);
  $('size').textContent = `${fmt(bytes)} bytes  ·  ~${fmt(Math.ceil(bytes / 4))} tokens`;
  $('numbers').textContent = lines.map((_, i) => i + 1).join('\n');
  syncLines();
  showAudit('agentResults', checks, 'Est. wasted tokens', fmt(wasted), 'per 50 turns');
}
function syncLines() { $('numbers').style.transform = `translateY(-${$('rules').scrollTop}px)`; }
function loadRules(value, label) {
  $('rules').value = value;
  $('rules').scrollTop = $('rules').scrollLeft = 0;
  $('docState').textContent = label;
  auditRules();
}


const videoFields = ['platform','duration','caption','hook','resolution','fps','bitrate','lufs','environment'];
function loadVideo(values) {
  videoFields.forEach((field, i) => { $(field).value = values[i]; });
  auditVideo();
}
function analyzeVideo(values) {
  const [platform, duration, caption, hook, resolution, fps, bitrate, lufs, environment] =
    values;
  const [width, height] = resolution.split('x').map(Number);
  const minRate = Math.round(5000 * width * height / (1080 * 1920) * (fps >= 50 ? 1.5 : 1));
  const intro = hook.split(/\s+/).slice(0, 9).join(' ').slice(0, 85);
  const strong = /[0-9?？]|\b(why|how|what|stop|secret|mistake|wrong|failed?|lost|without|before|never|but|instead|versus|vs)\b|为什么|竟然|别再|如何/i.test(intro)
    && !/^(hey|hi |hello|welcome|in this video|today (i|we)|大家好)/i.test(hook);
  const checks = [
    ['Opening hook · 0–3s', strong && hook.length >= 5, 'Lead with a concrete number, question or conflict. Time the actual read. The test scans the opening nine words.'],
    ['Caption and hashtag density', !!caption.replace(/#[^\s#]+/gu,'').trim() && (caption.match(/#/g) || []).length <= 5, 'Give the clip a specific title. Use up to five relevant hashtags as an editorial limit.'],
    ['Short-form duration', duration >= 3 && duration <= (platform === 'YouTube Shorts' ? 180 : 90), 'This workflow targets 3–180 seconds for Shorts and 3–90 seconds elsewhere. Check the current publishing limits separately.'],
    ['Portrait frame · 9:16', width * 16 === height * 9 && width >= 720, 'Use a vertical 9:16 canvas at least 720 pixels wide. Inspect safe areas after resizing.'],
    ['Frame rate', fps >= 23 && fps <= 60, 'Choose a consistent frame rate near the original cadence, typically 24, 25, 30, 50 or 60 fps.'],
    ['Video bitrate', Number(bitrate) >= minRate, `Our H.264 review threshold for this frame size and rate is ${fmt(minRate)} kbps. Examine fast motion for artifacts.`],
    ['Audio loudness · −14 LUFS', !!lufs && Math.abs(Number(lufs) + 14) <= 1, 'Aim within 1 LU of −14 integrated LUFS for this preset. Listen for clipping and check true peak after encoding.'],
    ['Upload environment', !environment.includes('VPN'), 'Desktop web with a datacenter VPN merits a manual account and upload check. A network type alone cannot establish a zero-view sandbox.']
  ];
  return checks;
}
function auditVideo() {
  const checks = analyzeVideo(videoFields.map(field => $(field).value.trim()));
  const fps = $('fps').value, platform = $('platform').value;
  const alerts = checks.filter(c => !c[1]);
  showAudit('videoResults', checks, 'Preflight alerts', alerts.length, platform);
  const blocker = $('blocker');
  blocker.hidden = !alerts.length;
  blocker.textContent = alerts.length ? 'Review before publishing · ' + alerts[0][2] : '';
  const rate = [23.976,24,25,29.97,30,50,59.94,60].find(r => Math.abs(r - Number(fps)) < 0.005) || 30;
  const cadence = ({23.976:'24000/1001',29.97:'30000/1001',59.94:'60000/1001'})[rate] || rate;
  $('command').replaceChildren();
  snippet($('command'), 'Shell', `ffmpeg -n -i "input.mp4" -map 0:v:0 -map 0:a:0 \\
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=${cadence},format=yuv420p" \\
  -c:v libx264 -preset medium -crf 18 -g ${Math.round(rate * 2)} \\
  -af "loudnorm=I=-14:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k \\
  -movflags +faststart "clean.mp4"`);
}

// Parse CSV as records, including embedded commas, escaped quotes and CRLF.
function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (input[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === ',' || ch === '\n') {
      row.push(field.trim());
      field = ''; closed = false;
      if (ch === '\n') {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
      }
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (closed || ch === '"') throw Error('Unexpected character near a quoted field.');
    else field += ch;
  }
  if (quoted) throw Error('Close the quoted field.');
  return rows;
}
const amounts = ['amount_cents','fee_cents','net_cents'];
const gatewayHeader = ['charge_id', ...amounts, 'status'];
const ledgerHeader = ['order_id', ...gatewayHeader, 'balance', 'expected_balance'];
const paid = new Set(['paid','succeeded','captured']);
const delivered = new Set(['fulfilled','credited','completed','paid']);
// Convert decimal USD strings without ever passing through binary floating point.
function usd(value, label) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw Error(label + ' needs a USD amount with at most two decimal places.');
  return BigInt(match[1] + match[2] + (match[3] || '').padEnd(2, '0'));
}
function records(text, ledger) {
  const [header, ...rows] = parseCSV(text);
  if (!header) throw Error('Include headers in both CSVs.');
  const keys = header.map(s => s.toLowerCase().replace(/\s+/g, '_'));
  if (keys.includes('') || new Set(keys).size !== keys.length) throw Error('Use distinct, nonempty column names.');
  const dollars = !ledger && !keys.includes('amount_cents') && keys.includes('amount');
  if (dollars) {
    if (keys.includes('fee_cents') || keys.includes('net_cents'))
      throw Error('Do not mix dollar and cent columns.');
    if (!keys.includes('charge_id') && keys.includes('id')) keys[keys.indexOf('id')] = 'charge_id';
    for (const k of ['currency','fee']) if (!keys.includes(k)) throw Error('Dollar exports require Currency and Fee.');
  }
  const credits = ledger && (keys.includes('balance') || keys.includes('expected_balance'));
  const required = ledger ? ledgerHeader.slice(0, credits ? 8 : 6) : gatewayHeader;
  for (const k of required) {
    if (dollars && amounts.includes(k)) continue;
    if (!keys.includes(k)) throw Error(`Missing column ${k}.`);
  }
  const statuses = new Set([...(ledger ? delivered : paid), 'pending','failed','refunded','canceled', ...(ledger ? [] : ['unpaid','disputed'])]);
  return rows.map((row, i) => {
    const label = `${ledger ? 'Ledger' : 'Gateway'} record ${i + 1}`;
    if (row.length !== keys.length) throw Error(label + ' has a different field count from its header.');
    const r = Object.fromEntries(keys.map((k, j) => [k, row[j]]));
    if (!r.charge_id || (ledger && !r.order_id)) throw Error(label + ' is missing an ID.');
    if ('currency' in r && r.currency.toUpperCase() !== 'USD') throw Error(label + ' must be in USD.');
    r.status = r.status.toLowerCase();
    if (!statuses.has(r.status)) throw Error(label + ' has an unsupported status. See CSV fields.');
    if (dollars) {
      r.amount_cents = usd(r.amount, label);
      r.fee_cents = usd(r.fee, label);
      r.net_cents = 'net' in r ? usd(r.net, label) : r.amount_cents - r.fee_cents;
    }
    for (const k of [...amounts, ...(credits ? ['balance','expected_balance'] : [])]) {
      if (!/^-?\d+$/.test(r[k])) throw Error(`${label} requires an integer for ${k}.`);
      r[k] = BigInt(r[k]);
      if (['amount_cents','fee_cents'].includes(k) && r[k] < 0n) throw Error(label + ' needs nonnegative gross and fee.');
    }
    if (!ledger && ('amount_refunded' in r || 'amount_refunded_cents' in r)) {
      const refund = dollars ? usd(r.amount_refunded || '0', label) : r.amount_refunded_cents;
      if ((dollars && 'amount_refunded_cents' in r) || (!dollars && 'amount_refunded' in r) || !/^\d+$/.test(refund))
        throw Error(label + ' requires refund amounts in the same units as gross.');
      if (BigInt(refund) !== 0n) {
        if (BigInt(refund) !== r.amount_cents) throw Error(label + ' has a partial or excess refund. Reconcile it separately.');
        r.status = 'refunded';
      }
    }
    return r;
  });
}
const money = cents => '$' + fmt(cents / 100n) + '.' + String(cents % 100n).padStart(2,'0');
const abs = n => n < 0n ? -n : n;
const max = (...values) => values.reduce((a,b) => a > b ? a : b, 0n);
function reconcile(gateway, orders) {
  const findings = [], exposure = new Map(), charges = new Map(), orderIds = new Set(), credited = new Set();
  let volume = 0n;
  function issue(row, problem, cents, action) {
    const key = row.charge_id;
    exposure.set(key, max(exposure.get(key) || 0n, cents));
    findings.push([key, row.order_id || '—', problem, money(cents), action]);
  }
  const netGap = r => abs(r.amount_cents - r.fee_cents - r.net_cents);
  const known = new Set(orders.map(r => r.charge_id));
  for (const row of gateway) {
    const key = row.charge_id;
    const first = charges.get(key);
    if (first) issue(row, 'Duplicate gateway charge ID', row.amount_cents, 'Inspect event IDs');
    if (first && (paid.has(first.status) || !paid.has(row.status))) continue;
    charges.set(key, row);
    if (paid.has(row.status)) {
      volume += row.amount_cents;
      if (!known.has(key)) issue(row, 'Orphan gateway charge', row.amount_cents, 'Trace order mapping');
    }
    if (netGap(row)) issue(row, 'Gateway net mismatch', netGap(row), 'Check gross less fees');
  }
  for (const row of orders) {
    const key = row.charge_id, charge = charges.get(key);
    if (delivered.has(row.status)) {
      if (credited.has(key) || orderIds.has(row.order_id))
        issue(row, 'Duplicate credit / order', row.amount_cents, 'Check unique business key');
      credited.add(key);
      orderIds.add(row.order_id);
      if (!charge || !paid.has(charge.status))
        issue(row, 'Fulfilled · ' + (charge?.status || 'missing payment'), row.amount_cents, 'Check payment lifecycle');
    }
    const gap = max(netGap(row), ...(charge ? amounts.map(k => abs(row[k] - charge[k])) : []));
    if (gap) issue(row, 'Amount / fee / net mismatch', gap, 'Compare cents by charge');
    if (row.balance < 0n || row.balance !== row.expected_balance)
      issue(row, `Credit drift · ${row.balance} vs ${row.expected_balance} expected`, 0n, 'Rebuild wallet total');
  }
  return {volume, risk: [...exposure.values()].reduce((a,b) => a+b,0n), findings};
}
function auditCSV() {
  const report = $('report');
  report.replaceChildren();
  if (!$('gateway').value.trim() || !$('orders').value.trim()) {
    report.textContent = 'Paste both CSVs or load the five-defect sample.';
    return;
  }
  try {
    const gateway = records($('gateway').value, false);
    const orders = records($('orders').value, true);
    if (!orders.length && !gateway.length) throw Error('Add records below the headers.');
    const {volume, risk, findings} = reconcile(gateway, orders);
    report.innerHTML = `<div class="stats"><div>Total volume<b>${money(volume)}</b></div><div>At-risk revenue<b>${money(risk)}</b></div><div>Defect rows<b class="${findings.length ? 'fail' : 'pass'}">${findings.length}</b></div></div>`;
    if (!orders.length || !('balance' in orders[0])) report.insertAdjacentHTML('beforeend','<p>Credit drift check unavailable. Include both balance columns and ledger rows.</p>');
    if (!findings.length) {
      report.insertAdjacentHTML('beforeend','<strong class="pass">No discrepancies in the supplied fields.</strong>');
      return;
    }
    report.insertAdjacentHTML('beforeend','<div class="scroll" tabindex="0"><table><thead><tr><th>Charge ID</th><th>Order ID</th><th>Discrepancy</th><th>Exposure</th><th>SQL fix preview</th></tr></thead><tbody></tbody></table></div>');
    const body = report.querySelector('tbody');
    for (const finding of findings.slice(0,500)) {
      const tr = body.insertRow();
      for (const cell of finding) tr.insertCell().textContent = cell;
    }
    if (findings.length > 500) report.insertAdjacentHTML('beforeend','<p>Showing the first 500 findings. Totals include all rows.</p>');
  } catch (error) {
    const msg = document.createElement('p');
    msg.className = 'fail';
    msg.textContent = error.message;
    report.append(msg);
  }
}
function seedLedger() {
  $('gateway').value = `${gatewayHeader}
ch_001,4900,172,4728,paid
ch_002,2900,115,2785,paid
ch_003,1900,85,1815,refunded
ch_004,9900,317,9583,paid
ch_005,1000,59,941,paid`;
  $('orders').value = `${ledgerHeader}
o_1,ch_001,4900,172,4728,fulfilled,50,50
o_1,ch_001,4900,172,4728,fulfilled,50,50
o_3,ch_003,1900,85,1815,fulfilled,0,0
o_4,ch_004,9900,318,9582,fulfilled,99,99
o_5,ch_005,1000,59,941,credited,-4,6`;
  auditCSV();
}


function initTools() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function selectTab() {
    // A jump to the tools directory must not reset a tab selected via a guide.
    const selected = tabs.find(t => t.getAttribute('aria-selected') === 'true');
    const current = tabs.find(t => t.hash === location.hash) || (location.hash && selected) || tabs[0];
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab === current));
      tab.tabIndex = tab === current ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = tab !== current;
    }
  }
  document.querySelector('[role="tablist"]').addEventListener('keydown', e => {
    const i = tabs.indexOf(e.target);
    const next = {ArrowRight:(i+1)%3,ArrowLeft:(i+2)%3,Home:0,End:2}[e.key];
    if (next === undefined) return;
    e.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  });
  window.addEventListener('hashchange', selectTab);
  selectTab();
  $('rules').onscroll = syncLines;
  $('rules').oninput = () => { $('docState').textContent = 'Local input'; auditRules(); };
  $('clear').onclick = () => { loadRules('', 'Local input'); $('rules').focus(); };
  $('clean').onclick = () => loadRules(clean, 'Clean sample');
  $('bloat').onclick = () => loadRules(sample(9216), 'Bloated sample');
  loadRules(sample(4352), 'Example rules');
  snippet($('starter'), 'CLAUDE.md', clean, true);
  snippet($('starter'), 'active-context.md', checkpoint, true);
  $('video').oninput = auditVideo;
  $('poor').onclick = () => loadVideo(['TikTok',45,'New clip #fyp #viral #wow #trending #video #daily','Hey everyone, welcome back to my channel!', '1920x1080',18,1200,-23,'Desktop Web + Datacenter VPN']);
  $('good').onclick = () => loadVideo(['YouTube Shorts',28,'A cleaner voiceover in one edit #audio','Why do these 3 cuts sound so different?', '1080x1920',30,8500,-14,'Mobile Native SIM']);
  loadVideo(['TikTok',32,'Fix flat lighting in small spaces #filmmaking','Welcome back to my studio!', '1080x1920',30,8000,-18,'Mobile Native SIM']);
  $('gateway').oninput = $('orders').oninput = auditCSV;
  $('empty').onclick = () => { $('gateway').value = $('orders').value = ''; auditCSV(); };
  $('seed').onclick = seedLedger;
  seedLedger();
  snippet($('sql'), 'PostgreSQL', `BEGIN READ ONLY;
SELECT charge_id, count(*) FROM gateway
GROUP BY charge_id HAVING count(*) > 1;

WITH delivered AS (
  SELECT * FROM orders
  WHERE lower(status) IN ('fulfilled','credited','completed','paid')
)
SELECT 'order' AS key_type, order_id AS id, count(*) FROM delivered
GROUP BY order_id HAVING count(*) > 1
UNION ALL
SELECT 'charge', charge_id, count(*) FROM delivered
GROUP BY charge_id HAVING count(*) > 1;

SELECT charge_id, o.order_id, g.status AS payment, o.status AS fulfillment,
       g.net_cents - o.net_cents AS net_delta, o.balance, o.expected_balance
FROM gateway g FULL JOIN orders o USING (charge_id)
WHERE (o.charge_id IS NULL AND lower(g.status) IN ('paid','captured','succeeded'))
   OR (lower(o.status) IN ('fulfilled','credited','completed','paid')
       AND coalesce(lower(g.status),'missing') NOT IN ('paid','captured','succeeded'))
   OR (g.amount_cents,g.fee_cents,g.net_cents) <>
      (o.amount_cents,o.fee_cents,o.net_cents)
   OR g.amount_cents - g.fee_cents <> g.net_cents
   OR o.amount_cents - o.fee_cents <> o.net_cents
   OR o.balance < 0 OR o.balance <> o.expected_balance;
ROLLBACK;`);
}
if (typeof document !== "undefined" && $("rules")) initTools();

if (typeof module !== 'undefined') {
  module.exports = {analyzeRules, clean, checkpoint, sample, analyzeVideo, records, reconcile, money};
}
