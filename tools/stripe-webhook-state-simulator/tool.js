"use strict";

// The same pure replay engine runs in the browser and the Node test suite.
const Simulator = (() => {
  const states = new Map([
    ["checkout.session.completed", "Pending"],
    ["checkout.session.async_payment_succeeded", "Paid"],
    ["checkout.session.async_payment_failed", "Failed"],
    ["checkout.session.expired", "Expired"],
    ["invoice.created", "Draft"],
    ["invoice.finalized", "Open"],
    ["invoice.payment_failed", "Failed"],
    ["invoice.payment_succeeded", "Paid"],
    ["invoice.paid", "Paid"]
  ]);
  const rank = { Draft: 0, Pending: 1, Open: 1, Failed: 2, Expired: 2, Complete: 2, Paid: 3 };
  const MAX = 200;
  function sample(broken = true) {
    const invoice = {id: "in_1042", currency: "usd"};
    const session = {id: "cs_1042", invoice: invoice.id, currency: "usd", amount_total: 4900, payment_status: "unpaid"};
    const event = (id, type, seconds, object) => ({
      id: "evt_" + id, type, created: 1767272400 + seconds, data: {object: {...object}}
    });
    const checkout = event("1A2B", "checkout.session.completed", 0, session);
    const created = event("2B3C", "invoice.created", 1, invoice);
    const finalized = event("3C4D", "invoice.finalized", 2, invoice);
    const paid = event("4D5E", "invoice.paid", 5, {...invoice, amount_paid: 4900});
    const success = event("5E6F", "invoice.payment_succeeded", 6, {...invoice, amount_paid: 4900});
    return broken ? [checkout, paid, finalized, structuredClone(paid), structuredClone(checkout), success]
      : [checkout, created, finalized, paid];
  }
  function normalize(event, index) {
    const fail = message => { throw new Error("Delivery " + (index + 1) + " — " + message); };
    const idOK = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
    if (!idOK(event?.id)) fail("Use a valid event ID (letters, digits, _ or -).");
    const {id, type, created} = event;
    if (!states.has(type)) fail("Unsupported event type. Choose one of the listed events.");
    if (!Number.isSafeInteger(created) || created < 0 || created > 253402300799) fail("created must be Unix seconds.");
    const o = event.data?.object;
    if (!idOK(o?.id)) fail("data.object.id is required and must be a valid ID.");
    if (o.currency != null && (typeof o.currency !== "string" || o.currency.toLowerCase() !== "usd")) fail("Only USD is supported.");
    const checkout = type.startsWith("checkout.");
    const invoice = checkout ? (o.invoice === null || o.invoice === undefined ? null :
      typeof o.invoice === "object" ? o.invoice.id : o.invoice) : o.id;
    if (invoice !== null && !idOK(invoice)) fail("Invalid invoice reference.");
    const key = invoice ? "invoice/" + invoice : "session/" + o.id;
    let state = states.get(type);
    if (type === "checkout.session.completed") {
      if (!["paid", "unpaid", "no_payment_required"].includes(o.payment_status))
        fail("Set payment_status to paid, unpaid or no_payment_required.");
      if (o.payment_status === "paid") state = "Paid";
      if (o.payment_status === "no_payment_required") state = "Complete";
    }
    const amount = checkout ? o.amount_total : o.amount_paid;
    if ((state === "Paid" || amount != null) &&
        (!Number.isSafeInteger(amount) || amount < 0 || amount > 999999999999))
      fail((checkout ? "amount_total" : "amount_paid") + " must be 0–999999999999 USD cents.");
    return {id, type, created, object: (checkout ? "session/" : "invoice/") + o.id,
      key, state, cents: state === "Paid" ? amount : 0};
  }
  function analyze(events) {
    if (!Array.isArray(events) || events.length > MAX) throw new Error("Enter a JSON array of up to " + MAX + " events.");
    const inbox = new Map(), payments = new Map(), links = new Map();
    const naive = new Map(), guarded = new Map(), journal = [], trace = [];
    let latest = -1, duplicates = 0, late = 0, regressions = 0, repeats = 0;
    let naiveCents = 0, safeCents = 0, naivePosts = 0;
    for (const [i, event] of events.entries()) {
      const e = normalize(event, i);
      const {id, type, created, object, key, state, cents} = e;
      const duplicate = inbox.has(id);
      if (duplicate && JSON.stringify(inbox.get(id)) !== JSON.stringify(e))
        throw new Error("Delivery " + (i + 1) + " — conflicting payload for " + id + ". Use a new event ID.");
      if (links.has(object) && links.get(object) !== key)
        throw new Error("Delivery " + (i + 1) + " — use a consistent invoice link for " + object + ".");
      links.set(object, key);
      const outOfOrder = !duplicate && created < latest;
      latest = Math.max(latest, created);
      if (outOfOrder) late++;
      const before = naive.get(object);
      const previous = guarded.get(object);
      const regression = rank[state] < (rank[previous] ?? -1);
      naive.set(object, state);
      naiveCents += cents;
      if (cents > 0) naivePosts++;
      let action, posted = 0;
      if (duplicate) {
        action = "Duplicate ignored";
        duplicates++;
      } else {
        inbox.set(id, e);
        if (regression) {
          regressions++;
          action = "Kept " + previous.toLowerCase();
        } else {
          guarded.set(object, state);
          action = state;
          if (state === "Paid" && payments.has(key)) {
            if (payments.get(key) !== cents)
              throw new Error("Delivery " + (i + 1) + " — inconsistent full payment amount for " + key + ".");
            action = "Already booked";
            repeats++;
          } else if (state === "Paid") {
            payments.set(key, cents);
            if (cents > 0) {
              posted = cents;
              safeCents += cents;
              journal.push({delivery: i + 1, eventId: id, key, debit: "Stripe clearing",
                credit: "Customer balance", debitCents: cents, creditCents: cents});
              action = "Booked";
            }
          }
        }
      }
      trace.push({delivery: i + 1, id, type, key, created, duplicate, outOfOrder, regression,
        naiveState: state, previousNaive: before ?? null, inboxState: guarded.get(object),
        action, cents, posted, naiveCents, safeCents});
    }
    const prevented = naiveCents - safeCents;
    return {currency: "USD", deliveries: events.length, duplicates, late, regressions, repeats,
      severity: duplicates || naivePosts > journal.length ? "red" : late || regressions ? "amber" : "green",
      naiveCents, safeCents, prevented, naivePosts, safePosts: journal.length,
      naiveStates: Object.fromEntries(naive), inboxStates: Object.fromEntries(guarded),
      inbox: [...inbox.keys()], journal, trace};
  }
  return {sample, analyze, types: [...states.keys()], MAX};
})();

if (typeof module !== "undefined") module.exports = Simulator;
if (typeof document !== "undefined") startLab();

function startLab() {
  const $ = id => document.getElementById(id);
  const paths = {
    shield: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8.5 11.5l2.5 2.5 5-5",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.6 2.5Q12 12.5 12 14 M12 17h.01",
    bolt: "M13 2L4 14h7l-1 8 10-13h-8z",
    check: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8 12l3 3 5-6",
    layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
    copy: "M10 9h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2 M4 16q-2 0-2-2V4q0-2 2-2h10q2 0 2 2v1",
    shuffle: "M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3 M3 18h2q2 0 4-3 M15 8q1-2 3-2h3m-3-3 3 3-3 3",
    list: "M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1",
    code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
    plus: "M12 5v14M5 12h14", x: "M6 6l12 12M6 18 18 6",
    pulse: "M2 12h5l3-9 4 18 3-9h5",
    prev: "M6 5v14m12-14-9 7 9 7z", next: "M18 5v14M6 5l9 7-9 7z",
    play: "M6 4l13 8-13 8z", pause: "M8 5v14m8-14v14",
    terminal: "M3 5l7 7-7 7m10 0h8", grip: "M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1",
    invoice: "M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 4h6",
    bag: "M4 7h16l1 14H3z M8 9V6a4 4 0 0 1 8 0v3",
    trash: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
    warn: "M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z M12 9v4m0 4h.01"
  };
  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (name === "grip" ? 3.1 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
  }
  document.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
  document.querySelectorAll(".close").forEach(b => b.onclick = () => b.closest("dialog").close());
  const usd = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD"});
  const money = cents => usd.format(cents / 100);
  const number = n => String(n).padStart(2, "0");
  const time = t => new Date(t * 1000).toISOString().slice(11,19);
  let events, full, result, timer, toast, ledger = false;
  function notify(text) {
    clearTimeout(toast);
    $("message").textContent = text;
    toast = setTimeout(() => $("message").textContent = "", 2300);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function load(next) {
    const validated = Simulator.analyze(next);
    stop();
    events = next;
    full = validated;
    $("events").innerHTML = full.trace.map((e,i) => {
      const session = e.type.startsWith("checkout.");
      const flag = e.duplicate ? '<span class="flag red">Duplicate</span>' :
        e.outOfOrder ? '<span class="flag amber">Late</span>' :
        e.regression ? '<span class="flag amber">Stale</span>' :
        e.action === "Already booked" ? '<span class="flag amber" title="Different event ID, same payment key">Same key</span>' : "";
      // Only allowlisted type strings and validated identifiers reach this template.
      return `<li class="event" data-index="${i}">
        <button class="grip icon" aria-label="Move delivery ${i+1} with arrow keys" title="Drag or use ↑ and ↓">${icon("grip")}</button>
        <span class="num">${number(i+1)}</span>
        <button class="edit" title="Edit delivery ${i+1}">
          <span class="kind ${session?"violet":"blue"}">${icon(session?"bag":"invoice")}</span>
          <span><span class="name">${e.type.replaceAll(".", ".<wbr>").replaceAll("_", "_<wbr>")}</span><span class="meta">${e.id} · ${time(e.created)} UTC</span></span>
        </button>${flag}
        <div class="tools"><button class="icon duplicate" aria-label="Duplicate delivery ${i+1}" title="Duplicate" ${events.length===Simulator.MAX?"disabled":""}>${icon("copy")}</button>
        <button class="icon remove" aria-label="Remove delivery ${i+1}" title="Remove">${icon("trash")}</button></div></li>`;
    }).join("") || '<li class="empty">Add an event or load a sample to begin.</li>';
    $("add").disabled = events.length >= Simulator.MAX;
    $("shuffle").disabled = events.length < 2;
    $("seek").max = events.length;
    paint(events.length, false);
  }
  function paint(n, follow = true) {
    if (n === events.length) stop();
    result = n === events.length ? full : Simulator.analyze(events.slice(0,n));
    const r = result;
    $("total").textContent = n;
    $("dups").textContent = r.duplicates;
    $("late").textContent = r.late;
    $("dupCard").className = "score " + (r.duplicates ? "red" : "green");
    $("lateCard").className = "score " + (r.late ? "amber" : "green");
    $("saved").textContent = money(r.prevented);
    $("naive").textContent = money(r.naiveCents);
    $("safe").textContent = money(r.safeCents);
    const extras = r.naivePosts - r.safePosts;
    const count = n => n + (n === 1 ? " posting" : " postings");
    $("naiveNote").innerHTML = icon(r.severity === "green" ? "check" : "warn") + count(r.naivePosts) +
      (extras ? " · " + extras + " extra" : r.regressions ? " · State regression" : r.duplicates ? " · Retries" : r.late ? " · Late event" : " · In sync");
    $("safeNote").innerHTML = icon("check") + count(r.safePosts) + " · Balanced";
    $("naiveCard").className = "handler " + (r.severity === "green" ? "violet" : r.severity);
    $("step").textContent = n + " / " + events.length;
    $("play").innerHTML = timer ? icon("pause")+"Pause" : icon("play")+(n && n < events.length ? "Resume" : "Replay");
    $("play").disabled = $("seek").disabled = !events.length;
    $("seek").value = n;
    $("prev").disabled = n === 0;
    $("next").disabled = n === events.length;
    [...$("events").children].forEach((el,i) => {
      el.classList.toggle("future", i >= n && events.length > 0);
      el.classList.toggle("selected", i === n - 1 && n < events.length);
    });
    const queue = $("events");
    if (!n) queue.scrollTop = 0;
    if (follow && n && queue.scrollHeight > queue.clientHeight) {
      const row = queue.children[n-1].getBoundingClientRect();
      const box = queue.getBoundingClientRect();
      if (row.top < box.top) queue.scrollTop += row.top - box.top;
      else if (row.bottom > box.bottom) queue.scrollTop += row.bottom - box.bottom;
    }
    plot();
    log();
  }
  function log() {
    $("trace").setAttribute("aria-pressed", String(!ledger));
    $("ledger").setAttribute("aria-pressed", String(ledger));
    const cols = ledger ? ["#", "Payment key", "Debit", "Credit"] : ["#", "Webhook event", "Naive handler", "Double-entry inbox"];
    const rows = ledger ? result.journal.map(j => [j.delivery, j.key, j.debit+" +"+money(j.debitCents), j.credit+" +"+money(j.creditCents)])
      : result.trace.map(e => [e.delivery, e.type, e.cents ? "+"+money(e.cents) :
        e.regression && e.previousNaive && e.previousNaive !== e.naiveState ? e.previousNaive+" → "+e.naiveState : e.naiveState,
        e.posted ? "+"+money(e.posted) : e.action]);
    $("log").innerHTML = rows.length ? '<table><thead><tr>'+cols.map(s=>"<th>"+s+"</th>").join("")+
      "</tr></thead><tbody>"+rows.map(row=>'<tr>'+row.map((v,i)=>
        '<td class="green"'+(i>1?' data-label="'+cols[i]+'"':"")+'>'+(i?v:number(v))+"</td>").join("")+"</tr>").join("")+"</tbody></table>"
      : '<p class="empty">'+(ledger?"No paid postings in this snapshot.":"No deliveries processed.")+"</p>";
  }
  function plot() {
    const w = $("plot").clientWidth, h = $("plot").clientHeight;
    if (!w || !h) return;
    const max = Math.max(full.naiveCents, 4);
    const base = 10 ** Math.floor(Math.log10(max / 4));
    const tick = [1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,9,10].map(v=>Math.ceil(v*base)).find(v=>v*4>=max);
    const compact = new Intl.NumberFormat("en-US", {notation:"compact", maximumFractionDigits:2});
    const label = c => "$" + (c >= 10000000 ? compact.format(c/100) : String(c/100));
    const left = 13 + Math.max(...[0,1,2,3,4].map(i=>label(i*tick).length))*7.3;
    const floor = h-30, right = w-13;
    const x = i => left + (right-left)*i/Math.max(events.length,1);
    const y = c => floor - (floor-13)*c/(4*tick);
    const step = Math.max(1,Math.ceil(events.length / Math.max(1,Math.floor((right-left)/42))));
    const color = getComputedStyle($("naiveCard")).getPropertyValue("--tone").trim();
    let svg = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Posted after ${result.deliveries} deliveries: naive ${money(result.naiveCents)}, inbox ${money(result.safeCents)}">
      <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="${color}" stop-opacity=".19"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;
    for (let i=0;i<=4;i++) {
      const cy = y(i*tick);
      svg += `<path class="axis" d="M${left} ${cy}H${right}"/><text x="${left-10}" y="${cy+4}" text-anchor="end">${label(i*tick)}</text>`;
    }
    for (let i=0;i<=events.length;i++) {
      if (i===0 || i===events.length || (i%step===0 && events.length-i>=step))
        svg += `<text x="${x(i)}" y="${h-7}" text-anchor="middle">${i?number(i):"Start"}</text>`;
    }
    const values = [{naiveCents:0,safeCents:0}, ...result.trace];
    function series(field, stroke, radius) {
      const points = values.map((v,i)=>x(i)+","+y(v[field]));
      const end = x(points.length-1);
      if (field==="naiveCents") svg += `<polygon fill="url(#fill)" points="${points.join(" ")} ${end},${floor}"/>`;
      svg += `<polyline points="${points.join(" ")}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>`;
      values.forEach((v,i) => {
        if (events.length<24 || i===values.length-1)
          svg += `<circle cx="${x(i)}" cy="${y(v[field])}" r="${radius}" fill="${stroke}" stroke="#121a28" stroke-width="1.5"/>`;
      });
    }
    series("naiveCents",color,6);
    series("safeCents","#43dfb0",3.8);
    const dx = x(1)-left;
    values.forEach((v,i)=>{
      svg += `<rect class="point" data-n="${i}" x="${x(i)-dx/2}" y="0" width="${dx}" height="${floor+8}"><title>${i?"Delivery "+i:"Start"} · Naive ${money(v.naiveCents)} · Inbox ${money(v.safeCents)}</title></rect>`;
    });
    $("plot").innerHTML = svg + "</svg>";
  }
  function seek(n) { stop(); paint(n); }
  $("plot").onclick = e => { if (e.target.dataset.n !== undefined) seek(Number(e.target.dataset.n)); };
  $("seek").oninput = e => seek(e.target.valueAsNumber);
  $("prev").onclick = () => seek(result.deliveries-1);
  $("next").onclick = () => seek(result.deliveries+1);
  $("play").onclick = () => {
    if (timer) return seek(result.deliveries);
    timer = setInterval(() => paint(result.deliveries+1), 950);
    paint(result.deliveries===events.length ? 0 : result.deliveries);
  };
  $("trace").onclick = () => { ledger = false; log(); };
  $("ledger").onclick = () => { ledger = true; log(); };
  $("guide").onclick = () => { seek(result.deliveries); $("help").showModal(); };
  $("clean").onclick = () => { load(Simulator.sample(false)); notify("Clean sample loaded"); };
  $("broken").onclick = () => { load(Simulator.sample()); notify("Broken production sample loaded"); };
  $("shuffle").onclick = () => {
    const next = events.slice();
    for (let i=next.length-1;i>0;i--) {
      const j = Math.floor(Math.random()*(i+1));
      [next[i],next[j]] = [next[j],next[i]];
    }
    if (next.every((e,i)=>e.id===events[i].id)) next.push(next.shift());
    load(next);
  };

  function move(from, to) {
    if (to<0 || to>=events.length || from===to) return;
    const next = events.slice();
    next.splice(to,0,next.splice(from,1)[0]);
    load(next);
    $("events").children[to].querySelector(".grip").focus({preventScroll:true});
  }
  const list = $("events");
  list.onkeydown = e => {
    if (!e.target.matches(".grip") || !["ArrowDown","ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const i = Number(e.target.closest("li").dataset.index);
    move(i, i+(e.key==="ArrowDown"?1:-1));
  };
  list.onpointerdown = e => {
    const grip = e.target.closest(".grip");
    if (!grip || e.button !== 0) return;
    const start = Number(grip.closest("li").dataset.index);
    grip.setPointerCapture(e.pointerId);
    let target;
    grip.onpointermove = ev => {
      const box = list.getBoundingClientRect();
      if (ev.clientY < box.top+24) list.scrollTop -= 14;
      if (ev.clientY > box.bottom-24) list.scrollTop += 14;
      target?.classList.remove("target");
      target = document.elementFromPoint(ev.clientX,ev.clientY)?.closest(".event");
      target?.classList.add("target");
    };
    grip.onlostpointercapture = () => { target?.classList.remove("target"); grip.onpointermove = null; };
    grip.onpointerup = () => { if (target) move(start, Number(target.dataset.index)); };
  };
  list.onclick = e => {
    const button = e.target.closest("button");
    if (!button) return;
    const i = Number(button.closest("li").dataset.index);
    const next = events.slice();
    if (button.matches(".remove")) { next.splice(i,1); load(next); }
    if (button.matches(".duplicate")) { next.splice(i,0,structuredClone(events[i])); load(next); }
    if (button.matches(".edit")) edit(i);
  };

  function openEditor(title, html, read) {
    seek(result.deliveries);
    $("editorTitle").textContent = title;
    $("fields").innerHTML = html;
    $("error").textContent = "";
    $("form").onsubmit = e => {
      e.preventDefault();
      try {
        const next = read();
        load(next);
        $("editor").close();
      } catch (err) { $("error").textContent = err.message; }
    };
    $("editor").showModal();
  }
  $("json").onclick = () => {
    openEditor("Edit sequence JSON", `<label for="raw">Stripe event array · arrival order</label>
      <p class="hint">Up to ${Simulator.MAX} snapshot events. Use Unix seconds for created and USD cents for amount_paid or amount_total. Include payment_status on completed sessions.</p>
      <textarea id="raw" spellcheck="false" autocomplete="off" required></textarea>
      <details><summary>Supported event types</summary>${Simulator.types.join("<br>")}</details>`,
    () => JSON.parse($("raw").value));
    $("raw").value = JSON.stringify(events,null,2);
  };
  function edit(index) {
    const old = events[index];
    const o = old?.data.object;
    const id = old?.id;
    const isRetry = old && events.filter(e=>e.id===id).length>1;
    const input = (key,title,attrs="") => `<label for="${key}">${title}</label><input id="${key}" autocomplete="off" ${attrs}>`;
    openEditor(old?"Edit delivery "+(index+1):"Add event",
      `<label for="type">Event type</label><select id="type">${Simulator.types.map(t=>"<option>"+t+"</option>").join("")}</select>
      ${input("eventId","Event ID","required")}${isRetry?'<p class="hint">Keeping the ID updates all of its retries. Use a new ID to edit just this delivery.</p>':""}
      ${input("objectId","Object ID","required")}
      <div id="linkField">${input("linkId","Linked invoice ID (optional)")}</div>
      <div id="statusField"><label for="payment">Payment status</label><select id="payment"><option>unpaid</option><option>paid</option><option>no_payment_required</option></select></div>
      ${input("created","Created (Unix seconds)",'type="number" min="0" required')}
      <div id="amountField">${input("amount","Payment amount (USD cents)",'type="number" min="0" max="999999999999"')}</div>`,
      () => {
        const type = $("type").value, session = type.startsWith("checkout.");
        const sameType = old?.type === type;
        const object = {...(sameType ? o : {}), id:$("objectId").value.trim(),currency:"usd"};
        if (session) delete object.invoice;
        if (session && $("linkId").value.trim()) object.invoice = $("linkId").value.trim();
        if (!$("statusField").hidden) object.payment_status = $("payment").value;
        if (!$("amountField").hidden) object[session?"amount_total":"amount_paid"] = $("amount").valueAsNumber;
        const event = {...old,type,id:$("eventId").value.trim(),created:$("created").valueAsNumber,data:{...old?.data,object}};
        if (!old) return [...events,event];
        return events.map((e,i)=>i===index || (event.id===id && e.id===id) ? event : e);
      });
    let serial = events.length+1;
    while (events.some(e=>e.id==="evt_local"+serial || e.data.object.id==="in_local"+serial)) serial++;
    $("type").value = old?.type ?? "invoice.paid";
    $("eventId").value = id ?? "evt_local"+serial;
    $("objectId").value = o?.id ?? "in_local"+serial;
    $("created").value = old?.created ?? (events.length?Math.max(...events.map(e=>e.created))+1:Math.floor(Date.now()/1000));
    $("linkId").value = o?.invoice?.id ?? o?.invoice ?? "";
    $("payment").value = o?.payment_status ?? "unpaid";
    $("amount").value = o?.amount_paid ?? o?.amount_total ?? 4900;
    function toggle() {
      const type = $("type").value;
      $("linkField").hidden = !type.startsWith("checkout.");
      $("statusField").hidden = type !== "checkout.session.completed";
      $("amountField").hidden = !["invoice.paid","invoice.payment_succeeded","checkout.session.completed","checkout.session.async_payment_succeeded"].includes(type);
      $("amount").required = !$("amountField").hidden;
      $("amount").disabled = $("amountField").hidden;
      if (!old && /^(in|cs)_local\d+$/.test($("objectId").value))
        $("objectId").value = ($("linkField").hidden?"in":"cs")+"_local"+serial;
    }
    $("type").onchange = toggle;
    if (!old) $("editor").addEventListener("close", () => {
      if (events.length > index) list.scrollTop = list.scrollHeight;
    }, {once:true});
    toggle();
  }
  $("add").onclick = () => edit(events.length);
  $("copy").onclick = async () => {
    const text = JSON.stringify(result,null,2);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.append(area);
      area.focus({preventScroll:true});
      area.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch {}
      area.remove();
      if (!copied) {
        openEditor("Copy output manually", '<textarea id="manual" readonly aria-label="Output JSON"></textarea>',()=>events);
        $("manual").value = text;
        $("manual").select();
        $("save").hidden = true;
        $("editor").addEventListener("close",()=>{ $("save").hidden = false; },{once:true});
        return;
      }
    }
    notify("Output copied as JSON");
  };
  load(Simulator.sample());
  new ResizeObserver(plot).observe($("plot"));
}
