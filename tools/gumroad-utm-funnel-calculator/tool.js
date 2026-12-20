'use strict';

const clean = {
  impressions: 100000, click: 5, optin: 30, upsell: 4, pwyw: 0.50, price: 48, spend: 600,
  destination: 'https://example.com/free-tool', campaign: 'pro_launch',
  channels: [['twitter', 'social', 'launch_post'], ['reddit', 'social', 'tutorial'],
    ['newsletter', 'email', 'welcome'], ['youtube', 'video', 'description']]
};
const broken = {
  impressions: 80000, click: 0.5, optin: 3, upsell: 0, pwyw: 0, price: 48, spend: 800,
  destination: 'https://example.com/free-tool?utm_source=old#offer', campaign: 'Pro Launch',
  channels: [['Twitter', 'Social', 'Launch post'], ['twitter', 'social', 'launch_post'], ['newsletter', '', 'welcome']]
};

const fieldNames = {
  impressions:'Impressions', click:'Free tool click rate', optin:'Email opt-in rate',
  upsell:'Pro upsell rate', pwyw:'Average PWYW', price:'Pro list price', spend:'Campaign spend'
};
const cash = ['price', 'pwyw', 'spend'];
const money = n => n == null ? '—' : n.toLocaleString('en-US', {style:'currency', currency:'USD'});
const number = n => n.toLocaleString('en-US', {maximumFractionDigits:2});
const percent = n => n == null ? '—' : (n > 0 ? '+' : '') + number(n) + '%';
const slug = value => String(value ?? '').normalize('NFKC').toLowerCase().trim()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_|_$/g, '');

function calculate(data) {
  const values = {}, errors = {};
  for (const [key, label] of Object.entries(fieldNames)) {
    const whole = key === 'impressions';
    const max = whole ? 1e9 : cash.includes(key) ? 1e6 : 100;
    const raw = String(data[key] ?? '').trim();
    const valid = whole ? /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) : /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw);
    const value = Number(raw.replaceAll(',', ''));
    if (!valid || value > max) {
      errors[key] = label + ' must be ' + (whole ? 'a whole number' : 'a number') +
        ' from 0 to ' + number(max) + (whole ? '.' : ' with up to two decimals.');
    }
    values[key] = value;
  }
  if (Object.keys(errors).length) return {errors};
  const {impressions, click, optin, upsell, price, pwyw, spend} = values;
  // Keep fractional expected sales through the last stage. Rates are basis
  // points, so the denominators grow by exactly 10,000 at every step.
  const basis = rate => BigInt(Math.round(rate * 100));
  const visitUnits = BigInt(impressions) * basis(click);
  const leadUnits = visitUnits * basis(optin);
  const saleUnits = leadUnits * basis(upsell);
  const visits = Number(visitUnits) / 1e4;
  const leads = Number(leadUnits) / 1e8;
  const sales = Number(saleUnits) / 1e12;
  const unit = Math.round(Math.round(price * 100) * 0.75);
  const cents = (amount, scale) => Number((amount + scale / 2n) / scale);
  const tips = cents(leadUnits * basis(pwyw), 100000000n);
  const pro = cents(saleUnits * BigInt(unit), 1000000000000n);
  if (tips + pro > 2 ** 52) {
    return {errors:{impressions:'Reduce the volume or price to keep revenue accurate to the cent.'}};
  }
  const cost = Math.round(spend * 100);
  const profit = tips + pro - cost;
  return {errors, ...values, visits, leads, sales, discount:unit/100, tips:tips/100, pro:pro/100,
    gross:(tips+pro)/100, profit:profit/100, roi:cost ? profit/cost*100 : null,
    proRoi:cost ? (pro-cost)/cost*100 : null, cpl:leads ? spend/leads : null};
}

function buildMatrix({destination, campaign, channels}) {
  let base, error = '';
  const name = slug(campaign);
  try {
    const raw = String(destination ?? '').trim();
    base = new URL(raw);
    if (!/^https?:\/\/[^\s/\\?#]+/i.test(raw) || /[\s\\]/.test(raw) || base.username || base.password) {
      error = 'Enter a full HTTP or HTTPS URL without spaces or login details.';
    }
  } catch { error = 'Enter a full HTTP or HTTPS destination URL.'; }
  if (!error && !name) error = 'Enter a campaign name with letters or numbers.';
  if (!error && !channels.length) error = 'Add at least one channel.';
  if (!error) {
    for (const key of [...base.searchParams.keys()]) {
      if (/^utm_/i.test(key)) base.searchParams.delete(key);
    }
  }
  const seen = new Set();
  const rows = channels.map(fields => {
    const [source, medium, content] = fields.map(slug);
    const key = JSON.stringify([source, medium, content]);
    let issue = '';
    if (!source || !medium) issue = 'Source and medium required.';
    else if (fields[2]?.trim() && !content) issue = 'Use letters or numbers in content.';
    else if (seen.has(key)) issue = 'Duplicate channel. Change its tags.';
    else seen.add(key);
    let url = '';
    if (!error && !issue) {
      const link = new URL(base);
      link.searchParams.set('utm_source', source);
      link.searchParams.set('utm_medium', medium);
      link.searchParams.set('utm_campaign', name);
      if (content) link.searchParams.set('utm_content', content);
      url = link.href;
    }
    return {source, medium, campaign:name, content, url, issue};
  });
  const valid = rows.filter(row => row.url).length;
  const tsv = !error && valid === rows.length ?
    ['utm_source\tutm_medium\tutm_campaign\tutm_content\turl',
      ...rows.map(r => [r.source, r.medium, r.campaign, r.content, r.url].join('\t'))].join('\n') : '';
  return {rows, valid, error, tsv};
}

function analyze(data) {
  const model = calculate(data), matrix = buildMatrix(data);
  const checks = [];
  function check(weight, state, text) {
    checks.push({state, text, points:state === 'green' ? weight : state === 'amber' ? weight/2 : 0});
  }
  if (Object.keys(model.errors).length) {
    check(30, 'red', 'Correct the highlighted model inputs.');
    check(40, 'red', 'Returns unavailable until inputs are valid.');
  } else {
    const {impressions, visits, leads, sales, profit, roi, discount} = model;
    if (!sales) check(30, 'red', !impressions ? 'Add impressions to start the funnel.' :
      !visits ? 'No tool visits. Check the click rate.' : !leads ? 'No email leads. Check opt-in.' : 'No Pro sales. Check the upsell rate.');
    else if (sales < 1) check(30, 'amber', 'Fewer than one expected Pro sale.');
    else check(30, 'green', 'All four funnel stages are converting.');
    if (profit < 0) check(40, 'red', 'Revenue falls ' + money(-profit) + ' short of spend.');
    else if (!discount) check(40, 'amber', 'Set a paid Pro price to model upsell revenue.');
    else if (roi === null) check(40, 'amber', 'Add campaign spend to measure ROI.');
    else if (!profit) check(40, 'amber', 'Break-even only. Review pricing or spend.');
    else check(40, 'green', 'Positive return on campaign spend.');
  }
  if (matrix.error) check(30, 'red', matrix.error);
  else if (!matrix.tsv) check(30, 'red', 'Fix missing or duplicate tags in the UTM matrix.');
  else if (matrix.valid === 1) check(30, 'amber', 'Add a second channel to compare traffic.');
  else check(30, 'green', 'All ' + matrix.valid + ' UTM links are valid and unique.');
  const state = checks.some(c => c.state === 'red') ? 'red' : checks.some(c => c.state === 'amber') ? 'amber' : 'green';
  return {model, matrix, checks, state, score:checks.reduce((sum, c) => sum+c.points, 0)};
}

if (typeof module !== 'undefined') module.exports = {calculate, buildMatrix, analyze, clean, broken};
if (typeof document !== 'undefined') init();

function init() {
  const el = id => document.getElementById(id);
  const set = (id, text) => { el(id).textContent = text; };
  const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
  const channelList = el('channels');
  let result, toastTimer;
  function toast(message) {
    clearTimeout(toastTimer);
    set('toast', message);
    toastTimer = setTimeout(() => set('toast', ''), 2300);
  }
  async function copy(text, message) {
    if (!text) return;
    try { await navigator.clipboard.writeText(text); }
    catch {
      const box = el('manual').querySelector('textarea');
      box.value = text;
      el('manual').showModal();
      box.select();
      try { if (!document.execCommand('copy')) return; }
      catch { return; }
      el('manual').close();
    }
    toast(message);
  }

  function addRow(fields = ['', '', '']) {
    const row = document.createElement('div');
    row.className = 'row';
    for (const [i, label] of ['Source', 'Medium', 'Content'].entries()) {
      const wrap = document.createElement('label');
      const input = document.createElement('input');
      wrap.innerHTML = '<span>' + label + '</span>';
      input.value = fields[i];
      input.maxLength = 100;
      input.spellcheck = false;
      input.placeholder = ['source','medium','optional'][i];
      input.setAttribute('aria-label', label);
      wrap.append(input);
      row.append(wrap);
    }
    const output = document.createElement('div');
    output.className = 'url';
    output.innerHTML = '<input readonly aria-label="Generated URL"><p class="error"></p>' +
      '<button class="icon" title="Copy link" aria-label="Copy link">' + icon('copy') + '</button>';
    const link = output.querySelector('input');
    link.onclick = () => link.select();
    output.querySelector('button').onclick = () => copy(link.value, 'Link copied');
    const remove = document.createElement('button');
    remove.className = 'icon remove';
    remove.title = 'Remove channel';
    remove.setAttribute('aria-label', remove.title);
    remove.innerHTML = icon('close');
    remove.onclick = () => { row.remove(); render(); };
    row.append(output, remove);
    channelList.append(row);
    return row;
  }

  // Smooth plateaus keep every stage legible, even with large conversion drops.
  function draw(model) {
    const valid = model.impressions > 0;
    const sizes = [70];
    for (const rate of [model.click, model.optin, model.upsell]) {
      const prev = sizes.at(-1);
      sizes.push(rate && prev ? prev * (0.55 + 0.45 * Math.sqrt(rate / 100)) : 0);
    }
    const y = (i, f) => (76 + sizes[i] * f).toFixed(2);
    function line(f) {
      let d = 'M0 ' + y(0,f) + ' H85';
      for (let i = 1; i <= 3; i++) {
        const x = i*200;
        d += ' C' + (x-15) + ' ' + y(i-1,f) + ' ' + (x+15) + ' ' + y(i,f) + ' ' + (x+105) + ' ' + y(i,f);
      }
      return d + ' H800';
    }
    let shape = line(-1) + ' V' + y(3,1) + ' H705';
    for (let i = 3; i >= 1; i--) {
      const x = i*200;
      shape += ' C' + (x+15) + ' ' + y(i,1) + ' ' + (x-15) + ' ' + y(i-1,1) + ' ' + (i === 1 ? 85 : x-95) + ' ' + y(i-1,1);
    }
    let svg = '<path d="' + shape + ' H0Z" fill="url(#spectrum)" opacity=".66" mask="url(#wash)"/>';
    for (let i=-8;i<=8;i++) {
      const edge = Math.abs(i) === 8;
      svg += '<path d="' + line(i/8) + '" fill="none" stroke="url(#spectrum)" stroke-width="' +
        (edge ? 1.7 : 0.9) + '" opacity="' + (edge ? 1 : 0.48) + '"/>';
    }
    set('paths', '');
    if (valid) el('paths').innerHTML = svg;
  }

  function render() {
    const rows = [...channelList.children];
    const data = {destination:el('destination').value, campaign:el('campaign').value,
      channels:rows.map(row => [...row.querySelectorAll('label input')].map(input => input.value))};
    for (const key in fieldNames) data[key] = el(key).value;
    result = analyze(data);
    const {model:m, matrix, checks, score, state} = result;
    const valid = !Object.keys(m.errors).length;
    for (const key in fieldNames) el(key).setAttribute('aria-invalid', Boolean(m.errors[key]));
    set('inputError', Object.values(m.errors).join(' '));
    el('copyModel').disabled = !valid;
    const counts = {views:m.impressions, visits:m.visits, leads:m.leads, sales:m.sales};
    for (const [id, value] of Object.entries(counts)) {
      set(id, !valid ? '—' : value > 0 && value < 0.01 ? '<0.01' : number(value));
    }
    for (const [id, value] of Object.entries({ctr:m.click, leadRate:m.optin, saleRate:m.upsell})) {
      set(id, valid ? number(value)+'%' : '—');
    }
    for (const id of ['discount','gross','profit','cpl']) set(id, money(m[id]));
    set('roi', percent(m.roi));
    for (const id of ['profit','roi']) {
      el(id).className = m[id] == null ? '' : m[id] > 0 ? 'green' : m[id] < 0 ? 'red' : 'amber';
    }
    set('math', valid ? 'PWYW ' + money(m.tips) + ' + Pro ' + money(m.pro) + ' − spend ' +
      money(m.spend) + ' = ' + money(m.profit) + ' net profit. Pro-only ROI against full spend: ' +
      percent(m.proRoi) + '.' : 'Correct the model inputs first.');
    draw(m);
    set('score', score);
    el('arc').setAttribute('stroke-dasharray', score + ' 100');
    el('score').closest('section').className = 'panel diagnostics ' + state;
    set('status', {green:'All checks passed', amber:'Review advised', red:'Needs attention'}[state]);
    el('checks').replaceChildren(...checks.map(c => {
      const item = document.createElement('li');
      item.className = c.state;
      item.innerHTML = icon(c.state === 'green' ? 'check' : 'alert');
      item.append(c.text);
      return item;
    }));
    set('matrixError', matrix.error);
    set('count', matrix.valid + (matrix.valid === 1 ? ' link' : ' links'));
    el('copyOutput').disabled = !matrix.tsv;
    rows.forEach((row, i) => {
      const {url, issue} = matrix.rows[i];
      const link = row.querySelector('[readonly]');
      link.value = link.title = url;
      link.hidden = Boolean(issue);
      row.querySelector('.error').textContent = issue;
      row.querySelector('.url button').disabled = !url;
    });
  }

  function load(sample, modelOnly = false) {
    for (const key in fieldNames) {
      el(key).value = key === 'impressions' ? number(sample[key]) :
        cash.includes(key) ? sample[key].toFixed(2) : sample[key];
    }
    if (!modelOnly) {
      el('destination').value = sample.destination;
      el('campaign').value = sample.campaign;
      channelList.replaceChildren();
      sample.channels.forEach(addRow);
    }
    render();
  }

  el('guide').onclick = () => el('help').showModal();
  el('clean').onclick = () => { load(clean); toast('Clean sample loaded'); };
  el('broken').onclick = () => { load(broken); toast('Broken production sample loaded'); };
  el('resetModel').onclick = () => { load(clean, true); toast('Model inputs reset'); };
  el('add').onclick = () => { const row = addRow(); render(); row.querySelector('input').focus(); };
  el('copyOutput').onclick = () => copy(result.matrix.tsv, 'UTM matrix copied');
  el('copyModel').onclick = () => {
    const m = result.model;
    const report = Object.entries(fieldNames).map(([key, name]) => name + '\t' +
      (cash.includes(key) ? money(m[key]) : number(m[key]) + (key === 'impressions' ? '' : '%')));
    for (const [id, label] of Object.entries({visits:'Free tool visits', leads:'Email leads', sales:'Pro sales',
      discount:'Pro price (25% off)', gross:'Gross revenue', profit:'Net profit', cpl:'Cost per lead', roi:'Campaign ROI'})) {
      report.push(label + '\t' + el(id).textContent);
    }
    copy([...report, el('math').textContent].join('\n'), 'Forecast copied');
  };
  el('impressions').onfocus = e => { e.target.value = e.target.value.replace(/^(\d{1,3}(?:,\d{3})+)$/, s => s.replaceAll(',', '')); };
  el('impressions').onblur = e => {
    if (/^\d{1,10}$/.test(e.target.value)) e.target.value = number(Number(e.target.value));
  };
  document.querySelector('main').addEventListener('input', render);
  load(clean);
}
