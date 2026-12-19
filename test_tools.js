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
