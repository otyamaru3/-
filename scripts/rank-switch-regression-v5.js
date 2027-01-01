const fs = require("fs");
const vm = require("vm");
const path = require("path");

const file = process.argv[2] || path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(file, "utf8");
const scripts = [];
html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, code) => scripts.push(code));
if (!scripts.length) throw new Error("No inline scripts found");

const els = new Map();
function makeEl(id = "") {
  return {
    id, innerHTML: "", textContent: "", hidden: false, value: "", style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    _events: {}, _attrs: {},
    addEventListener(type, fn) { (this._events[type] ||= []).push(fn); }, removeEventListener() {},
    click() { (this._events.click || []).forEach(fn => fn({currentTarget:this, target:this})); },
    setAttribute(name, value) { this._attrs[name] = String(value); }, getAttribute(name) { return this._attrs[name] ?? null; },
    appendChild() {}, removeChild() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, scrollIntoView() {}
  };
}
const rankButtons = ["pro", "masters", "legendary", "mythic", "diamond"].map(rt => { const e=makeEl(); e.dataset.rt=rt; return e; });
const modeButtons = ["all", "brawl_ball", "gem_grab", "heist", "bounty", "knockout", "hot_zone"].map(mode => { const e=makeEl(); e.dataset.mode=mode; return e; });
const document = {
  getElementById(id) {
    if (!els.has(id)) {
      const el=makeEl(id);
      if (id === "rankTierBar") el.querySelectorAll = selector => selector === "[data-rt]" ? rankButtons : [];
      if (id === "mapBar") el.querySelectorAll = selector => {
        if (selector !== ".map-btn") return [];
        el.mapButtons = [...el.innerHTML.matchAll(/data-mapkey="([^"]+)"/g)].map(m => { const b=makeEl(); b.dataset.mapkey=m[1]; return b; });
        return el.mapButtons;
      };
      els.set(id, el);
    }
    return els.get(id);
  },
  querySelector() { return null; }, querySelectorAll(selector) { return selector === "[data-rt]" ? rankButtons : selector === ".mode-btn" ? modeButtons : []; },
  createElement(tag) { return makeEl(tag); }, addEventListener() {},
  body: makeEl("body"), documentElement: makeEl("html")
};
let testNow = Date.parse("2027-01-02T06:53:00+09:00");
class TestDate extends Date { static now() { return testNow; } }
const sandbox = {
  console, Math, Date: TestDate, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map,
  isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  fetch: () => Promise.reject(new Error("network disabled in regression")),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  window: null, document, navigator: { userAgent: "rank-switch-regression-v5" },
  location: { href: "https://otyamaru3.github.io/-/", hash: "", search: "" },
  history: { replaceState() {} }, URL
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (let i = 0; i < scripts.length; i++) vm.runInContext(scripts[i], sandbox, { filename: `inline_${i}.js` });
const run = expr => vm.runInContext(expr, sandbox);
const assert = (ok, msg) => { if (!ok) throw new Error("[FAIL] " + msg); };
const bands = ["pro", "masters", "legendary", "mythic", "diamond"];
const modes = ["brawl_ball", "gem_grab", "heist", "bounty", "knockout", "hot_zone"];
const idOf = r => r.e?.k ?? r.k ?? r.key ?? r.brawler;
function rows(kind, key) {
  return run(kind === "map" ? `mapRankedList(${JSON.stringify(key)})` : "rankedList(currentBand,currentMode)");
}
function scoreRow(r, kind = "mode") {
  if (kind === "map") return r.ms?.score != null && Number.isFinite(Number(r.ms.score)) ? Number(r.ms.score) : null;
  if (r.s?.exact != null && Number.isFinite(Number(r.s.exact))) return Number(r.s.exact);
  if (r.s?.total != null && Number.isFinite(Number(r.s.total))) return Number(r.s.total);
  return null;
}
assert(scoreRow({ms:{score:null}}, "map") === null && scoreRow({s:{exact:null,total:null}}) === null, "null scores must not be treated as zero");
function dictFor(rs, kind) {
  return Object.fromEntries(rs.map(r => [idOf(r), scoreRow(r, kind)]).filter(([id, score]) => id && Number.isFinite(score)));
}
function orderFor(rs) { return rs.map(idOf).filter(Boolean); }
function tierDict(rs) {
  const assigned = run("assignTiers(currentTierInput)");
  return Object.fromEntries(Object.entries(assigned).flatMap(([tier, list]) => list.map(r => [idOf(r), tier])));
}
function snapshot(kind, key) {
  const rs = rows(kind, key);
  sandbox.currentTierInput = rs;
  return { rows: rs, order: orderFor(rs), scores: dictFor(rs, kind), tiers: tierDict(rs), top8: orderFor(rs).slice(0, 8) };
}
function diffCount(a, b, keys) { return keys.filter(k => a[k] !== b[k]).length; }
function compare(base, next) {
  const all = [...new Set([...Object.keys(base.scores), ...Object.keys(next.scores)])];
  const rankA = Object.fromEntries(base.order.map((k, i) => [k, i + 1]));
  const rankB = Object.fromEntries(next.order.map((k, i) => [k, i + 1]));
  const topA = new Set(base.top8), topB = new Set(next.top8);
  return {
    scoreChangedCharacters: diffCount(base.scores, next.scores, all),
    rankChangedCharacters: diffCount(rankA, rankB, all),
    tierChangedCharacters: diffCount(base.tiers, next.tiers, all),
    top8Replacements: [...topA].filter(k => !topB.has(k)).length,
    baseTop8: base.top8,
    selectedTop8: next.top8
  };
}
function adjustment(mode, characterId, band) {
  const value = run(`rankBandAdjustment(${JSON.stringify(mode)},${JSON.stringify(characterId)},${JSON.stringify(band)})`);
  assert(value && typeof value === "object", `rankBandAdjustment must return object for ${mode}/${characterId}/${band}`);
  assert(Object.prototype.hasOwnProperty.call(value, "delta") && Object.prototype.hasOwnProperty.call(value, "status"), `delta/status missing for ${mode}/${characterId}/${band}`);
  assert(Number.isFinite(Number(value.delta)), `non-finite delta for ${mode}/${characterId}/${band}`);
  return value;
}
function mapStats(key) { return run(`mapStatsOf(${JSON.stringify(key)})`); }
const summary = { modes: {}, maps: {}, checks: [] };
const mapByMode = {};
for (const [key, entry] of Object.entries(run("MAP_DATA.maps"))) if (!mapByMode[entry.mode]) mapByMode[entry.mode] = key;

assert(typeof run("rankBandAdjustment") === "function", "rankBandAdjustment API unavailable");
assert(typeof run("mapStatsOf") === "function", "mapStatsOf API unavailable");
for (const mode of modes) {
  run(`currentMode=${JSON.stringify(mode)}; currentMap="all"; currentBand="all"; currentRankTier="pro"; renderAll();`);
  const baseline = snapshot("mode");
  assert(baseline.order.length > 0, `no characters in mode ${mode}`);
  const modeResults = {};
  for (const band of bands) {
    run(`currentRankTier=${JSON.stringify(band)}; renderAll();`);
    const selected = snapshot("mode");
    const diff = compare(baseline, selected);
    let adjusted = 0, maxAbsDelta = 0;
    for (const id of baseline.order) {
      const adj = adjustment(mode, id, band);
      const d = Number(adj.delta);
      assert(Math.abs(d) <= 4 + 1e-9, `single-source mode delta exceeds ±4 ${mode}/${id}/${band}: ${d}`);
      if (Math.abs(d) > 1e-10) adjusted++;
      maxAbsDelta = Math.max(maxAbsDelta, Math.abs(d));
      if (band === "diamond" || band === "pro" || band === "masters") assert(d === 0, `${band} adjustment must be zero ${mode}/${id}`);
      if (band === "pro" || band === "masters") assert(JSON.stringify(adj) === JSON.stringify(adjustment(mode, id, band === "pro" ? "masters" : "pro")), `pro/masters must share baseline ${mode}/${id}`);
    }
    if (band === "legendary" || band === "mythic") {
      assert(adjusted > 0, `${mode}/${band}: no measured character has a correction`);
      assert(diff.scoreChangedCharacters > 0, `${mode}/${band}: corrected scores did not reach rankedList`);
    } else {
      assert(diff.scoreChangedCharacters === 0, `${mode}/${band}: baseline scores should not change`);
    }
    modeResults[band] = { adjusted, maxAbsDelta: Number(maxAbsDelta.toFixed(3)), ...diff };
  }
  summary.modes[mode] = modeResults;

  const mapKey = mapByMode[mode];
  assert(mapKey, `no map found for ${mode}`);
  run(`currentMode=${JSON.stringify(mode)}; currentMap=${JSON.stringify(mapKey)}; currentBand="all"; currentRankTier="pro"; renderAll();`);
  const mapBase = snapshot("map", mapKey);
  const baseStats = mapStats(mapKey);
  const mapOutcomes = {};
  for (const band of bands) {
    run(`currentRankTier=${JSON.stringify(band)}; renderAll();`);
    const selected = snapshot("map", mapKey);
    const diff = compare(mapBase, selected);
    const measured = mapStats(mapKey);
    let changed = 0;
    for (const [id, base] of Object.entries(baseStats)) {
      if (id === "_meta" || !base || !Number.isFinite(Number(base.score))) continue;
      const delta = Number(adjustment(mode, id, band).delta);
      const expected = Math.round(Math.max(5, Math.min(99, Number(base.score) + delta * 0.5)) * 10) / 10;
      const actual = Number(measured?.[id]?.score);
      assert(Number.isFinite(actual), `map score missing/non-finite ${mapKey}/${id}/${band}`);
      assert(Math.abs(actual - expected) < 1e-9, `map score formula mismatch ${mapKey}/${id}/${band}: actual=${actual}, expected=${expected}`);
      if (Math.abs(actual - Number(base.score)) > 1e-10) changed++;
    }
    if (band === "legendary" || band === "mythic") assert(changed > 0 && diff.scoreChangedCharacters > 0, `${mapKey}/${band}: half-delta did not reach mapStats/list`);
    else assert(diff.scoreChangedCharacters === 0, `${mapKey}/${band}: map baseline should be unchanged`);
    mapOutcomes[band] = { scoreChangedCharacters: diff.scoreChangedCharacters, rankChangedCharacters: diff.rankChangedCharacters, tierChangedCharacters: diff.tierChangedCharacters, top8Replacements: diff.top8Replacements, exactFormulaRows: changed, baseTop8: diff.baseTop8, selectedTop8: diff.selectedTop8 };
  }
  summary.maps[mapKey] = mapOutcomes;
}

const rankedMaps = Object.entries(run("MAP_DATA.maps")).filter(([key, entry]) => entry.scope === "ranked");
assert(rankedMaps.length === 24, `expected 24 fixed Ranked maps; got ${rankedMaps.length}`);
let fixedMapRowsChecked = 0;
for (const [key, entry] of rankedMaps) {
  run(`currentMode=${JSON.stringify(entry.mode)}; currentMap=${JSON.stringify(key)}; currentRankTier="pro";`);
  const base = mapStats(key);
  assert(base, `missing fixed map base ${key}`);
  for (const band of ["legendary", "mythic", "diamond"]) {
    run(`currentRankTier=${JSON.stringify(band)};`);
    const adjusted = mapStats(key);
    for (const [id, row] of Object.entries(base)) {
      if (id === "_meta" || !row || !Number.isFinite(row.score)) continue;
      const delta = adjustment(entry.mode, id, band).delta;
      const expected = Math.round(Math.max(5, Math.min(99, row.score + delta * 0.5)) * 10) / 10;
      assert(Math.abs(adjusted[id].score - expected) < 1e-9, `fixed map formula/cache mismatch ${key}/${band}/${id}`);
      fixedMapRowsChecked++;
    }
  }
}
assert(fixedMapRowsChecked === 24 * 111 * 3, `unexpected fixed-map checked rows: ${fixedMapRowsChecked}`);
summary.fixedMapRowsChecked = fixedMapRowsChecked;

// Same-mode estimates use half the delta; proxy and pooled estimates use one-quarter; Solo is excluded.
const modeledMaps = Object.keys(run("MAP_MODEL_ESTIMATE_CONFIG"));
let modeledChecked = 0;
for (const mapKey of modeledMaps) {
  const mode = run(`MAP_DATA.maps[${JSON.stringify(mapKey)}].mode`);
  run(`currentMode=${JSON.stringify(mode)}; currentMap=${JSON.stringify(mapKey)}; currentRankTier="pro";`);
  const base = snapshot("map", mapKey);
  const applicable = run(`mapUsesRankBand(${JSON.stringify(mapKey)})`);
  for (const band of ["legendary", "mythic", "diamond"]) {
    run(`currentRankTier=${JSON.stringify(band)};`);
    const next = snapshot("map", mapKey), actual = mapStats(mapKey);
    let changed = 0;
    for (const [id, score] of Object.entries(base.scores)) {
      const basis = run(`rankMapBandBasis(${JSON.stringify(mapKey)})`);
      const adj = applicable ? run(`rankMapBandAdjustment(${JSON.stringify(mapKey)},${JSON.stringify(id)},${JSON.stringify(band)})`) : {delta:0};
      const expected = Math.round(Math.max(5, Math.min(99, score + adj.delta * (basis?.scale ?? 0))) * 10) / 10;
      assert(actual[id].score === expected, `model map formula ${mapKey}/${band}/${id}: ${actual[id].score} vs ${expected}`);
      if (actual[id].score !== score) changed++;
      modeledChecked++;
    }
    if (applicable && band !== "diamond") assert(changed > 0 && compare(base,next).rankChangedCharacters > 0, `model map ${mapKey}/${band} must change`);
    if (!applicable || band === "diamond") assert(changed === 0, `solo/low rank must not enter ${mapKey}/${band}`);
    if (applicable && mode !== "brawl_ball") assert(run(`rankMapBandBasis(${JSON.stringify(mapKey)}).scale`) === 0.25, `proxy shrink incorrect ${mapKey}`);
  }
}
summary.modeledMapRowsChecked = modeledChecked;

// Real registered handlers in owner order: rank → mode → fixed map → change rank, preserving context.
run('currentRankTier="pro"; currentMode="all"; currentMap="all"; renderAll()');
rankButtons.find(b=>b.dataset.rt === "legendary").click();
modeButtons.find(b=>b.dataset.mode === "brawl_ball").click();
assert(run('currentRankTier === "legendary" && currentMode === "brawl_ball" && currentMap === "all"'), "rank→mode state lost");
assert(rankButtons.find(b=>b.dataset.rt === "legendary").getAttribute("aria-pressed") === "true", "selected rank is not exposed");
let mapButton = els.get("mapBar").mapButtons.find(b=>b.dataset.mapkey === "brawl_ball:center_stage");
assert(mapButton, "fixed map button not rendered"); mapButton.click();
assert(run('currentRankTier === "legendary" && currentMode === "brawl_ball" && currentMap === "brawl_ball:center_stage"'), "rank→mode→map state lost");
const uiLegend = snapshot("map", "brawl_ball:center_stage");
rankButtons.find(b=>b.dataset.rt === "mythic").click();
assert(run('currentRankTier === "mythic" && currentMode === "brawl_ball" && currentMap === "brawl_ball:center_stage"'), "rank switch lost selected map");
assert(compare(uiLegend, snapshot("map", "brawl_ball:center_stage")).scoreChangedCharacters > 0, "rank click failed to change map scores");
assert(els.get("tierTitle").textContent.includes("エリート") && els.get("rankTierNote").innerHTML.includes("表示点の変化"), "visible selected rank and comparison missing");
// Dynamic upcoming map is exercised through the exact same registered map handler.
run('MAP_DATA.active.upcoming.push({mode:"brawl_ball",key:"brawl_ball:bustling_business"}); renderAll()');
mapButton = els.get("mapBar").mapButtons.find(b=>b.dataset.mapkey === "brawl_ball:bustling_business");
assert(mapButton, "modeled upcoming map button not rendered"); mapButton.click();
assert(run('currentRankTier === "mythic" && currentMap === "brawl_ball:bustling_business"'), "model map click lost rank or map");
assert(els.get("rankTierNote").innerHTML.includes("半分") && !els.get("rankTierNote").innerHTML.includes("このマップのモデル推定には帯別補正を適用しません"), "model map disclosure inconsistent");

// Missing character rows use same-mode peers, explicitly estimated and bounded; unknown ids remain neutral.
for (const id of ["rey", "ruby"]) for (const mode of modes) for (const band of ["legendary", "mythic"]) {
  const a=adjustment(mode,id,band);
  assert(a.status === "peer-model" && a.confidence === "△" && a.peers >= 3 && Math.abs(a.delta) <= 1 && a.delta !== 0, `missing ${id} lacks bounded peer estimate: ${mode}/${band} ${JSON.stringify(a)}`);
}
for (const mode of modes) for (const band of ["legendary", "mythic"]) {
  const a=adjustment(mode,"shelly",band), direct=run(`rankBandObservedAdjustment(${JSON.stringify(mode)},"shelly",${JSON.stringify(band)})`);
  assert(JSON.stringify(a) === JSON.stringify(direct), `observed direct delta changed: ${mode}/${band}`);
  assert(adjustment(mode,"not_a_brawler",band).delta === 0, `unknown key received invented estimate`);
}
for (const mode of modes) for (const id of ["shelly", "rey", "ruby"]) {
  assert(Number(adjustment(mode, id, "diamond").delta) === 0, `diamond must not enter main scoring ${mode}/${id}`);
}
for (const t of ["2027-01-02T06:52:59+09:00", "2027-01-09T06:53:00.001+09:00", "2026-12-01T00:00:00+09:00"]) {
  testNow = Date.parse(t);
  for (const mode of modes) for (const id of ["shelly", "rey", "ruby"]) for (const band of ["legendary", "mythic"]) {
    assert(Number(adjustment(mode, id, band).delta) === 0, `out-of-window or missing delta must be zero: ${t}/${mode}/${id}/${band}`);
  }
}
testNow = Date.parse("2027-01-09T06:53:00+09:00");
assert(adjustment("brawl_ball", "shelly", "legendary").status === "mode-derived", "model must remain valid at the exact stated deadline");
run('currentMode="brawl_ball"; currentMap="brawl_ball:center_stage"; currentRankTier="legendary";');
const atDeadline = mapStats("brawl_ball:center_stage");
assert(atDeadline.shelly.rankBand.status === "mode-derived", "deadline map must use the active model");
testNow += 1;
assert(adjustment("brawl_ball", "shelly", "legendary").delta === 0, "model must expire immediately after the stated deadline");
const afterDeadline = mapStats("brawl_ball:center_stage");
assert(afterDeadline.shelly.rankBand.status === "expired", "map cache must expire within the same minute");
run('currentRankTier="pro";');
const expiredBase = mapStats("brawl_ball:center_stage");
assert(afterDeadline.shelly.score === expiredBase.shelly.score, "expired map score must equal baseline");

// A patch date without time is conservatively treated as post-capture, including the capture day.
run('PATCH_HISTORY.major.push({date:"2027-01-02",label:"test same-day patch",mul:0})');
testNow = Date.parse("2027-01-02T10:45:00+09:00");
assert(adjustment("brawl_ball", "shelly", "legendary").status === "post-patch-expired", "same-day patch must expire snapshot conservatively");
run('PATCH_HISTORY.major.pop()');
run('PATCH_HISTORY.major.push({date:"2027-01-03",label:"test later patch",mul:0})');
testNow = Date.parse("2027-01-03T10:45:00+09:00");
assert(adjustment("brawl_ball", "shelly", "legendary").status === "post-patch-expired", "later patch must expire snapshot");
run('PATCH_HISTORY.major.pop()');
testNow = Date.parse("2027-01-02T06:53:00+09:00");
for (const mode of modes) for (const id of ["shelly", "rey", "ruby"]) for (const band of bands) assert(Number.isFinite(Number(adjustment(mode, id, band).delta)), `NaN/Infinity prohibited ${mode}/${id}/${band}`);

// Disclosure text is rendered and the precise expiration boundary matches the implementation.
for (const mode of modes) {
  run(`currentMode=${JSON.stringify(mode)}; currentMap="all"; currentRankTier="legendary"; renderAll();`);
  const note = els.get("rankTierNote").innerHTML;
  assert(note.includes("2027-01-09 06:53 JST") && note.includes("推定補正"), `rank correction deadline/disclosure missing ${mode}`);
  assert(typeof els.get("metaTierRows").innerHTML === "string", `Tier DOM unavailable ${mode}`);
}
summary.checks = [
  "ID-keyed score comparisons (rank permutations are not counted as score changes)",
  "actual assignTiers output compared per character",
  "all six modes: mode deltas, tier/rank/TOP8 movement and source cap",
  "all 24 fixed maps: exact half-delta + clamp + one-decimal rounding; six detailed map summaries",
  "low-rank exclusion, missing rows, exact expiry boundary, and same-day/later patch invalidation",
  "visible exact deadline and render disclosure",
  "registered click handlers: rank→mode→fixed and modeled maps→rank, selected state and score change",
  "all six modeled maps: same-mode, shrunken proxy and pooled rank estimates; solo/low-rank exclusion"
];
console.log("[PASS] rankBandAdjustment regression: all measured corrections reached mode/map scoring and exact formula checks passed.");
console.log(JSON.stringify(summary, null, 2));
