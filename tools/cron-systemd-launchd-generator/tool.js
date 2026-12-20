'use strict';

// A rule is [minutes, hours, month days, months, weekdays]. Null means unrestricted.
// Rules are ORed, while all restrictions within one rule must match.
const labels = ['Minute', 'Hour', 'Day', 'Month', 'Weekday'];
const bounds = [[0,59], [0,23], [1,31], [1,12], [0,7]];
const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const months = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const pad = n => String(n).padStart(2,'0');
const unique = list => [...new Set(list)].sort((a,b) => a-b);
const sequence = (from,to) => Array.from({length:to-from+1}, (_,i) => i+from);
const allMinutes = sequence(0,59), allHours = sequence(0,23);
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function field(token, index) {
  const [min,max] = bounds[index];
  const names = index === 4 ? days : index === 3 ? months : [];
  const number = raw => {
    const n = /^\d{1,2}$/.test(raw) ? Number(raw) :
      names.findIndex(s => s && s.toLowerCase() === raw.toLowerCase());
    requireThat(n >= min && n <= max, labels[index] + ' must be ' + min + '–' + max + '.');
    return n;
  };
  if (token === '*') return null;
  requireThat(token && token.length <= 240, 'Enter a ' + labels[index].toLowerCase() + ' value.');
  const result = [];
  for (const part of token.split(',')) {
    const m = /^(\*|[a-z\d]+(?:-[a-z\d]+)?)(?:\/(\d{1,2}))?$/i.exec(part);
    requireThat(m, 'Invalid ' + labels[index].toLowerCase() + ' list, range or step.');
    const [a,b] = m[1].split('-');
    const step = Number(m[2] || 1);
    requireThat(step > 0 && step <= max-min+1 && (!m[2] || b || a === '*'),
      labels[index] + ' step needs a wildcard or range and a positive interval within the field span.');
    const from = a === '*' ? min : number(a);
    const to = a === '*' ? max : b ? number(b) : from;
    requireThat(from <= to, labels[index] + ' range is reversed.');
    for (let v=from; v<=to; v+=step) result.push(index === 4 && v === 7 ? 0 : v);
  }
  return unique(result);
}
function parseCron(input) {
  const tokens = Array.isArray(input) ? input : input.trim().split(/\s+/);
  requireThat(tokens.length === 5, 'Use five cron fields, from minute to weekday.');
  const values = tokens.map(field);
  const [mi,hr,dom,mo,dow] = values;
  const either = dom && dow && !tokens[2].startsWith('*') && !tokens[4].startsWith('*');
  // Resolve day semantics before reducing exhaustive fields to wildcards.
  const branches = either ? [[mi,hr,dom,mo,null],[mi,hr,null,mo,dow]] : [values];
  const rules = branches.map(rule => rule.map((list,i) =>
    list?.length === [60,24,31,12,7][i] ? null : list));
  return {tokens,values,rules};
}
function describe({tokens,values,rules}) {
  const [mi,hr,dom,mo,dow] = values;
  const [minute,hour] = tokens;
  const clock = (v,raw) => v ? raw : '*';
  let result;
  if (mi?.length === 1 && hr?.length === 1) result = 'At ' + pad(hr[0]) + ':' + pad(mi[0]);
  else if (!mi && !hr) result = 'Every minute';
  else if (/^\*\/\d+$/.test(minute) && !hr) result = 'Every ' + Number(minute.slice(2)) + ' min from minute 00 each hour';
  else if (mi?.length === 1 && !hr) result = 'Every hour at minute ' + pad(mi[0]);
  else result = 'Minute ' + clock(mi,minute) + ' of hour ' + clock(hr,hour);
  if (!dom && !dow && !mo && hr?.length === 1 && mi?.length === 1) result += ' every day';
  if (dom) result += ' on day ' + tokens[2] + ' of the month';
  if (dow) {
    const week = dow.join() === '1,2,3,4,5' ? 'weekdays' :
      dow.join() === '0,6' ? 'weekends' : dow.map(n => days[n]).join(', ');
    result += (dom ? rules.length === 2 ? ' or on ' : ' and only on ' : ' on ') + week;
  }
  if (mo) result += ' in ' + mo.map(n => months[n]).join(', ');
  return result;
}
const matches = (set,n) => !set || set.includes(n);
function nextRuns(rules, after=new Date(), utc=false) {
  requireThat(Number.isFinite(+after) && rules.length && rules.length <= 512, 'Invalid date or schedule count.');
  const read = key => after[(utc ? 'getUTC' : 'get') + key]();
  const day0 = Date.UTC(read('FullYear'),read('Month'),read('Date'));
  const runs = [];
  // Iterate calendar dates, not millions of minutes. Resolve local clock gaps and folds
  // by round-tripping each candidate against the offsets on either side of the day.
  for (let d=0; d<366*40 && runs.length<5; d++) {
    const midnight = day0 + d*86400000, date = new Date(midnight);
    const active = rules.filter(([, ,dom,mo,dow]) => matches(mo,date.getUTCMonth()+1)
      && matches(dom,date.getUTCDate()) && matches(dow,date.getUTCDay()));
    if (!active.length) continue;
    const offsets = utc ? [0] : unique([-1,0,1].map(n => new Date(midnight+n*86400000).getTimezoneOffset()));
    const candidates = new Set();
    for (const [minutes,hours] of active) {
      for (const h of hours || allHours) for (const m of minutes || allMinutes) {
        for (const offset of offsets) {
          const t = midnight + ((h*60+m)+offset)*60000;
          if (t > +after && (utc || new Date(t).getTimezoneOffset() === offset)) candidates.add(t);
        }
      }
    }
    for (const t of unique(candidates).slice(0,5-runs.length)) runs.push(new Date(t));
  }
  requireThat(runs.length === 5, 'No five matching dates in 40 years. Check the day and month.');
  return runs;
}

function argvOf(command) {
  requireThat(!/[\x00-\x1f\x7f]/.test(command), 'Use a single command line without control characters.');
  const args = [];
  let word = '', quote = '', started = false;
  for (let i=0; i<command.length; i++) {
    const ch = command[i];
    if (!quote && ch === ' ') {
      if (started) args.push(word);
      started = false; word = ''; continue;
    }
    started = true;
    if (ch === quote) quote = '';
    else if (!quote && (ch === '"' || ch === "'")) quote = ch;
    else if (ch === '\\' && quote !== "'") {
      requireThat(i+1 < command.length, 'Remove the trailing backslash.');
      if (quote && !['"','\\','$','\x60'].includes(command[i+1])) word += ch;
      else word += command[++i];
    } else {
      requireThat(quote || !/[;&|<>()\x60]/.test(ch), 'For shell operators use /bin/sh -c with a quoted script.');
      word += ch;
    }
  }
  requireThat(!quote, 'Close the quoted command argument.');
  if (started) args.push(word);
  requireThat(args[0]?.startsWith('/') && !args[0].endsWith('/'), 'Use an absolute path to an executable.');
  return args;
}
function xml(s) {
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
function launchd(name,args,rules) {
  const entries = [];
  for (const rule of rules) {
    requireThat(!(rule[2] && rule[4]), 'launchd cannot express this day intersection. Choose a single day constraint.');
    const count = rule.reduce((n,list) => n*(list?.length || 1),1);
    requireThat(entries.length + count <= 512, 'This schedule exceeds 512 launchd entries. Simplify it or use another format.');
    function expand(i, lines) {
      if (i === rule.length) { entries.push(['<dict>',...lines,'</dict>'].join('\n')); return; }
      if (rule[i] === null) return expand(i+1, lines);
      for (const n of rule[i]) expand(i+1,[...lines,'  <key>'+labels[i]+'</key><integer>'+n+'</integer>']);
    }
    expand(0,[]);
  }
  const calendar = entries.length === 1 ? entries[0] : '<array>\n' + entries.join('\n').replace(/^/gm,'  ') + '\n</array>';
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">','<dict>','  <key>Label</key>','  <string>'+xml(name)+'</string>',
    '  <key>ProgramArguments</key>','  <array>',...args.map(s=>'    <string>'+xml(s)+'</string>'),'  </array>',
    '  <key>StartCalendarInterval</key>',calendar.replace(/^/gm,'  '),'</dict>','</plist>',''].join('\n');
}
function systemd(name,args,rules) {
  const encode = s => {
    const value = s.replace(/["\\]/g,'\\$&').replaceAll('%','%%').replaceAll('$',()=>'$$');
    return !value || /[\s"';\\]/.test(value) ? '"'+value+'"' : value;
  };
  const part = list => list ? list.map(pad).join(',') : '*';
  const calendars = rules.map(([mi,hr,dom,mo,dow]) =>
    'OnCalendar=' + (dow ? dow.map(v=>days[v]).join(',')+' ' : '') +
    '*-'+part(mo)+'-'+part(dom)+' '+part(hr)+':'+part(mi)+':00');
  return {
    [name+'.service']: ['[Unit]','Description=Run '+name,'','[Service]','Type=oneshot','ExecStart='+args.map(encode).join(' '),''].join('\n'),
    [name+'.timer']: ['[Unit]','Description=Schedule '+name,'','[Timer]',...calendars,'Unit='+name+'.service',
      'AccuracySec=1s','','[Install]','WantedBy=timers.target',''].join('\n')
  };
}
function checkName(name) {
  requireThat(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name), 'Start the job name with a letter or digit. Only . _ - may separate words.');
}
function generate(format, name, command, cron) {
  checkName(name);
  const args = argvOf(command);
  if (format === 'launchd') return {[name+'.plist']:launchd(name,args,cron.rules)};
  if (format === 'systemd') return systemd(name,args,cron.rules);
  const shell = s => {
    requireThat(!/\\%/.test(s), 'Cron cannot safely encode a backslash immediately before a percent sign. Use a script.');
    const quoted = /^[\w./:=+@,-]+$/.test(s) ? s : "'" + s.replaceAll("'", "'\\''") + "'";
    return quoted.replaceAll('%','\\%');
  };
  return {crontab:cron.tokens.join(' ')+' '+args.map(shell).join(' ')+'\n'};
}

// Only a native inert XML document is parsed. Never insert pasted markup into the page.
function readPlist(text) {
  requireThat(!/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text), 'Custom DTDs and entities are unsupported.');
  const doc = new DOMParser().parseFromString(text,'application/xml');
  const root = doc.documentElement;
  requireThat(root?.tagName === 'plist' && !doc.querySelector('parsererror') &&
    root.children.length === 1 && root.firstElementChild.tagName === 'dict', 'Expected well-formed plist XML with one root dictionary.');
  function walk(node, depth) {
    requireThat(depth < 20, 'Too many nested XML elements.');
    const tag = node.tagName, raw = node.textContent, items = [...node.children];
    if (['dict','array','plist'].includes(tag)) {
      requireThat(![...node.childNodes].some(c => [3,4].includes(c.nodeType) && c.textContent.trim()),'Unexpected text inside '+tag+'.');
      if (tag === 'plist') return walk(items[0],depth+1);
      if (tag === 'array') return items.map(n => walk(n,depth+1));
      const result = Object.create(null);
      for (let i=0; i<items.length; i+=2) {
        const key = items[i].textContent;
        requireThat(items[i].tagName === 'key' && !items[i].childElementCount && items[i+1], 'Each plist key needs exactly one value.');
        requireThat(!Object.hasOwn(result,key), 'Duplicate plist key: '+key);
        result[key] = walk(items[i+1],depth+1);
      }
      return result;
    }
    requireThat(!items.length, 'Unexpected nested XML value.');
    if (tag === 'string') return raw;
    if (tag === 'integer' && /^-?\d+$/.test(raw.trim())) return Number(raw);
    if ((tag === 'true' || tag === 'false') && !raw.trim()) return tag === 'true';
    throw new Error('Unsupported or malformed plist value: '+tag);
  }
  return walk(root,0);
}
function checkPlist(data, warnings=[]) {
  requireThat(typeof data.Label === 'string' && data.Label.trim(), 'A nonempty Label string is required.');
  const args = data.ProgramArguments;
  requireThat(args === undefined || (Array.isArray(args) && args.length && args.every(s=>typeof s==='string')), 'ProgramArguments must be a nonempty array of strings.');
  const program = data.Program ?? args?.[0];
  requireThat(typeof program === 'string' && program.startsWith('/') && !program.endsWith('/') && !program.includes('\0'),
    'Provide an absolute Program or first ProgramArguments path.');
  for (const key of ['RunAtLoad','Disabled']) requireThat(data[key] === undefined || typeof data[key] === 'boolean', key+' must be a boolean.');
  if (data.StartInterval !== undefined) requireThat(Number.isInteger(data.StartInterval) && data.StartInterval>0, 'StartInterval must be a positive integer.');
  if (data.KeepAlive !== undefined) requireThat(typeof data.KeepAlive === 'boolean' ||
    (data.KeepAlive && typeof data.KeepAlive === 'object' && !Array.isArray(data.KeepAlive)), 'KeepAlive must be a boolean or dictionary.');
  if (data.Disabled) warnings.push('Disabled is true. The job may not load.');
  if (data.KeepAlive || data.RunAtLoad || data.StartInterval !== undefined) warnings.push('Extra triggers are present. Only StartCalendarInterval is simulated.');
  const raw = data.StartCalendarInterval, entries = Array.isArray(raw) ? raw : [raw];
  requireThat(entries.length && entries.length <= 512, 'Use 1–512 calendar entries.');
  return entries.flatMap(item => {
    requireThat(item && typeof item === 'object' && !Array.isArray(item),'StartCalendarInterval requires a dictionary or array of dictionaries.');
    for (const k of Object.keys(item)) requireThat(labels.includes(k),'Unknown calendar key: '+k);
    const rule = labels.map((key,i) => {
      if (!Object.hasOwn(item,key)) return null;
      const n = item[key], [lo,hi] = bounds[i];
      requireThat(Number.isInteger(n) && n>=lo && n<=hi, key+' must be an integer from '+lo+' to '+hi+'.');
      return [i === 4 && n === 7 ? 0 : n];
    });
    const [mi,h,d,m,w] = rule;
    return d && w ? [[mi,h,d,m,null],[mi,h,null,m,w]] : [rule];
  });
}

function calendarRule(value) {
  const aliases = {hourly:'*-*-* *:00:00', daily:'*-*-* 00:00:00',
    weekly:'Mon *-*-* 00:00:00', monthly:'*-*-01 00:00:00', yearly:'*-01-01 00:00:00'};
  const expr = Object.hasOwn(aliases,value) ? aliases[value] : value;
  const parts = expr.trim().split(/\s+/);
  let dow=null, mo=null, dom=null;
  function component(raw,index) {
    if (raw === '*') return null;
    const [lo,hi] = bounds[index];
    const values = [];
    requireThat(raw.length <= 512, 'OnCalendar field too long.');
    for (const p of raw.split(',')) {
      const m = /^(\d{1,2}|\*|[A-Za-z]{3})(?:\.\.(\d{1,2}|[A-Za-z]{3}))?(?:\/(\d{1,2}))?$/.exec(p);
      requireThat(m && (index===4 ? /^[a-z]{3}$/i.test(m[1]) && !m[3] : !/[a-z]/i.test(p)), 'Unsupported OnCalendar '+labels[index].toLowerCase()+'.');
      const start = m[1] === '*' ? lo : field(m[1],index)[0];
      const end = m[2] ? field(m[2],index)[0] : m[3] || m[1]==='*' ? hi : start;
      const step = Number(m[3] || 1);
      requireThat(step > 0 && !(m[1] === '*' && m[2]), 'Invalid OnCalendar range or step.');
      if (index===4 && end<start) values.push(...sequence(start,6),...sequence(0,end));
      else {
        requireThat(start<=end, 'Reversed OnCalendar range.');
        for (let n=start; n<=end; n+=step) values.push(n);
      }
    }
    return unique(values);
  }
  if (/^[a-z]/i.test(parts[0])) dow = component(parts.shift(),4);
  if (parts[0]?.includes('-')) {
    const date = parts.shift().split('-');
    requireThat(date.length === 3 && date[0]==='*', 'Use a recurring *-month-day calendar date.');
    mo = component(date[1],3); dom = component(date[2],2);
  }
  const time = (parts.shift() || '00:00').split(':');
  requireThat(!parts.length && (time.length===2 || time.length===3 && /^0{1,2}$/.test(time[2])),
    'Use HH:MM or HH:MM:00 without a timezone. Only whole minutes are supported.');
  return [component(time[1],0),component(time[0],1),dom,mo,dow];
}
function unit(text, section, warnings) {
  let current;
  const result = Object.create(null);
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^[#;]/.test(line)) continue;
    const header = /^\[([\w-]+)\]$/.exec(line);
    if (header) {
      current = header[1];
      requireThat(['Unit','Install',section].includes(current),'Unexpected section ['+current+'] in '+section+' file.');
      continue;
    }
    const match = /^([A-Za-z]\w*)\s*=\s*(.*)$/.exec(line);
    requireThat(current && match && !line.endsWith('\\'), 'Expected [Section] and one Key=value directive per line.');
    const [,key,value] = match;
    if (['OnCalendar','Unit','Persistent','ExecStart','Type'].includes(key)) {
      const target = ['ExecStart','Type'].includes(key) ? 'Service' : 'Timer';
      requireThat(current === target, key+' belongs in ['+target+'].');
    }
    if (current !== section) continue;
    const values = result[key] ||= [];
    if (value) values.push(value); else values.length = 0;
  }
  const allowed = section==='Timer' ? ['Unit','Persistent','AccuracySec','RandomizedDelaySec','OnCalendar'] :
    ['Type','ExecStart','WorkingDirectory','User','Group','Environment','EnvironmentFile'];
  const other = Object.keys(result).filter(k=>!allowed.includes(k));
  if (other.length) warnings.push('Unchecked '+section+' directives: '+other.slice(0,5).join(', ')+'. Only calendar triggers are simulated.');
  return result;
}
function checkSystemd(service,timer,name,warnings=[]) {
  const s = unit(service,'Service',warnings), t = unit(timer,'Timer',warnings);
  requireThat(s.ExecStart?.length === 1,'Use exactly one [Service] ExecStart for this job.');
  argvOf(s.ExecStart[0]);
  if (s.Type?.length) requireThat(['oneshot','simple','exec','forking','dbus','notify','notify-reload','idle'].includes(s.Type.at(-1)), 'Unknown service Type.');
  requireThat(t.OnCalendar?.length && t.OnCalendar.length <= 512,'The [Timer] section needs 1–512 OnCalendar entries.');
  if (t.Unit?.length) requireThat(t.Unit.at(-1) === name+'.service','Unit must match '+name+'.service. Update the builder job name first.');
  if (t.Persistent?.length) requireThat(/^(true|false|1|0|on|off|yes|no)$/i.test(t.Persistent.at(-1)), 'Persistent must be a boolean.');
  if (t.RandomizedDelaySec?.length || t.Persistent?.at(-1)?.match(/^(true|1|on|yes)$/i)) warnings.push('Delayed or catch-up starts are excluded from the preview.');
  return t.OnCalendar.map(calendarRule);
}
function checkCrontab(text,warnings=[]) {
  const entries = text.split('\n').map(s=>s.trim()).filter(s=>s && !s.startsWith('#'));
  requireThat(entries.length===1, 'Paste one five-field user crontab entry.');
  const fields = entries[0].split(/\s+/);
  const cron = parseCron(fields.slice(0,5));
  const command = fields.slice(5).join(' ');
  requireThat(command, 'A crontab entry needs a command after the five fields.');
  if (!/^['"]?\//.test(command)) warnings.push('Use an absolute executable path to avoid a missing PATH.');
  if (/(^|[^\\])(?:\\\\)*%/.test(command)) warnings.push('Cron splits the command at unescaped %. Escape it as \\%.');
  return cron.rules;
}
function analyze(format, files, name, after=new Date(), utc=false) {
  const warnings = [], errors = [];
  let runs = [], passed = 0;
  try {
    requireThat(Object.values(files).every(s => typeof s==='string' && s.length<=131072), 'Each file must fit in 128 KiB of text.');
    const rules = format === 'launchd' ? checkPlist(readPlist(files[name+'.plist']), warnings) :
      format === 'systemd' ? checkSystemd(files[name+'.service'],files[name+'.timer'],name,warnings) :
      checkCrontab(files.crontab,warnings);
    passed = 2;
    runs = nextRuns(rules,after,utc);
    passed++;
    if (runs.slice(1).every((date,i)=>date-runs[i]===60000)) warnings.push('Runs every minute in this window. Check runtime and overlap.');
  } catch (e) { errors.push(e.message); }
  return {warnings,errors,runs,passed};
}

const api = {field,parseCron,describe,nextRuns,argvOf,generate,checkPlist,checkSystemd,checkCrontab,calendarRule,analyze};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof document !== 'undefined') start();

function start() {
  const $ = id => document.getElementById(id);
  const inputs = [...$('fields').querySelectorAll('input')];
  const tabs = [...document.querySelectorAll('[data-format]')];
  const drafts = new Map();
  let format = 'launchd', active = 0, editing = false, files = {}, report, copied, copyVersion=0;
  const title = {launchd:'launchd',systemd:'systemd',cron:'Cron'};
  const samples = {
    clean:['30 2 * * 1-5','com.example.backup','/usr/local/bin/backup.sh --daily'],
    broken:['75 25 * * 1-5','nightly backup','./backup.sh --production']
  };
  function node(tag,txt,cls) {
    const element = document.createElement(tag);
    element.textContent = txt;
    if (cls) element.className=cls;
    return element;
  }
  function load(key) {
    const [schedule,name,command] = samples[key];
    $('name').value = name; $('command').value = command;
    setExpression(schedule);
  }
  function setExpression(value) {
    const tokens=value.trim().split(/\s+/);
    inputs.forEach((el,i)=>el.value=tokens[i] || '');
    rebuild();
  }
  function rebuild() {
    drafts.clear(); editing=false; active=0;
    render();
  }
  function build() {
    const tokens = inputs.map(el=>el.value.trim());
    const errors = [];
    const name = $('name').value, command = $('command').value;
    $('preset').value = tokens.join(' ');
    if ($('preset').selectedIndex < 0) $('preset').value = '';
    function verify(el,fn) {
      el.removeAttribute('aria-invalid');
      try { fn(); } catch(e) { el.setAttribute('aria-invalid','true'); errors.push(e.message); }
    }
    inputs.forEach((el,i)=>{
      el.classList.toggle('long',tokens[i].length>4);
      verify(el,()=>field(tokens[i],i));
    });
    const cron = errors.length ? null : parseCron(tokens);
    $('phrase').textContent = cron ? describe(cron) : 'Fix the highlighted fields to preview this schedule.';
    verify($('name'),()=>checkName(name));
    verify($('command'),()=>argvOf(command));
    files = {};
    if (!errors.length) {
      try { files = drafts.get(format) || generate(format,name,command,cron); }
      catch(e) { errors.push(e.message); }
    }
    report = errors.length ? {errors,warnings:[],runs:[],passed:0} : analyze(format,files,name,new Date(),$('zone').value==='utc');
  }
  function showReport() {
    const {errors,warnings,runs,passed}=report;
    const level = errors.length ? 'error' : warnings.length ? 'warn' : 'check';
    $('status').dataset.level=level;
    $('status').querySelector('use').setAttribute('href','#'+level);
    $('verdict').textContent = {error:'Validation failed',warn:'Review recommended',check:'All checks passed'}[level];
    $('explain').textContent = errors.length ? 'Resolve the issues below to simulate runs.' :
      warnings.length ? 'The schedule runs with caveats.' : title[format]+' syntax, job and schedule verified.';
    $('errors').textContent=errors.length; $('warnings').textContent=warnings.length; $('passed').textContent=passed;
    $('issues').replaceChildren(...errors.map(e=>node('li',e,'error')),...warnings.map(e=>node('li',e,'warn')));
    const utc = $('zone').value==='utc';
    const tz = utc ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const dateFormat = new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:tz});
    const timeFormat = new Intl.DateTimeFormat('en-GB',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:tz});
    const entries = runs.map(date=>{
      const row = node('li',dateFormat.format(date));
      const t=node('time',timeFormat.format(date));
      t.dateTime=date.toISOString(); t.title=t.dateTime; row.append(t);
      return row;
    });
    $('runs').replaceChildren(...(entries.length ? entries : [node('li','Waiting for a valid schedule.','empty')]));
    $('zoneNote').textContent = 'Simulated in '+tz+' · '+(drafts.has(format) ? 'Edited file' : 'Nominal start times');
    $('copy').disabled=!!errors.length;
  }
  function highlight(source) {
    const lines=source.replace(/\n$/,'').split('\n').map(line=>{
      const row=node('span','','line');
      if (format==='launchd') {
        const tokens=line.split(/(<[^>]*>)/g);
        tokens.forEach((s,i)=>{
          const prev=tokens[i-1];
          const cls=s.startsWith('<?') || s.startsWith('<!') ? 'muted' : i%2 ? 'tag' :
            prev==='<integer>' ? 'number' : prev==='<key>' ? 'key' : 'string';
          if (s) row.append(node('span',s,cls));
        });
      } else if (format==='systemd' && line.includes('=')) {
        const pos=line.indexOf('=');
        row.append(node('span',line.slice(0,pos),'tag'),'=',node('span',line.slice(pos+1),'string'));
      } else if (format==='cron') {
        const m=/^((?:\S+\s+){5})(.*)$/.exec(line);
        if (m) row.append(node('span',m[1],'key'),node('span',m[2],'string'));
        else row.textContent=line;
      } else row.append(node('span',line,'key'));
      return row;
    });
    $('source').firstElementChild.replaceChildren(...lines);
  }
  function copyLabel(text='Copy output') {
    $('copy').querySelector('span').textContent=text;
    $('copy').querySelector('use').setAttribute('href',text==='Copied!' ? '#check' : '#icon-copy');
  }
  function render(keepEditor=false) {
    copyVersion++; clearTimeout(copied); copyLabel();
    build(); showReport();
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.format===format)));
    const keys=Object.keys(files);
    if (!keys[active]) active=0;
    const file=keys[active];
    $('files').replaceChildren();
    if (keys.length<2) $('files').textContent=file || 'Output unavailable';
    else keys.forEach((key,i)=>{
      if (i===0) $('files').append(node('span',$('name').value,'basename'));
      const button=node('button',key.slice(key.lastIndexOf('.')),'plain');
      button.title=key;
      button.setAttribute('aria-pressed',String(i===active));
      button.onclick=()=>{active=i;render();};
      $('files').append(button);
    });
    $('draft').hidden=!drafts.has(format);
    $('edit').disabled=!file;
    $('edit').querySelector('span').textContent=editing ? 'View code' : 'Edit & validate';
    $('editor').hidden=!editing; $('source').hidden=editing;
    if (keepEditor) return;
    if (editing) {
      $('editor').value=files[file] || '';
      $('editor').focus();
    } else {
      highlight(file ? files[file] : 'Fix the builder inputs to generate output.');
      $('source').scrollTop=$('source').scrollLeft=0;
    }
  }
  for (const el of [...inputs,$('name'),$('command')]) el.addEventListener('input',rebuild);
  $('fields').addEventListener('paste',event=>{
    const data=event.clipboardData.getData('text').trim();
    if (data.split(/\s+/).length===5) {event.preventDefault();setExpression(data);}
  });
  $('preset').onchange=()=>{
    if ($('preset').value) setExpression($('preset').value);
    else inputs[0].focus();
  };
  $('broken').onclick=()=>load('broken');
  $('clean').onclick=()=>load('clean');
  $('zone').onchange=()=>{build();showReport();};
  $('guide').onclick=()=>$('help').showModal();
  $('closeHelp').onclick=()=>$('help').close();
  tabs.forEach(b=>b.onclick=()=>{format=b.dataset.format;active=0;editing=false;render();});
  $('edit').onclick=()=>{editing=!editing;render();};
  $('reset').onclick=()=>{drafts.delete(format);editing=false;render();};
  $('editor').oninput=()=>{
    files[Object.keys(files)[active]]=$('editor').value;
    drafts.set(format,files);
    render(true);
  };
  $('copy').onclick=async()=>{
    const text=Object.values(files)[active], version=++copyVersion;
    let success=false;
    try { await navigator.clipboard.writeText(text); success=true; }
    catch {
      if (version!==copyVersion) return;
      const temp=node('textarea','');
      temp.value=text;
      document.body.append(temp); temp.select();
      try { success=document.execCommand('copy'); } catch { /* Manual selection below */ }
      temp.remove();
      if (!success) {editing=true;render();$('editor').select();copyLabel('Press ⌘/Ctrl+C');return;}
    }
    if (version!==copyVersion) return;
    copyLabel('Copied!'); clearTimeout(copied); copied=setTimeout(()=>copyLabel(),1800);
  };
  load('clean');
  let tick=Math.floor(Date.now()/60000);
  setInterval(()=>{
    const current=Math.floor(Date.now()/60000);
    if (current!==tick) { tick=current;build();showReport(); }
  },1000);
}
