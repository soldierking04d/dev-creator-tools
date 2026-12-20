'use strict';

const samples = {
  broken: `1
00:00:01,800 --> 00:00:03,600
This is where it all started.

2
00:00:03,800 --> 00:00:05,100
I quit my job and bought a one-way ticket.

3
00:00:05,300 --> 00:00:08,400
I had a backpack and a camera.

4
00:00:07,600 --> 00:00:10,000
And absolutely no plan.

5
00:00:10,200 --> 00:00:11,600
By sunrise, I was already lost in the city.

6
00:00:11,800 --> 00:00:14,000
Then I heard the music.

7
00:00:19,600 --> 00:00:21,800
It came from a tiny café.

8
00:00:22,000 --> 00:00:24,300
A stranger waved me over.

9
00:00:24,500 --> 00:00:25,900
He handed me an old photograph of this street.

10
00:00:26,100 --> 00:00:28,900
I recognized the building.

11
00:00:29,200 --> 00:00:32,200
And the woman in the doorway.

12
00:00:32,500 --> 00:00:35,000
It was my grandmother.`,
  clean: `1
00:00:00,100 --> 00:00:02,500
I found my grandmother in a photo.

2
00:00:02,700 --> 00:00:05,100
A stranger gave it to me.

3
00:00:05,300 --> 00:00:08,400
I had just arrived in the city.

4
00:00:08,600 --> 00:00:10,600
No map. No plan.

5
00:00:10,800 --> 00:00:13,300
By sunrise, I was lost.

6
00:00:13,500 --> 00:00:16,000
Then I heard the music.

7
00:00:16,200 --> 00:00:18,800
It came from a tiny café.

8
00:00:19,000 --> 00:00:21,400
A stranger waved me over.

9
00:00:21,600 --> 00:00:24,500
He showed me a photo of this street.

10
00:00:24,700 --> 00:00:27,400
I recognized the building.

11
00:00:27,600 --> 00:00:30,500
And the woman in the doorway.

12
00:00:30,700 --> 00:00:33,000
How did he know her?`
};

const checks = {
  fast: ['Fast cues', 'Fast cue', '> 20 CPS'],
  overlap: ['Overlaps', 'Overlap', ''],
  gap: ['Long gaps', 'Long gap', '> 4.5s'],
  hook: ['3s hook', 'Weak hook', ''],
  error: ['Format errors', 'Format error', '']
};
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function visibleText(raw) {
  return raw.replace(/<\/?(?:b|i|u|s|font|strong|em|span|ruby|rt)(?:\s[^<>]*)?>/gi, '')
    .replace(/\{\\[^{}]*\}/g, '').replace(/<br\s*\/?>/gi, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, key) =>
      ({amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' '})[key])
    .replace(/[ \t]*\n[ \t]*/g, ' ').trim();
}

function countCharacters(text) {
  if (!segmenter || /^[\x20-\x7e]*$/.test(text)) return Array.from(text).length;
  let n = 0;
  for (const part of segmenter.segment(text)) n++;
  return n;
}

function timestamp(value) {
  const match = /^(\d{1,6}):([0-5]\d):([0-5]\d)[,.](\d{1,3})$/.exec(value);
  if (!match) return NaN;
  return ((+match[1] * 60 + +match[2]) * 60 + +match[3]) * 1000 + +match[4].padEnd(3, '0');
}

function clock(ms, precise = true) {
  const pad = n => String(n).padStart(2, '0');
  const hours = Math.floor(ms / 3600000);
  return (hours ? pad(hours) + ':' : '') + pad(Math.floor(ms / 60000) % 60) +
    ':' + pad(Math.floor(ms / 1000) % 60) + (precise ? '.' + String(ms % 1000).padStart(3, '0') : '');
}

const seconds = ms => (ms / 1000).toString() + 's';
const rate = cps => cps > 20 && cps < 20.05 ? '>20' : cps.toFixed(1);

function analyzeSrt(input) {
  const text = input.replace(/\r\n?/g, '\n');
  const cues = [], issues = [], gaps = [];
  const counts = {fast: 0, overlap: 0, gap: 0, hook: 0, error: 0};
  function flag(kind, cue, detail, time = cue.start) {
    counts[kind]++;
    issues.push({kind, cue, detail, time});
  }
  // Keep source offsets even when the time order differs from the file order.
  const lines = text.split('\n');
  let offset = 0, block = 0;
  for (let i = 0; i < lines.length;) {
    const from = offset;
    const row = i;
    if (!lines[i].trim()) { offset += lines[i++].length + 1; continue; }
    block++;
    const numbered = /^\d+$/.test(lines[i].trim());
    const id = numbered ? lines[i].trim() : String(block);
    if (numbered) offset += lines[i++].length + 1;
    const match = /^([\d:,.]+)\s*-->\s*([\d:,.]+)(?:\s+.*)?$/.exec(lines[i]?.trim() || '');
    if (match) offset += lines[i++].length + 1;
    const body = i;
    while (i < lines.length && lines[i].trim()) {
      // Some exporters omit the blank line between numbered cues.
      if (i > row && (/^\d+$/.test(lines[i].trim()) && lines[i + 1]?.includes('-->') ||
          /^\s*\d+:\d+:\d+[.,]\d+\s*-->/.test(lines[i]))) break;
      offset += lines[i++].length + 1;
    }
    const cue = {id, row, from, to: offset - 1};
    const start = match ? timestamp(match[1]) : NaN;
    const end = match ? timestamp(match[2]) : NaN;
    const content = visibleText(lines.slice(body, i).join('\n'));
    if (!Number.isFinite(start + end)) {
      flag('error', cue, 'Use HH:MM:SS,mmm --> HH:MM:SS,mmm.');
    } else if (end <= start) {
      flag('error', cue, 'End time must be later than start time.');
    } else if (!content) {
      flag('error', cue, 'Add visible subtitle text.');
    } else {
      const chars = countCharacters(content);
      const cps = chars * 1000 / (end - start);
      cues.push({...cue, start, end, content, chars, cps, fast: cps > 20});
    }
  }

  cues.sort((a, b) => a.start - b.start);
  let latest = null, coverage = 0;
  for (const cue of cues) {
    const previousEnd = latest?.end ?? 0;
    coverage += Math.max(0, Math.min(3000, cue.end) - Math.max(cue.start, previousEnd));
    if (latest && cue.start < previousEnd) {
      cue.overlapEnd = Math.min(cue.end, previousEnd);
      flag('overlap', cue, `Overlaps cue ${latest.id} by ${seconds(cue.overlapEnd - cue.start)}. Adjust the cut.`);
    } else if (latest && cue.start - previousEnd > 4500) {
      gaps.push({start: previousEnd, end: cue.start, cue});
      flag('gap', cue, `${seconds(cue.start - previousEnd)} without captions before cue ${cue.id}. Check the pause.`, previousEnd);
    }
    if (cue.fast) {
      const needed = cue.chars / 20;
      flag('fast', cue, `${rate(cue.cps)} CPS · Shorten the text or allow ${needed}s for ${cue.chars} characters.`);
    }
    if (cue.end > previousEnd) latest = cue;
  }
  if (cues.length && (cues[0].start > 1000 || coverage < 1500)) {
    const detail = cues[0].start > 1000
      ? `First cue starts at ${seconds(cues[0].start)}. Start within the first second.`
      : `Only ${seconds(coverage)} covered in the first 3s. Aim for at least 1.5s.`;
    flag('hook', cues[0], detail, 0);
  }
  issues.sort((a, b) => (a.time ?? -1) - (b.time ?? -1) || (a.kind === 'hook' ? -1 : b.kind === 'hook' ? 1 : 0));
  return {cues, gaps, issues, counts, duration: latest?.end ?? 0, coverage, lineCount: lines.length};
}

function report(result) {
  const {counts, cues, duration, issues} = result;
  const hook = !cues.length ? 'N/A' : counts.hook ? 'Weak' : 'Pass';
  const lines = [
    'CueScope — SRT pacing report',
    `${cues.length} valid cues · ${clock(duration)} · ${issues.length} findings`,
    `Fast (>20 CPS): ${counts.fast} | Overlaps: ${counts.overlap} | Long gaps (>4.5s): ${counts.gap} | 3s hook: ${hook} | Format errors: ${counts.error}`,
    'Hook target: start by 1s and cover at least 1.5s of the first 3s.', ''
  ];
  for (const {kind, cue, detail, time} of issues) {
    lines.push(`${time == null ? 'Line ' + (cue.row + 1) : clock(time)} · Cue ${cue.id} · ${checks[kind][1]} — ${detail}`);
  }
  if (!issues.length) lines.push(cues.length ? 'All checks passed.' : 'No captions to check.');
  return lines.join('\n');
}

if (typeof module !== 'undefined') module.exports = {analyzeSrt, samples, report};
if (typeof document !== 'undefined') init();

function init() {
  const $ = id => document.getElementById(id);
  const source = $('captions'), chart = $('chart'), issues = $('issues');
  const ctx = chart.getContext('2d');
  let result, filter = '', copyTimer, revision = 0;
  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const tone = kind => ['gap','hook'].includes(kind) ? 'warn' : 'bad';
  const metricButtons = {};
  for (const kind of ['fast','overlap','gap','hook']) {
    const button = document.createElement('button');
    button.innerHTML = `<span class="metric-icon">${icon(kind)}</span><span class="metric-label">${checks[kind][0]}<b></b></span>`;
    button.title = 'Filter diagnostics by ' + checks[kind][0].toLowerCase();
    button.onclick = () => {
      filter = filter === kind ? '' : kind;
      renderIssues();
      if (window.innerWidth <= 850) $('results-title').closest('section').scrollIntoView({block: 'nearest'});
    };
    metricButtons[kind] = button;
    $('metrics').append(button);
  }

  function selectCue(cue) {
    if (!cue) return;
    source.focus({preventScroll: true});
    source.setSelectionRange(cue.from, cue.to);
    const height = parseFloat(getComputedStyle(source).lineHeight);
    source.scrollTop = Math.max(0, (cue.row - 1) * height);
    source.scrollLeft = 0;
    source.scrollIntoView({block: 'nearest'});
  }

  function renderIssues() {
    for (const [kind, button] of Object.entries(metricButtons)) {
      const n = result.counts[kind];
      const ready = result.cues.length > 0;
      const value = !ready ? '—' : kind === 'hook' ? (n ? 'Weak' : 'Pass') : String(n);
      button.className = 'metric ' + (!ready ? 'neutral' : n ? tone(kind) : 'good');
      button.setAttribute('aria-pressed', String(filter === kind));
      button.disabled = !ready;
      button.querySelector('b').innerHTML = value + (checks[kind][2] ? `<small>${checks[kind][2]}</small>` : '');
    }
    const list = result.issues.filter(item => !filter || item.kind === filter);
    $('filter').hidden = !filter;
    $('filter').firstElementChild.textContent = filter ? checks[filter][0] : '';
    $('count').textContent = list.length;
    $('status').textContent = `${result.cues.length} cues, ${list.length} findings shown.`;
    issues.replaceChildren();
    issues.scrollTop = 0;
    if (!list.length) {
      const ready = result.cues.length > 0;
      const title = !ready ? 'Ready to check' : filter ? 'No matching issues' : 'All checks passed';
      const message = !ready ? 'Paste SRT text or load a sample to begin.' : filter ? 'Show all to review other checks.' : 'Reading speed, timing, and opening coverage look good.';
      issues.innerHTML = `<div class="empty ${ready ? 'good' : 'neutral'}">${icon(ready ? 'pass' : 'input')}<b>${title}</b>${message}</div>`;
      return;
    }
    // Bound the number of live rows for feature-length subtitle files.
    let shown = 0;
    function more() {
      const end = Math.min(list.length, shown + 100);
      for (; shown < end; shown++) {
        const {kind, cue, detail, time} = list[shown];
        const item = document.createElement('button');
        item.className = 'issue ' + tone(kind);
        item.title = 'Select source at line ' + (cue.row + 1);
        item.innerHTML = icon(kind) + `<strong>${checks[kind][1]}<em></em><time></time></strong><svg class="jump" aria-hidden="true"><use href="#jump"/></svg><span class="detail"></span>`;
        item.querySelector('em').textContent = 'Cue ' + cue.id;
        item.querySelector('time').textContent = time == null ? 'Line ' + (cue.row + 1) : clock(time);
        item.lastElementChild.textContent = detail;
        item.onclick = () => selectCue(cue);
        issues.append(item);
      }
      if (shown < list.length) {
        const next = document.createElement('button');
        next.textContent = 'Show more findings';
        next.onclick = () => { next.remove(); more(); issues.children[end].focus(); };
        issues.append(next);
      }
    }
    more();
  }

  function refresh() {
    revision++;
    filter = '';
    clearTimeout(copyTimer);
    $('copy-report').lastElementChild.textContent = 'Copy report';
    result = analyzeSrt(source.value);
    $('lines').textContent = Array.from({length: result.lineCount}, (_, i) => i + 1).join('\n');
    $('lines').scrollTop = source.scrollTop;
    const n = result.cues.length;
    $('stats').textContent = `${n} cue${n === 1 ? '' : 's'}  ·  ${clock(result.duration)}`;
    $('copy-report').disabled = !n && !result.issues.length;
    $('tip').hidden = true;
    renderIssues();
    drawTimeline();
  }

  function replace(value) {
    source.value = value;
    source.scrollTop = source.scrollLeft = 0;
    source.setSelectionRange(0, 0);
    refresh();
  }
  async function openFile(file) {
    if (!file) return;
    if (!/\.srt$/i.test(file.name)) return window.alert('Choose a .srt subtitle file.');
    const current = ++revision;
    try {
      const text = await file.text();
      if (current === revision) replace(text);
    } catch {
      if (current === revision) window.alert('Could not read this file. Try pasting the captions instead.');
    }
  }
  source.oninput = refresh;
  source.onpaste = event => {
    // Replace an untouched sample when pasting a whole subtitle file.
    if (source.selectionStart === source.selectionEnd &&
        (source.value === samples.broken || source.value === samples.clean) &&
        /\d+:\d+:\d+[,.]\d+\s*-->/.test(event.clipboardData?.getData('text/plain') || '')) {
      source.select();
    }
  };
  source.onscroll = () => { $('lines').scrollTop = source.scrollTop; };
  source.ondragover = event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    source.parentElement.classList.add('drag');
  };
  source.ondragleave = () => source.parentElement.classList.remove('drag');
  source.ondrop = event => {
    source.ondragleave();
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    openFile(event.dataTransfer.files[0]);
  };
  $('file').onchange = event => { openFile(event.target.files[0]); event.target.value = ''; };
  $('browse').onclick = () => $('file').click();
  $('reset').onclick = () => { replace(''); source.focus(); };
  $('load-broken').onclick = () => replace(samples.broken);
  $('load-clean').onclick = () => replace(samples.clean);
  $('rules').onclick = () => $('guide').showModal();
  $('show-all').onclick = () => { filter = ''; renderIssues(); issues.focus(); };
  $('copy-report').onclick = async () => {
    const output = report(result);
    const current = revision;
    try {
      await navigator.clipboard.writeText(output);
    } catch {
      const manual = $('manual'), area = manual.querySelector('textarea');
      area.value = output;
      manual.showModal();
      area.select();
      try { if (!document.execCommand('copy')) return; } catch { return; }
      manual.close();
    }
    if (current !== revision) return;
    $('copy-report').lastElementChild.textContent = 'Copied!';
    $('status').textContent = 'Full report copied.';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { $('copy-report').lastElementChild.textContent = 'Copy report'; }, 1800);
  };

  function drawTimeline() {
    const w = chart.clientWidth, h = chart.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    chart.width = Math.round(w * dpr);
    chart.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);
    const {duration, cues, gaps} = result;
    const y = (h - 25) / 2;
    const styles = getComputedStyle(chart);
    const color = key => styles.getPropertyValue('--' + key).trim();
    const x = time => time / duration * w;
    ctx.font = '11px Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = color('muted');
    if (!duration) {
      ctx.fillText('No timed cues', w / 2, h / 2);
      return;
    }
    const target = duration / Math.max(2, Math.floor(w / 90));
    const unit = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 2.5, 5, 10].map(n => Math.round(n * unit)).find(n => n >= target) || 1;
    const label = time => step < 1000 ? seconds(time) : clock(time, time % 1000 !== 0);
    function tick(time, align) {
      const pos = Math.min(w - 1, Math.round(x(time)));
      ctx.fillStyle = '#293747';
      ctx.fillRect(pos, 0, 1, h - 22);
      ctx.textAlign = align;
      ctx.fillStyle = '#99aabe';
      ctx.fillText(label(time), pos, h - 4);
    }
    tick(0, 'left');
    const margin = ctx.measureText(label(duration)).width + 32;
    for (let time = step; time < duration; time += step) {
      if (x(time) > margin && x(time) < w - margin) tick(time, 'center');
    }
    tick(duration, 'right');
    ctx.fillStyle = '#354456';
    for (let i = 1; i * step / 5 < duration; i++) {
      if (i % 5) ctx.fillRect(Math.round(x(i * step / 5)), h - 26, 1, 4);
    }
    ctx.fillStyle = '#364557';
    ctx.fillRect(0, Math.floor(y), w, 1);
    const mint = color('mint'), red = color('red'), purple = color('purple');
    const spacing = w < 600 ? 3 : 4.5;
    ctx.lineCap = 'round';
    for (const cue of cues) {
      const left = x(cue.start), right = x(cue.end);
      const width = right - left;
      const bars = Math.max(1, Math.floor(width / spacing));
      const words = cue.content.split(/\s+/u);
      const letters = Array.from(cue.content);
      ctx.lineWidth = Math.min(Math.max(width, 1), spacing * .6);
      for (let i = 0; i < bars; i++) {
        const frac = (i + .5) / bars;
        const pos = left + frac * width;
        const word = words[Math.floor(frac * words.length)];
        const ch = letters[Math.floor(frac * letters.length)];
        const emphasis = /\s/.test(ch) ? .22 : /[.,!?]/.test(ch) ? .38 : 1;
        const weight = .22 + Math.min(word.length, 9) * .046 + (ch.codePointAt(0) % 11) * .026;
        const height = y * Math.min(.94, (.66 + Math.min(cue.cps, 32) / 60) * weight) * emphasis;
        ctx.strokeStyle = cue.overlapEnd && pos < x(cue.overlapEnd) ? purple : cue.fast ? red : mint;
        ctx.beginPath();
        ctx.moveTo(pos, y - height);
        ctx.lineTo(pos, y + height);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    for (const gap of gaps) {
      const left = x(gap.start), width = x(gap.end) - left;
      const middle = left + width / 2;
      ctx.fillStyle = '#ffbf6010';
      ctx.fillRect(left, 1, width, 2 * y - 2);
      ctx.strokeStyle = '#ffbf6077';
      ctx.setLineDash([3, 4]);
      ctx.strokeRect(left, 1, width, 2 * y - 2);
      ctx.setLineDash([]);
      const title = seconds(gap.end - gap.start) + (width > 104 ? ' gap' : '');
      const tw = ctx.measureText(title).width;
      if (width > tw + 6) {
        ctx.fillStyle = '#22262c';
        ctx.fillRect(middle - tw / 2 - 4, y - 10, tw + 8, 20);
        ctx.fillStyle = color('amber');
        ctx.fillText(title, middle, y + 4);
      }
    }
  }
  function atPointer(event) {
    const rect = chart.getBoundingClientRect();
    const t = (event.clientX - rect.left) / rect.width * result.duration;
    const gap = result.gaps.find(g => t >= g.start && t < g.end);
    const cue = gap?.cue || result.cues.findLast(c => t >= c.start && t < c.end) ||
      result.cues.find(c => t < c.start) || result.cues.at(-1);
    return {gap, cue, t};
  }
  chart.onpointermove = event => {
    const {gap, cue, t} = atPointer(event);
    if (!cue) return;
    const tip = $('tip');
    tip.hidden = false;
    tip.textContent = gap ? seconds(gap.end - gap.start) + ' gap' :
      t < cue.start ? 'Next · Cue ' + cue.id : `Cue ${cue.id} · ${rate(cue.cps)} CPS`;
    tip.style.left = Math.max(0, Math.min(chart.clientWidth - tip.offsetWidth, event.offsetX - tip.offsetWidth / 2)) + 'px';
  };
  chart.onpointerleave = () => { $('tip').hidden = true; };
  chart.onclick = event => selectCue(atPointer(event).cue);
  new ResizeObserver(drawTimeline).observe(chart);
  replace(samples.broken);
}
