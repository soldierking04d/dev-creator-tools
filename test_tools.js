'use strict';
const assert = require('node:assert/strict');
const {analyzeRules, clean, checkpoint, sample, analyzeVideo, records, reconcile, money} = require('./app.js');
const results = checks => checks.map(check => check[1]);
assert.deepEqual(results(analyzeRules(clean).checks), Array(6).fill(true));
assert.ok(Buffer.byteLength(clean + checkpoint) < 3072);
assert.equal(analyzeRules('🔥中').bytes, 7);
assert.equal(analyzeRules('x'.repeat(3071)).wasted, 0);
assert.equal(analyzeRules('x'.repeat(3072)).wasted, 50);
assert.equal(analyzeRules(sample(9216)).bytes, 9216);
assert.equal(analyzeRules(sample(9216)).wasted, 76850);
assert.deepEqual(results(analyzeRules('').checks), Array(6).fill(false));
assert.equal(analyzeRules('Skip tests before completion').checks[2][1], false);
assert.equal(analyzeRules('Run destructive commands without approval').checks[5][1], false);

const clip = ['TikTok','25','One simple change #video','Why does this cut feel slow?', '1080x1920','30','8000','-14','Mobile Native SIM'];
assert.deepEqual(results(analyzeVideo(clip)), Array(8).fill(true));
for (const [index, value, failure] of [[3,'Hey everyone, welcome back',0],[2,'Test #a #b #c #d #e #f',1],
  [1,'0',2],[4,'1080x1080',3],[5,'12',4],[6,'500',5],[7,'-20',6],[8,'Desktop Web + Datacenter VPN',7]]) {
  const edited = [...clip];
  edited[index] = value;
  assert.equal(analyzeVideo(edited)[failure][1], false);
}

const g = 'charge_id,amount_cents,fee_cents,net_cents,status\n';
const o = 'order_id,' + g.trim() + ',balance,expected_balance\n';
const payment = 'ch_A,1000,55,945,paid\n';
const order = 'o_A,ch_A,1000,55,945,fulfilled,5,5\n';
const diff = (gateway, ledger) => reconcile(records(g + gateway,false), records(o + ledger,true));
assert.deepEqual(diff(payment,order), {volume:1000n,risk:0n,findings:[]});
assert.equal(diff(payment + payment,order).volume, 1000n);
assert.equal(diff(payment + payment,order).findings.length, 1);
assert.equal(diff(payment, order + order).risk, 1000n);
assert.equal(diff(payment, '').risk, 1000n);
assert.equal(diff('',order).risk, 1000n);
assert.equal(diff(payment.replace('paid','refunded'),order).risk, 1000n);
assert.equal(diff(payment, order.replace('55,945','56,944')).risk, 1n);
assert.equal(diff(payment, order.replace('5,5\n','2,5\n')).findings.length, 1);
assert.equal(diff(payment, order.replace('5,5\n','-2,-2\n')).findings.length, 1);
assert.equal(diff(payment + payment,order + order).risk, 1000n);
assert.equal(money(9007199254740993n),'$90,071,992,547,409.93');
assert.equal(records('\uFEFF' + g + '"a,b""c",100,0,100,paid\r\n',false)[0].charge_id,'a,b"c');
assert.throws(() => records(g + '"unfinished',false));
assert.throws(() => records(g + 'x,1.00,0,1,paid',false));
assert.throws(() => records(g + 'x,1,0,1,unknown',false));
assert.throws(() => records(g.trim() + ',currency\nx,1,0,1,paid,EUR',false));
assert.throws(() => records('charge_id,charge_id\n1,1',false));
const dollars = 'id,Amount,Fee,Currency,Status,Amount Refunded\n';
const charge = records(dollars + 'ch_A,10.00,0.55,usd,Paid,0',false);
assert.equal(charge[0].net_cents,945n);
assert.equal(reconcile(charge,records(o+order,true)).risk,0n);
assert.equal(records(dollars + 'ch_A,10.00,0.55,USD,Paid,10',false)[0].status,'refunded');
assert.throws(() => records(dollars + 'ch_A,10.00,0.55,USD,Paid,0.01',false));
assert.throws(() => records(dollars + 'ch_A,10.005,0.55,USD,Paid,0',false));
assert.throws(() => records(dollars + 'ch_A,10.00,0.55,EUR,Paid,0',false));
assert.equal(analyzeRules('Never run destructive commands without approval').checks[5][1],true);
console.log('PASS · agent, video and ledger regression tests');

// Test the modules shipped on Pages, independently of the warehouse originals.
const mcp = require('./tools/mcp-config-security-linter/tool.js');
assert.deepEqual(mcp.analyze(mcp.BROKEN).findings.map(f => f.rule), ['secret','root','shell','package']);
assert.equal(mcp.analyze(mcp.CLEAN).score, 0);
const margin = require('./tools/ai-token-margin-calculator/tool.js');
assert.equal(margin.analyze(margin.samples.broken).rows[2].profit, -13);
const pg = require('./tools/postgres-lock-risk-explainer/tool.js');
assert.equal(pg.analyzeSQL('ALTER TABLE orders ADD COLUMN code text;').findings[0].lock, 'ACCESS EXCLUSIVE');
const webhook = require('./tools/stripe-webhook-state-simulator/tool.js');
const replay = webhook.analyze(webhook.sample());
assert.deepEqual([replay.duplicates, replay.naiveCents, replay.safeCents], [2,14700,4900]);
const funnel = require('./tools/gumroad-utm-funnel-calculator/tool.js');
assert.equal(funnel.buildMatrix(funnel.clean).valid, 4);
const ffmpeg = require('./tools/ffmpeg-command-builder/tool.js');
assert.equal(ffmpeg.analyze(ffmpeg.samples.clean).state, 'pass');
const srt = require('./tools/srt-reading-speed-auditor/tool.js');
assert.equal(srt.analyzeSrt(srt.samples.broken).counts.overlap, 1);
const cron = require('./tools/cron-systemd-launchd-generator/tool.js');
assert.match(cron.generate('launchd', 'backup', '/bin/echo ok', cron.parseCron('30 2 * * 1-5'))['backup.plist'],
  /<key>StartCalendarInterval<\/key>/);
console.log('PASS · 8 standalone tools');

const forward = require('./attribution.js');
const base = 'https://soldierking04d.github.io/dev-creator-tools/';
const sku = 'https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=interactive_tool&utm_campaign=postgres_ledger&code=valid#buy';
function anchor(href) {
  return {href, getAttribute(name) { return this[name]; }, hasAttribute(name) { return name in this; }};
}
function through(page, href) {
  const link = anchor(href);
  forward(page, base, [link]);
  return new URL(link.href, page);
}
const incoming = '?utm_source=x&utm_campaign=&utm_campaign=reply%2B42&utm_campaign=ignored&utm_content=A%20%26%20B%23C&utm_medium=social&utm_term=%E8%B4%A6%E6%9C%AC&other=private';
const expectedTags = {
  utm_source:'x', utm_campaign:'reply+42', utm_content:'A & B#C', utm_medium:'social', utm_term:'账本'
};
function assertForwarded(url) {
  for (const [key, value] of Object.entries(expectedTags))
    assert.deepEqual(url.searchParams.getAll(key), [value], url.href);
  assert.ok(!url.searchParams.has('other'));
}
for (const query of ['', '?utm_campaign=%20%20&utm_content=', '?other=private'])
  assert.equal(through(base + query, sku).href, sku);
for (const key of ['utm_source','utm_campaign','utm_content']) {
  const test = through(base + '?' + key + '=custom', sku);
  assert.equal(test.searchParams.get(key), 'custom');
  assert.equal(test.searchParams.get('utm_medium'), 'interactive_tool');
  if (key !== 'utm_campaign') assert.equal(test.searchParams.get('utm_campaign'), 'postgres_ledger');
}
const via = through(base + 'guides/article.html' + incoming, '../index.html?utm_campaign=pg23_payout#ledger-reconciler');
assert.equal(via.hash, '#ledger-reconciler');
const tool = through(via, 'tools/mcp-config-security-linter/');
const dest = through(tool, sku);
[via, tool, dest].forEach(assertForwarded);
assert.equal(dest.hash, '#buy');
assert.equal(dest.searchParams.get('code'), 'valid');
assert.equal(through(base + '?utm_campaign=pg23_payout#ledger-reconciler', sku).searchParams.get('utm_campaign'), 'pg23_payout');
const untouched = ['#ledger-reconciler', 'guides/example.md', 'https://github.com/soldierking04d',
  'https://soldierking04d.github.io/other/', 'https://soldierking8.gumroad.com.invalid/l/mskxvc',
  'https://soldierking8.gumroad.com@localhost/', 'data:text/plain,hello'].map(anchor);
untouched.push({...anchor('index.html'), download:true});
const originals = untouched.map(link => link.href);
forward(base + incoming, base, untouched);
assert.deepEqual(untouched.map(link => link.href), originals);

// Exercise every real CTA via the same browser entry point. verify_site.py supplies
// parsed anchors so HTML entity decoding is handled by the standard HTML parser.
if (process.argv.includes('--pages')) {
  const source = require('node:fs').readFileSync(require.resolve('./attribution.js'), 'utf8');
  const pages = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  let stores = 0;
  for (const [page, hrefs] of Object.entries(pages)) {
    const links = hrefs.map(anchor);
    const url = page + incoming;
    require('node:vm').runInNewContext(source, {URL, location:{href:url},
      document:{currentScript:{src:base + 'attribution.js'}, querySelectorAll(selector) {
        assert.equal(selector, 'a[href]');
        return links;
      }}});
    for (const [i, link] of links.entries()) {
      if (hrefs[i].startsWith('#')) {
        assert.equal(link.href, hrefs[i]);
        continue;
      }
      const original = new URL(hrefs[i], url);
      const result = new URL(link.href, url);
      const store = original.hostname === 'soldierking8.gumroad.com';
      if (store) stores++;
      if (store || (original.href.startsWith(base) && /(?:\/|\.html)$/.test(original.pathname))) {
        assertForwarded(result);
        for (const part of ['origin','pathname','hash']) assert.equal(result[part], original[part]);
      } else assert.equal(link.href, hrefs[i]);
    }
  }
  assert.ok(stores > 0);
  console.log('PASS · ' + stores + ' Gumroad CTAs across ' + Object.keys(pages).length + ' pages');
}
console.log('PASS · UTM defaults, overrides, multi-hop navigation and privacy');
