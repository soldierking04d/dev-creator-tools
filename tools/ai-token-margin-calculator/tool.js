"use strict";

const samples = {
  broken: { price: "29", target: "70", inputRate: "2.50", outputRate: "10.00",
    input: "3000", output: "750", mcp: "2000", p50: "220", p95: "950", p99: "2100" },
  clean: { price: "29", target: "70", inputRate: "2.50", outputRate: "10.00",
    input: "3000", output: "750", mcp: "2000", p50: "100", p95: "250", p99: "410" }
};

const tiers = ["p50", "p95", "p99"];
const fields = {
  price: ["Monthly price", 2, 1e6], target: ["Target margin", 2, 100],
  inputRate: ["Input rate", 6, 1e6], outputRate: ["Output rate", 6, 1e6],
  input: ["LLM input", 0, 1e9], output: ["LLM output", 0, 1e9],
  mcp: ["MCP context", 0, 1e9], p50: ["P50", 0, 1e9],
  p95: ["P95", 0, 1e9], p99: ["P99", 0, 1e9]
};

function invalid(field, message) {
  throw Object.assign(new RangeError(message), {field});
}

function parseField(key, value) {
  const [label, places, max] = fields[key];
  const raw = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
  const [integer, fraction = ""] = raw.split(".");
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw) || (!places && raw.includes(".")) ||
      fraction.length > places || Number(raw) > max) {
    const precision = places ? "up to " + places + " decimals" : "whole numbers only";
    invalid(key, label + " must be between 0 and " + max.toLocaleString("en-US") + " (" + precision + ").");
  }
  return BigInt((integer || "0") + fraction.padEnd(places, "0"));
}

// Rates in microdollars per million tokens give picodollars per token.
// Keep costs and threshold comparisons exact until formatting for display.
const CENT = 10_000_000_000n;
const usd = units => Number(units) / 1e12;

function analyze(raw) {
  const v = {};
  for (const key of Object.keys(fields)) v[key] = parseField(key, raw?.[key]);
  if (v.p50 > v.p95) invalid("p95", "P95 requests must be at least P50.");
  if (v.p95 > v.p99) invalid("p99", "P99 requests must be at least P95.");

  const llm = v.input * v.inputRate + v.output * v.outputRate;
  const mcp = v.mcp * v.inputRate;
  const unit = llm + mcp;
  const price = v.price * CENT;
  const cap = v.price * (10000n - v.target) / 10000n;
  const rows = tiers.map(key => {
    const count = v[key];
    const cost = count * unit;
    const profit = price - cost;
    const meets = price > 0n && profit * 10000n >= price * v.target;
    const state = profit < 0n ? "red" : meets ? "green" : "amber";
    return {
      key, requests: Number(count), llm: usd(llm * count), mcp: usd(mcp * count),
      cost: usd(cost), profit: usd(profit),
      margin: price ? Number(profit * 100n) / Number(price) : null, state,
      label: ({green: "Healthy", amber: price ? "At risk" : "No sales", red: "Loss"})[state]
    };
  });
  return {
    price: usd(price), target: Number(v.target) / 100, unitCost: usd(unit), rows,
    capCredits: Number(cap), budget: usd(cap * CENT),
    // A zero-cost request has no finite spend-based count limit.
    requestLimit: unit ? cap * CENT / unit : null
  };
}

const countFormat = new Intl.NumberFormat("en-US");
const moneyFormat = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"});
const compact = new Intl.NumberFormat("en-US", {notation: "compact", maximumSignificantDigits: 3});
function money(value) {
  if (value && Math.abs(value) < 0.01) {
    return (value < 0 ? "−" : "") + "$" + Math.abs(value).toLocaleString("en-US", {maximumFractionDigits: 12});
  }
  return moneyFormat.format(value);
}
function brief(value) {
  if (Math.abs(value) >= 1e5) return "$" + compact.format(value);
  if (value && value < 0.0001) return "<$0.0001";
  return money(value);
}
function percent(value) {
  if (value === null) return "N/A";
  if (value < 0 && value > -0.05) return "<0%";
  if (value < -9999) return "<−9,999%";
  return value.toFixed(1) + "%";
}
function equivalent(result) {
  return result.requestLimit === null ? "No cost per request" :
    countFormat.format(result.requestLimit) + (result.requestLimit === 1n ? " request" : " requests") + " at this mix";
}

function buildReport(raw, result = analyze(raw)) {
  const r = result;
  return [
    "AI token burn simulator | Monthly USD per user",
    "Subscription " + money(r.price) + " | Target margin " + r.target + "%",
    "Rates per 1M tokens | Input $" + raw.inputRate + " | Output $" + raw.outputRate,
    "Tokens per request | Input " + raw.input + " | Output " + raw.output + " | Extra MCP " + raw.mcp,
    "Cost per request " + r.unitCost.toLocaleString("en-US", {style:"currency", currency:"USD", maximumFractionDigits:12}),
    ...r.rows.map(row => [
      row.key.toUpperCase(), countFormat.format(row.requests) + " requests", "LLM " + money(row.llm),
      "MCP " + money(row.mcp), "Total " + money(row.cost), "Profit " + money(row.profit),
      "Gross margin " + percent(row.margin), row.label
    ].join(" | ")),
    "Recommended hard cap " + countFormat.format(r.capCredits) + " credits per user per month (" + money(r.budget) + ")",
    equivalent(r) + ". 1 credit = $0.01 of spend. Meter actual costs before admitting requests.",
    "Model spend only. MCP context uses the input rate. Margin is undefined at zero price."
  ].join("\n");
}

function chartScale(value) {
  if (!value) return 1;
  const step = value / 4;
  const base = 10 ** Math.floor(Math.log10(step));
  const size = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(x => x * base >= step);
  return Math.max(value, 4 * base * (size ?? 10));
}

function mount() {
  const $ = id => document.getElementById(id);
  const form = $("inputs");
  const copy = $("copy-output");
  const copyLabel = copy.querySelector("span");
  let report = "";
  let resetCopy;
  const node = (tag, className, text) => {
    const item = document.createElement(tag);
    item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  };

  function drawChart(result) {
    const chart = $("chart");
    chart.replaceChildren();
    const max = chartScale(Math.max(result.price, ...result.rows.map(r => r.cost)));
    const axisMoney = v => {
      if (v === 0) return "$0";
      if (v >= 1e4) return "$" + compact.format(v);
      if (v < 0.001) return "$" + v.toExponential(1).replace(".0e", "e");
      return "$" + Number(v.toPrecision(5));
    };
    for (let i = 0; i <= 4; i++) {
      const tick = node("div", "tick");
      tick.setAttribute("aria-hidden", "true");
      tick.style.bottom = i * 25 + "%";
      tick.append(node("span", "", axisMoney(i * max / 4)));
      chart.append(tick);
    }
    result.rows.forEach((row, i) => {
      const col = node("div", "column");
      const bar = node("div", "stack");
      const context = node("i", "");
      const name = row.key.toUpperCase() + " · " + ["Median", "Heavy", "Power"][i];
      const info = "LLM  " + money(row.llm) + "\nMCP  " + money(row.mcp) + "\nTotal  " + money(row.cost);
      col.tabIndex = 0;
      col.setAttribute("role", "img");
      col.setAttribute("aria-label", name + ", " + info.replaceAll("\n", ", "));
      bar.style.height = row.cost / max * 100 + "%";
      context.style.height = (row.cost ? row.mcp / row.cost * 100 : 0) + "%";
      bar.append(context, node("i", ""));
      col.append(bar, node("span", "axis", name), node("span", "tooltip", info));
      chart.append(col);
    });
    const price = node("div", "price-line");
    price.style.bottom = result.price / max * 100 + "%";
    price.append(node("span", "", axisMoney(result.price)));
    chart.append(price);
  }

  function render(selected = "") {
    for (const key of Object.keys(samples)) $(key).setAttribute("aria-pressed", String(key === selected));
    clearTimeout(resetCopy);
    copyLabel.textContent = "Copy output";
    $("manual").hidden = true;
    $("manual").value = report = "";
    $("message").textContent = "";
    for (const input of form.elements) input.removeAttribute("aria-invalid");
    const raw = Object.fromEntries(new FormData(form));
    let result;
    try {
      result = analyze(raw);
    } catch (error) {
      if (!error.field) throw error;
      form.elements[error.field].setAttribute("aria-invalid", "true");
      $("error").textContent = error.message;
      $("error").hidden = $("empty").hidden = false;
      $("report").hidden = $("cap").hidden = $("live").hidden = copy.disabled = true;
      return;
    }
    $("error").hidden = $("empty").hidden = true;
    $("report").hidden = $("cap").hidden = $("live").hidden = copy.disabled = false;
    $("cards").replaceChildren(...result.rows.map(row => {
      const card = node("article", "card " + row.state);
      const top = node("div", "card-top", row.key.toUpperCase());
      top.append(node("span", "state", row.label));
      card.append(top, node("strong", "", percent(row.margin)), node("p", "", brief(row.cost) + " cost"));
      return card;
    }));
    drawChart(result);
    $("credits").textContent = countFormat.format(result.capCredits);
    $("budget").textContent = money(result.budget) + " spend limit";
    $("equivalent").textContent = equivalent(result);
    report = buildReport(raw, result);
  }

  function showResults() {
    const target = copy.disabled ? $("error") : document.querySelector(".results");
    target.scrollIntoView({block:"nearest"});
  }

  function loadSample(key) {
    for (const [name, value] of Object.entries(samples[key])) form.elements[name].value = value;
    render(key);
    if (matchMedia("(max-width: 920px)").matches) showResults();
    $("message").textContent = key === "clean" ? "Clean sample loaded" : "Broken production sample loaded";
  }

  copy.addEventListener("click", async () => {
    const text = report;
    if (!text) return;
    let success = false;
    try {
      await navigator.clipboard.writeText(text);
      success = true;
    } catch {
      if (text !== report) return;
      const manual = $("manual");
      manual.value = text;
      manual.hidden = false;
      manual.focus({preventScroll:true});
      manual.select();
      try { success = document.execCommand("copy"); } catch { /* Keep text selected. */ }
      if (success) {
        manual.hidden = true;
        copy.focus({preventScroll:true});
      } else {
        manual.scrollIntoView({block:"center"});
      }
    }
    if (text !== report) return;
    copyLabel.textContent = success ? "Copied!" : "Copy manually";
    $("message").textContent = success ? "Report copied" : "Copy the selected report manually";
    clearTimeout(resetCopy);
    resetCopy = setTimeout(() => { copyLabel.textContent = "Copy output"; }, 2200);
  });
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", () => render());
  $("jump").addEventListener("click", showResults);
  for (const key of Object.keys(samples)) $(key).addEventListener("click", () => loadSample(key));
  $("reset").addEventListener("click", () => { form.reset(); render(); $("message").textContent = "Defaults restored"; });
  for (const id of ["help", "method"]) $(id).addEventListener("click", () => $("guide").showModal());
  render();
}

if (typeof module !== "undefined") module.exports = {analyze, buildReport, samples, chartScale};
if (typeof document !== "undefined") mount();
