"use strict";

const platforms = ["tiktok", "shorts", "reels"];
const rates = ["24", "25", "30", "50", "60", "source"];
const framingModes = ["crop", "fit", "original"];
const defaults = Object.freeze({
  platform: "tiktok", source: "input.mp4", output: "tiktok-clean.mp4",
  rate: "30", framing: "crop", loudness: true, color: true, strip: true
});
const samples = {
  clean: {...defaults, platform: "shorts", source: "studio-master.mov", output: "shorts-clean.mp4"},
  broken: {...defaults, platform: "reels", source: "camera roll.mov", output: "reels-draft.mp4",
    rate: "source", framing: "original", loudness: false, color: false, strip: false}
};

// Quote paths for a POSIX shell. A leading ./ keeps filenames out of FFmpeg's
// protocol and option parsers, even for names such as "-" and "pipe:1".
function quote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

function localFile(value) {
  if (value.startsWith("/") || /^\.{1,2}\//.test(value)) return value;
  return "./" + value;
}

function pathKey(value) {
  const parts = [];
  for (const part of value.normalize().toLowerCase().split("/")) {
    if (!part || part === ".") continue;
    if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
    else parts.push(part);
  }
  return (value.startsWith("/") ? "/" : "") + parts.join("/");
}

function validate(config) {
  if (!platforms.includes(config.platform) || !rates.includes(config.rate) ||
      !framingModes.includes(config.framing) ||
      ["loudness", "color", "strip"].some(key => typeof config[key] !== "boolean")) {
    return {error: "Choose valid export settings."};
  }
  for (const field of ["source", "output"]) {
    const value = config[field];
    const label = field === "source" ? "input" : "output";
    if (typeof value !== "string" || !value.trim() || /(?:^|\/)\.{0,2}$/.test(value))
      return {field, error: "Enter an " + label + " filename."};
    if (value !== value.trim() || /[\x00-\x1f\x7f\u2028\u2029]/.test(value))
      return {field, error: "Remove control characters or outer spaces from the " + label + " path."};
    if (/^(?:[a-z][\w+.-]*:|~\/|\/\/)/i.test(value) || value.includes("\\"))
      return {field, error: "Use a local POSIX path such as clips/video.mp4."};
  }
  if (!/[^/]\.mp4$/i.test(config.output)) return {field: "output", error: "Choose an output filename ending in .mp4."};
  if (pathKey(config.source) === pathKey(config.output)) return {field: "output", error: "Choose a different output path to protect the source."};
  return null;
}

function buildCommand(c) {
  const crop = c.framing === "crop";
  const original = c.framing === "original";
  const cfr = c.rate !== "source";
  let scale = original ? "scale=ceil(iw/2)*2:ceil(ih/2)*2" :
    "scale=1080:1920:force_original_aspect_ratio=" + (crop ? "increase" : "decrease") +
    ":force_divisible_by=2:reset_sar=1";
  if (c.color) scale += ":out_color_matrix=bt709:out_range=tv:out_primaries=bt709:out_transfer=bt709";
  if (!original) scale += crop ? ",crop=1080:1920" : ",pad=1080:1920:(ow-iw)/2:(oh-ih)/2";
  const lines = [
    "ffmpeg -hide_banner -n -protocol_whitelist file -i " + quote(localFile(c.source)),
    "-map 0:V:0 -map '0:a:0?'",
    "-vf " + quote(scale),
    cfr ? "-r " + c.rate + " -fps_mode cfr" : "-fps_mode passthrough",
    "-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p",
    c.color && "-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv",
    c.loudness && "-af 'loudnorm=I=-14:TP=-1.5:LRA=11'",
    "-c:a aac -b:a 192k -ar 48000 -ac 2",
    c.strip && "-map_metadata -1 -map_metadata:s -1 -map_chapters -1",
    "-movflags +faststart " + quote(localFile(c.output))
  ];
  return lines.filter(Boolean).join(" " + String.fromCharCode(92, 10) + "  ");
}

function analyze(c) {
  const invalid = validate(c);
  const checks = [
    ["Framing", c.framing === "original" ? "Source size" : "1080 × 1920", c.framing === "original" ? "fail" : "pass"],
    ["Frame rate", c.rate === "source" ? "Source" : c.rate + " fps CFR", c.rate === "source" ? "fail" : "pass"],
    ["Loudness", c.loudness ? "−14 LUFS" : "Unadjusted", c.loudness ? "pass" : "warn"],
    ["Color space", c.color ? "BT.709" : "Auto", c.color ? "pass" : "warn"],
    ["Metadata", c.strip ? "Stripped" : "Retained", c.strip ? "pass" : "warn"]
  ];
  if (invalid) checks.unshift(["Settings", "Invalid", "fail"]);
  const score = invalid ? 0 : checks.reduce((sum, [, , state]) =>
    sum + {pass: 20, warn: 10, fail: 0}[state], 0);
  const state = checks.some(row => row[2] === "fail") ? "fail" : score === 100 ? "pass" : "warn";
  return {checks, score, state, command: invalid ? "" : buildCommand(c), ...invalid};
}

function init() {
  const byId = id => document.getElementById(id);
  const form = byId("settings");
  const fields = form.elements;
  const copy = byId("copy");
  const message = byId("message");
  const code = byId("code");
  const copyText = copy.querySelector("span");
  let current, timer;
  const icon = name => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + name);
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
  };
  function showCode(command) {
    code.replaceChildren();
    // Match quoted strings as a unit. All text, including file paths, stays inert.
    const tokens = /('(?:[^']|'\\'')*'|ffmpeg|-[a-z][a-z0-9_:]*|\\\n)/gi;
    for (const [i, part] of command.split(tokens).entries()) {
      if (!(i % 2)) { code.append(part); continue; }
      const tag = document.createElement({"'":"span", "-":"em", "f":"b"}[part[0]] || "i");
      tag.textContent = part;
      code.append(tag);
    }
  }
  function render() {
    clearTimeout(timer);
    copyText.textContent = "Copy command";
    const config = Object.fromEntries(Object.keys(defaults).map(key => {
      const input = fields.namedItem(key);
      return [key, input.type === "checkbox" ? input.checked : input.value];
    }));
    current = analyze(config);
    const {score, state, checks, command, field, error} = current;
    byId("preview").dataset.mode = config.framing;
    byId("preview").querySelector("figcaption").textContent = config.framing === "original" ? "Source" : "9:16";
    for (const key of ["source", "output"]) fields.namedItem(key).setAttribute("aria-invalid", String(field === key));
    byId("gauge").dataset.state = state;
    byId("score").textContent = score;
    byId("meter").setAttribute("stroke-dasharray", (score * .75) + " 100");
    byId("meter").setAttribute("opacity", score ? "1" : "0");
    byId("verdict").textContent = {pass: "Ready", warn: "Review", fail: "Needs fixes"}[state];
    byId("checks").replaceChildren(...checks.map(([name, value, status]) => {
      const li = document.createElement("li");
      li.dataset.state = status;
      const detail = document.createElement("span");
      detail.textContent = value;
      li.append(icon({pass: "check", warn: "warning", fail: "fail"}[status]), name, detail);
      return li;
    }));
    copy.disabled = !command;
    message.parentElement.classList.toggle("error", !!error);
    message.textContent = error || "Run in Bash or Zsh with FFmpeg 8.1+. Existing files won’t be overwritten.";
    message.dataset.hint = message.textContent;
    code.classList.toggle("error", !!error);
    showCode(command || "Fix the settings to generate a command.");
  }
  function load(config) {
    for (const [key, value] of Object.entries(config)) {
      const field = fields.namedItem(key);
      if (field.type === "checkbox") field.checked = value;
      else field.value = value;
    }
    render();
  }
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", event => {
    if (event.target.name === "platform") {
      fields.output.value = fields.output.value.replace(/^(tiktok|shorts|reels)(?=-(clean|draft)\.mp4$)/, fields.platform.value);
    }
    render();
  });
  byId("reset").onclick = () => load(defaults);
  for (const key of Object.keys(samples)) byId(key).onclick = () => load(samples[key]);
  byId("help").onclick = () => byId("guide").showModal();
  copy.onclick = async () => {
    const result = current;
    if (!result.command) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(result.command);
      ok = true;
    } catch {
      if (current !== result) return;
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      try { ok = document.execCommand("copy"); } catch { /* manual selection remains */ }
      if (ok) selection.removeAllRanges();
    }
    if (current !== result) return;
    copyText.textContent = ok ? "Copied!" : "Selected";
    message.textContent = ok ? message.dataset.hint : "Clipboard blocked. Press Ctrl+C or ⌘C to copy the selection.";
    clearTimeout(timer);
    timer = setTimeout(() => { copyText.textContent = "Copy command"; }, 1800);
  };
  render();
}

if (typeof document !== "undefined") init();
if (typeof module !== "undefined") module.exports = {analyze, defaults, samples};
