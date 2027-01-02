const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const candidatePath = process.argv[2] || path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(candidatePath, "utf8");

// 1. MY_PROFILE SHA-256 exact check
const mpLine = html.split("\n").find(l => l.startsWith("const MY_PROFILE"));
const mpHash = crypto.createHash("sha256").update(mpLine, "utf8").digest("hex");
const EXPECTED_MP = "9931b67b1da90afdadd344785a3d5ce5a92d864a8cb10c52acdf65cc6cd19c07";
if (mpHash !== EXPECTED_MP) throw new Error(`MY_PROFILE hash mismatch! ${mpHash}`);
console.log("[PASS] MY_PROFILE SHA-256 exact match:", mpHash);

// 2. Extract inline scripts
const scripts = [];
html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, code) => { scripts.push(code); });
if (!scripts.length) throw new Error("No inline scripts found");

// Minimal DOM stub
const els = new Map();
function makeEl(id = "") {
  return {
    id, innerHTML: "", textContent: "", hidden: false, value: "", style: {}, dataset: {},
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    addEventListener(){}, removeEventListener(){}, setAttribute(){}, getAttribute(){ return null; },
    appendChild(){}, removeChild(){}, querySelector(){ return null; }, querySelectorAll(){ return []; },
    closest(){ return null; }, scrollIntoView(){}
  };
}
const document = {
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  addEventListener(){},
  body: makeEl("body"),
  documentElement: makeEl("html"),
};
const sandbox = {
  console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map,
  isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  fetch: () => Promise.reject(new Error("no network in node test")),
  localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  sessionStorage: { getItem: () => null, setItem(){}, removeItem(){} },
  window: null, document, navigator: { userAgent: "node-verify" },
  location: { href: "https://otyamaru3.github.io/-/", hash: "", search: "" },
  history: { replaceState(){} },
  URL,
};
sandbox.window = sandbox;

vm.createContext(sandbox);
for (let i = 0; i < scripts.length; i++) {
  vm.runInContext(scripts[i], sandbox, { filename: `inline_${i}.js` });
}
console.log("[PASS] All inline scripts parsed & initialized with 0 exceptions.");

function assert(cond, msg) { if (!cond) throw new Error("[FAIL] " + msg); }
const updateAudit = vm.runInContext(`({date:DATA.updated_at,bz:BZ_RANKS_7D.d,badge:document.getElementById("updatedBadge").textContent,log:DATA.update_log_html})`, sandbox);
assert(updateAudit.date === "2027-01-02" && updateAudit.date === updateAudit.bz, `Site/BrawlZone update date mismatch: ${JSON.stringify(updateAudit)}`);
assert(updateAudit.badge === "1/2 更新" && updateAudit.log.includes("2027-01-02 朝 定期更新"), "Visible update badge/log did not refresh");
assert(html.includes("BrawlZone Legendary・1/2 06:50 JST") && html.includes("2,944,008試合") && html.includes("87,023") && html.includes("74.4%"), "Independent BrawlZone table did not refresh to the 1/2 snapshot");
console.log("[PASS] Visible update badge, 1/2 BrawlZone reference snapshot, and update log are synchronized.");
function noBad(val, ctx) {
  if (typeof val === "number") assert(Number.isFinite(val), `Non-finite number in ${ctx}: ${val}`);
  if (typeof val === "string") assert(!/\bNaN\b/.test(val) && !/\bundefined\b/.test(val) && !/\bInfinity\b/.test(val), `Bad string in ${ctx}: ${val.slice(0,180)}`);
}

// 3. Roster coverage
const keys = vm.runInContext("ROSTER.map(e => e.k)", sandbox);
assert(keys.length === 111, `Expected 111 ROSTER, got ${keys.length}`);
assert(vm.runInContext("Object.keys(SOLO_ROSTER).length", sandbox) === 111, "SOLO_ROSTER != 111");
assert(vm.runInContext("Object.keys(ROLE_DATA).length", sandbox) === 111, "ROLE_DATA != 111");
assert(vm.runInContext("Object.keys(CHAR_TRAITS).length", sandbox) === 111, "CHAR_TRAITS != 111");
const EXPECTED_MAP_TERRAIN_COUNT = 46; // current 43 plus Crimson Divide, Slippery Showdown and Puck City
assert(vm.runInContext("Object.keys(MAP_TERRAIN).length", sandbox) === EXPECTED_MAP_TERRAIN_COUNT, `MAP_TERRAIN != ${EXPECTED_MAP_TERRAIN_COUNT}`);
const EXPECTED_TERRAIN_STATS_COUNT = 48; // 46 classified maps plus 2 dedicated Solo map keys
assert(vm.runInContext("Object.keys(MAP_TERRAIN_STATS).length", sandbox) === EXPECTED_TERRAIN_STATS_COUNT, `MAP_TERRAIN_STATS != ${EXPECTED_TERRAIN_STATS_COUNT}`);
const terrainStatsOnly = vm.runInContext("Object.keys(MAP_TERRAIN_STATS).filter(k => !Object.prototype.hasOwnProperty.call(MAP_TERRAIN, k)).sort()", sandbox);
assert(JSON.stringify(terrainStatsOnly) === JSON.stringify(["solo:15001012", "solo:15001216"]), `Unexpected terrain stats-only keys: ${JSON.stringify(terrainStatsOnly)}`);
assert(vm.runInContext("SOLO_META.bm_total", sandbox) === 2645409, "SOLO_META.bm_total mismatch");
assert(vm.runInContext("SOLO_META.bm_mean", sandbox) === 66.05, "SOLO_META.bm_mean mismatch");
assert(vm.runInContext("PRO_YT_LATEST.videos.filter(v => v.scope === 'solo').length", sandbox) === 2, "Solo YT count should stay 2 (no duplicate nave1226)");
const ashAudit = vm.runInContext(`(() => { const v=PRO_YT_RAW_FULL.ash0101, tierSizes=v.tiers.map(t=>t.size), clear=v.tiers.map(t=>t.keys.length); return {total:v.total,tierSizes,clear,latest:PRO_YT_LATEST.videos.some(x=>x.id==="ash0101"),weight:YT_INDEP_W.ash0101}; })()`, sandbox);
assert(ashAudit.total === 109 && JSON.stringify(ashAudit.tierSizes) === JSON.stringify([8,27,23,20,23,10]) && JSON.stringify(ashAudit.clear) === JSON.stringify([8,26,23,20,22,10]) && ashAudit.latest && ashAudit.weight === 0.9, `Ash Jan 1 table normalization/source weight invalid: ${JSON.stringify(ashAudit)}`);
console.log(`[PASS] Data coverage (111 brawlers, ${EXPECTED_MAP_TERRAIN_COUNT} terrain classifications, ${EXPECTED_TERRAIN_STATS_COUNT} terrain stats including 2 Solo-only keys, BM 2,645,409, solo YT 2 unique).`);

// 4. Overall + 6 modes
const modes = vm.runInContext("PRIO_MODES", sandbox);
const ovList = vm.runInContext('rankedList("all", "all")', sandbox);
assert(ovList.length === 111, "rankedList overall length != 111");
ovList.forEach(r => { if (r.s.total != null) noBad(r.s.total, `overall:${r.e.k}`); });
modes.forEach(m => {
  const ml = vm.runInContext(`rankedList("legend", ${JSON.stringify(m)})`, sandbox);
  assert(ml.length === 111, `mode ${m} length != 111`);
  ml.forEach(r => { if (r.s.total != null) noBad(r.s.total, `mode:${m}:${r.e.k}`); });
});
const modeFallbacks = vm.runInContext(`PRIO_MODES.flatMap(m=>ROSTER.map(e=>({mode:m,k:e.k,s:computeScore(e,"legend",m)})).filter(x=>x.s.modelFallback))`, sandbox);
assert(modeFallbacks.length > 0 && modeFallbacks.every(x=>!x.s.holdRanked && Number.isFinite(x.s.exact) && x.s.provisional && x.s.provReason.includes("未校正モデル推定△")), "Missing mode scores must have labeled model estimates");
modeFallbacks.forEach(x=>{const c=vm.runInContext(`confOf(${JSON.stringify(x.k)},${JSON.stringify("mode:"+x.mode)})`,sandbox);assert(c.modelOnly && c.lvl==="△", `Missing mode model confidence absent ${x.mode}:${x.k}`);});
console.log(`[PASS] Overall + all 6 modes computed cleanly (0 NaN/Infinity); ${modeFallbacks.length} mode gaps filled with labeled △ overall-base models.`);

// 5. Solo model + eff sum + surge corroboration
const sm = vm.runInContext("soloModel()", sandbox);
assert(sm.rows.length === 111, "soloModel rows != 111");
let maxEffErr = 0, corroborated = 0;
sm.rows.forEach(r => {
  ["all", "top4", "win"].forEach(m => {
    const sc = r.scores[m];
    noBad(sc.total, `solo:${m}:${r.k}`);
    noBad(sc.exact, `solo_exact:${m}:${r.k}`);
    const effSum = Object.values(r.parts[m].eff).reduce((a, b) => a + b, 0);
    const err = Math.abs(effSum - 1.0);
    if (err > maxEffErr) maxEffErr = err;
  });
  if (r.soloAudit.surge.all.detected && r.soloAudit.surge.all.independentSupporters >= 2) corroborated++;
});
assert(maxEffErr < 0.001, `solo eff weights sum error too high: ${maxEffErr}`);
console.log(`[PASS] Legacy Solo helper weights checked (effSum max err=${maxEffErr.toExponential(2)}, corroborated surges=${corroborated}); diagnostic only, not used as a published ranking.`);
const soloEstimate = vm.runInContext("soloEstimateModel()", sandbox);
assert(soloEstimate.rows.length === 111 && soloEstimate.modelOnly === true, "Solo estimate model does not cover all 111 or is not marked model-only");
assert(JSON.stringify(soloEstimate.sources) === JSON.stringify(["v4OverallBase（Legendary+を軸にプロ/上位根拠を統合）", "CHAR_TRAITS（構造特性）"]), "Solo model source set changed or includes unverified statistics");
["all", "top4", "win"].forEach(mode => {
  const rows = soloEstimate.rows.map(r => r.scores[mode]);
  const ranks = rows.map(r => r.rank).sort((a, b) => a - b);
  assert(rows.length === 111 && ranks.every((rank, i) => rank === i + 1), `Solo ${mode} ranks are not a complete 1..111 permutation`);
  rows.forEach(r => { assert(Number.isFinite(r.total) && Number.isFinite(r.exact) && r.tier, `Solo ${mode} estimate invalid`); noBad(r.total, `soloModelEstimate:${mode}`); });
});
assert(soloEstimate.rows.every(r => r.confidence.modelOnly && r.confidence.lvl === "△" && r.confidence.score === null), "Solo model confidence is mixed with measured/calibrated confidence");
const soloEstimateSource = vm.runInContext("soloEstimateModel.toString()", sandbox);
assert(!/SOLO_ROSTER|SOLO_META|BZ_HIGH_7D|BZ_RANKS_7D|soloModel\(/.test(soloEstimateSource), "Solo model directly references low-rank/unknown-band or legacy mixed solo statistics");
const soloTierRows = vm.runInContext('buildSoloTiers("all")', sandbox);
assert(Object.values(soloTierRows).reduce((n, a) => n + a.length, 0) === 111, "Solo model Tier output does not cover all 111");
assert(vm.runInContext('confOf("edgar", "solo").modelOnly', sandbox) === true, "Solo confidence path is not unified with the estimate model");
console.log("[PASS] Solo model-only estimates: 111/111, all/Top4/first-place complete ranks, source inputs restricted to high-rank overall v4 + CHAR_TRAITS; all △, uncalibrated, no low-rank/mixed Solo inputs.");

// Latest 61-entry schema: 46 scored/model maps, 14 display-only rotation maps, and unscored Fires Across.
const mapKeys = vm.runInContext("Object.keys(MAP_DATA.maps)", sandbox);
const EXPECTED_MAP_DATA_COUNT = 61;
const DISPLAY_ONLY_MAPS = ["wipeout:palette_hangout", "brawl_hockey:arabesque", "brawl_arena:silver_highlands", "wipeout_5v5:big_battle_basin", "duels:warriors_way", "solo:15000950", "brawl_ball:in_demand", "gem_grab:hard_rock_mine_live", "knockout:out_in_the_open_live", "brawl_hockey:nullscapes", "basket_brawl:triple_double", "knockout_5v5:the_emptiness_machine", "duo_showdown:feast_or_famine", "trio_showdown:feast_or_famine"];
const UNSCORED_MAPS = [...DISPLAY_ONLY_MAPS, "heist:fires_across"];
const MODEL_ESTIMATE_MAPS = ["basket_brawl:ball_hog", "brawl_ball:bustling_business", "brawl_arena:crimson_divide", "brawl_hockey:slippery_showdown", "super_hockey:puck_city", "solo:15001087"];
const mapScopeCounts = vm.runInContext('Object.keys(MAP_DATA.maps).reduce((a,k)=>{const q=MAP_DATA.maps[k].scope||"missing";a[q]=(a[q]||0)+1;return a;},{})', sandbox);
assert(mapKeys.length === EXPECTED_MAP_DATA_COUNT, `MAP_DATA.maps != ${EXPECTED_MAP_DATA_COUNT}, got ${mapKeys.length}`);
assert(mapScopeCounts.ranked === 24 && mapScopeCounts.rotation === 19 && mapScopeCounts["rotation-only"] === 18, `MAP_DATA scope counts mismatch: ${JSON.stringify(mapScopeCounts)}`);
UNSCORED_MAPS.forEach(k => {
  const info = vm.runInContext(`(() => { const k=${JSON.stringify(k)}, m=MAP_DATA.maps[k]; return {m, terrain:MAP_TERRAIN[k] || null, stats:MAP_TERRAIN_STATS[k] || null, rows:mapRankedList(k).length}; })()`, sandbox);
  const expectedScope = k === "heist:fires_across" ? "rotation" : "rotation-only";
  assert(info.m && info.m.scope === expectedScope && info.m.img === `assets/maps/${info.m.id}.webp` && info.terrain === null && info.stats === null && info.rows === 0, `Unscored rotation map status changed: ${k}: ${JSON.stringify(info)}`);
  assert(fs.existsSync(path.resolve(__dirname, "..", info.m.img)), `Display-only map image missing: ${info.m.img}`);
});
assert(JSON.stringify(vm.runInContext("Object.keys(MAP_MODEL_ESTIMATE_CONFIG).sort()", sandbox)) === JSON.stringify(MODEL_ESTIMATE_MAPS.slice().sort()), "Explicit model-estimate map config keys mismatch");
mapKeys.filter(mk => !UNSCORED_MAPS.includes(mk)).forEach(mk => {
  const ml = vm.runInContext(`mapRankedList(${JSON.stringify(mk)})`, sandbox);
  assert(ml.length === 111, `map ${mk} length != 111`);
  ml.forEach(r => {
    noBad(r.ms.score, `map:${mk}:${r.e.k}`);
    assert(r.ms.tAdj >= -4 * 1.5 && r.ms.tAdj <= 4 * 1.5, `tAdj out of range on ${mk}:${r.e.k}`);
  });
  const th = vm.runInContext(`terrainTagsHtml(${JSON.stringify(mk)}, true)`, sandbox);
  assert(th.includes("公式v70.892.1"), `terrainTagsHtml missing version on ${mk}`);
  noBad(th, `terrainTagsHtml:${mk}`);
});
const modelMapAudit = vm.runInContext(`(() => { const out={}; Object.keys(MAP_MODEL_ESTIMATE_CONFIG).forEach(k=>{const st=mapStatsOfBase(k); const rows=mapRankedList(k); out[k]={rows:rows.length,finite:rows.every(r=>r.ms&&Number.isFinite(r.ms.score)),estimated:rows.every(r=>r.ms&&r.ms.estimateOnly===true&&r.ms.modelEstimate===true&&r.ms.estimateConfidence==="△"&&r.ms.raw.measured===false),n:st&&st._meta&&st._meta.directMapBattles,calibrated:st&&st._meta&&st._meta.calibrated,ranked:st&&st._meta&&st._meta.modelEstimateCount,cap:MAP_MODEL_ESTIMATE_CONFIG[k].terrainCap,maxTerrain:Math.max(...rows.map(r=>Math.abs(r.ms.tAdj||0)))};}); return out; })()`, sandbox);
MODEL_ESTIMATE_MAPS.forEach(k => { const a=modelMapAudit[k]; assert(a && a.rows===111 && a.finite && a.estimated && a.n===0 && a.calibrated===false && a.ranked===111, `Model estimate audit invalid for ${k}: ${JSON.stringify(a)}`); assert(a.maxTerrain <= a.cap + 0.05, `Terrain shrink cap exceeded for ${k}: ${JSON.stringify(a)}`); });
assert(vm.runInContext('mapStatsOfBase("basket_brawl:ball_hog").shelly.raw.baseInput', sandbox) === "brawl_ball", "Ball Hog proxy base mismatch");
assert(vm.runInContext('mapStatsOfBase("brawl_arena:crimson_divide").shelly.raw.baseInput', sandbox) === "overall-v4", "Crimson Divide should use neutral overall v4 base");
assert(vm.runInContext('mapStatsOfBase("solo:15001087").shelly.raw.baseInput', sandbox) === "solo-model-all", "Truth should use dedicated Solo estimate model");
const modelDisclosure = vm.runInContext('(() => { currentMap="solo:15001087"; currentMode="solo"; const r=mapRankedList(currentMap)[0]; return mapFormulaHtml()+mapBreakdownHtml(r)+mapBadgesHtml(r.ms); })()', sandbox);
assert(modelDisclosure.includes("モデル推定△") && modelDisclosure.includes("独立精度検証") && modelDisclosure.includes("勝率・ピック率・試合数は未取得"), "Model map disclosure is incomplete");
const soloModelTop = vm.runInContext('mapModelTopHtml("solo:15001087",3)', sandbox);
assert(soloModelTop.includes("マップ別モデル推定") && soloModelTop.includes("確度△") && soloModelTop.includes("勝率・ピック率ではありません"), "Solo map model TOP3 lacks estimate disclosure");
vm.runInContext('currentMap="basket_brawl:ball_hog"; currentMode="basket_brawl"; currentRankTier="pro";', sandbox);
const estimatePro = vm.runInContext('mapRankedList("basket_brawl:ball_hog").map(r=>r.ms.score)', sandbox);
vm.runInContext('currentRankTier="legendary";', sandbox);
const estimateLegendary = vm.runInContext('mapRankedList("basket_brawl:ball_hog").map(r=>r.ms.score)', sandbox);
assert(JSON.stringify(estimatePro) !== JSON.stringify(estimateLegendary), "Proxy-model map must use explicitly shrunken rank estimates");
const proxyBasis = vm.runInContext('rankMapBandBasis("basket_brawl:ball_hog")', sandbox);
assert(proxyBasis.kind === "proxy-mode" && proxyBasis.mode === "brawl_ball" && proxyBasis.scale === 0.25, "Proxy rank estimate scope/scale mismatch");
const proxyDisclosure = vm.runInContext('mapFormulaHtml()', sandbox);
assert(proxyDisclosure.includes("代理モード") && proxyDisclosure.includes("実測ではなく"), "Proxy rank estimate must be visibly distinguished from measurements");
vm.runInContext('currentMap="all"; currentMode="all"; currentRankTier="pro";', sandbox);
console.log(`[PASS] 46 maps scored/modelled for all 111 brawlers; 14 rotation maps are display-only and Fires Across is unscored until direct evidence exists; six explicit △ model-only estimates have finite scores, no measured map n, bounded terrain adjustment and explicitly labeled proxy rank estimates.`);
console.log("[PASS] Six-map basis checks: Ball Hog/Bustling/Hockey use documented Brawl Ball proxy, Crimson Divide uses overall v4, Truth uses Solo-specific model; formula/card labels distinguish model output from measured facts.");
const fixedMapAudit = vm.runInContext(`(() => { const keys=Object.keys(MAP_DATA.maps).filter(k=>MAP_DATA.maps[k].scope==="ranked"); let rows=0, estimated=0, other=0, invalid=0; keys.forEach(k=>mapRankedList(k).forEach(r=>{if(!r.ms||!Number.isFinite(r.ms.score)){invalid++;return;}rows++;if(r.ms.estimateOnly)estimated++;else other++;})); return {maps:keys.length,rows,estimated,other,invalid}; })()`, sandbox);
assert(fixedMapAudit.maps === 24 && fixedMapAudit.rows === 24 * 111 && fixedMapAudit.invalid === 0 && fixedMapAudit.estimated > 0, `Ranked map score/estimate coverage invalid: ${JSON.stringify(fixedMapAudit)}`);
const anyEstimateMap = vm.runInContext('Object.keys(MAP_DATA.maps).filter(k=>MAP_DATA.maps[k].scope==="ranked").find(k=>mapRankedList(k).some(r=>r.ms&&r.ms.estimateOnly))', sandbox);
assert(anyEstimateMap, "No modeled Ranked map rows found for estimate label test");
const estimateBadge = vm.runInContext(`mapBadgesHtml(mapRankedList(${JSON.stringify(anyEstimateMap)}).find(r=>r.ms&&r.ms.estimateOnly).ms, "t")`, sandbox);
assert(estimateBadge.includes("推定"), "Modeled map score lacks an estimate badge");
console.log(`[PASS] Fixed Ranked maps: ${fixedMapAudit.rows} scored rows, ${fixedMapAudit.estimated} explicitly modeled, ${fixedMapAudit.other} other scored rows, ${fixedMapAudit.invalid} missing/invalid.`);

// 6b. Ranked map pick hypotheses and independently scoped reference values
const rankedGuideKeys = vm.runInContext('Object.keys(MAP_DATA.maps).filter(k=>MAP_DATA.maps[k].scope==="ranked")', sandbox);
assert(rankedGuideKeys.length === 24, `Ranked guide map count != 24, got ${rankedGuideKeys.length}`);
rankedGuideKeys.forEach(mk => {
  const h = vm.runInContext(`window.rankedGuideModelHypotheses(${JSON.stringify(mk)})`, sandbox);
  assert(h.first.length === 3 && h.late.length === 3, `Model hypothesis TOP3 missing on ${mk}`);
  const all = h.first.concat(h.late);
  assert(new Set(all.map(x => x.k)).size === 6, `First/late model lists overlap or duplicate on ${mk}`);
  all.forEach(x => {
    assert(x.confidence === "△" && x.source === "site-model-only", `Unlabeled/unsupported Ranked model hypothesis on ${mk}:${x.k}`);
    assert(x.reason.includes("実測") || x.reason.includes("未確認"), `Model limitation missing on ${mk}:${x.k}`);
    noBad(JSON.stringify(x), `rankedGuideHypothesis:${mk}:${x.k}`);
  });
  const ban = vm.runInContext(`window.rankedGuideBanModel(${JSON.stringify(mk)}, Date.parse("2027-01-04T12:00:00+09:00"))`, sandbox);
  assert(ban.fresh && ban.items.length === 3 && ban.reason.includes("マップ別BAN実測ではなく") && ban.reason.includes("BAN率の分母ではありません"), `Ranked BAN model missing/uncaveated on ${mk}`);
  ban.items.forEach(x => { assert(x.confidence === "△" && x.source === "mode-ban-plus-map-rank-model", `BAN estimate label missing on ${mk}:${x.k}`); noBad(JSON.stringify(x), `rankedGuideBan:${mk}:${x.k}`); });
  ["2027-01-09T12:00:00+09:00", "2026-12-31T12:00:00+09:00"].forEach(t => {
    const stale = vm.runInContext(`window.rankedGuideBanModel(${JSON.stringify(mk)}, Date.parse(${JSON.stringify(t)}))`, sandbox);
    assert(!stale.fresh && stale.items.length === 3 && stale.items.every(x => x.source === "map-rank-model-only" && x.ban === null && x.bands.length === 0), `Stale/future BAN source leaked into ${mk}`);
  });
  const counters = vm.runInContext(`window.rankedGuideCounterModel(${JSON.stringify(mk)})`, sandbox);
  assert(counters.length === 3, `Ranked structural counter TOP3 missing on ${mk}`);
  counters.forEach(x => { assert(x.confidence === "△" && x.source === "structural-model-only" && x.reason, `Counter estimate label/reason missing on ${mk}:${x.k}`); noBad(JSON.stringify(x), `rankedGuideCounter:${mk}:${x.k}`); });
  const ref = vm.runInContext(`window.rankedGuideReferenceHtml(${JSON.stringify(mk)}, Date.parse("2027-01-04T12:00:00+09:00"))`, sandbox);
  noBad(ref, `rankedGuideReference:${mk}`);
});
const guideRefCases = [
  ["bounty:dry_season", ["DraftMeta", "ベル", "1,003 games", "52.9%", "Masters+ Ranked"]],
  ["bounty:shooting_star", ["DraftMeta", "ビー", "350 games", "64.0%", "Masters+ Ranked"]],
  ["knockout:new_horizons", ["Brawl Lab", "エリザベス", "Piper", "集計1,097件", "49.8%", "7.09%", "Elite+ Ranked"]]
];
guideRefCases.forEach(([mk, needles]) => {
  const ref = vm.runInContext(`window.rankedGuideReferenceHtml(${JSON.stringify(mk)}, Date.parse("2027-01-04T12:00:00+09:00"))`, sandbox);
  assert(ref.includes('data-ranked-reference="visible"'), `Valid reference snapshot hidden on ${mk}`);
  needles.forEach(n => assert(ref.includes(n), `Scoped reference detail ${n} missing on ${mk}`));
  if (mk === "knockout:new_horizons") assert(!ref.includes("1,182") && !ref.includes("7.01%"), "Overall Brawl Lab values leaked into Elite+ reference");
  assert(ref.includes("採点・候補選出") && ref.includes('rel="noopener noreferrer"'), `Reference-only/source-link caveat missing on ${mk}`);
  const expired = vm.runInContext(`window.rankedGuideReferenceHtml(${JSON.stringify(mk)}, Date.parse("2027-01-09T12:00:00+09:00"))`, sandbox);
  assert(expired.includes('data-ranked-reference="expired"') && !needles.some(n => n.includes("%") && expired.includes(n)), `Expired values still visible on ${mk}`);
});
rankedGuideKeys.filter(k => !guideRefCases.some(([mk]) => mk === k)).forEach(mk => {
  const ref = vm.runInContext(`window.rankedGuideReferenceHtml(${JSON.stringify(mk)}, Date.parse("2027-01-04T12:00:00+09:00"))`, sandbox);
  assert(ref.includes('data-ranked-reference="none"'), `Unsupported direct reference was fabricated on ${mk}`);
});
assert(html.includes("data-ranked-ban-model=") && html.includes("data-ranked-counter-model=") && html.includes("data-ranked-hypothesis=\"' + escH(kind) + '\""), "Ranked guide estimate panel markup is missing");
assert(html.includes("初手・後手｜サイト内モデル推定（確度△）") && html.includes("BAN候補（モデル推定・マップ別実測なし）") && html.includes("対面データ｜直接実測参考＋構造モデル推定"), "Ranked estimate labels/uncertainty notes missing from markup");
// BrawlHub snapshots are observational references, not model inputs.
const bhRefs = vm.runInContext('BRAWLHUB_MAP_REFERENCE_20270101', sandbox);
assert(Object.keys(bhRefs).length === 4, 'Expected four BrawlHub map snapshots');
let bhRows = 0;
Object.entries(bhRefs).forEach(([mk, ref]) => {
  assert(mapKeys.includes(mk) && /^https:\/\/brawlhub\.gg\/ja\/maps\/[a-z0-9-]+\/$/.test(ref.url), `Invalid BrawlHub map source: ${mk}`);
  const captured = Date.parse(ref.updated), end = captured + 3 * 86400000;
  ['mythic', 'legendary', 'masters'].forEach((band, i) => {
    const [games, rows] = ref.bands[band];
    assert(Number.isInteger(games) && games > 0 && rows.length === 5, `Invalid BrawlHub band snapshot ${mk}:${band}`);
    rows.forEach(([key, pick, win]) => {
      assert(keys.includes(key) && Number.isFinite(pick) && pick >= 0 && pick <= 100 && Number.isFinite(win) && win >= 0 && win <= 100, `Invalid BrawlHub row ${mk}:${band}:${key}`);
      bhRows++;
    });
    const text = vm.runInContext(`brawlhubMapReferenceHtml(${JSON.stringify(mk)}, ${JSON.stringify(band)}, ${captured})`, sandbox);
    const names = ['エリート', 'レジェンド', 'マスター'];
    assert(text.includes('data-brawlhub-reference="observed"') && text.includes(names[i]) && names.every((name, j) => j === i || !text.includes(name)), `Wrong BrawlHub band displayed ${mk}:${band}`);
    assert(text.includes('直近30日') && text.includes('キャラ別母数は未確認') && text.includes('採点には不使用'), `BrawlHub scope absent ${mk}:${band}`);
    noBad(text, `brawlhub:${mk}:${band}`);
  });
  ['pro', 'diamond'].forEach(band => {
    const text = vm.runInContext(`brawlhubMapReferenceHtml(${JSON.stringify(mk)}, ${JSON.stringify(band)}, ${captured})`, sandbox);
    assert(['エリート','レジェンド','マスター'].every(n => text.includes(n)) && text.includes(band === 'pro' ? 'プロ単独の測定ではありません' : 'ダイヤ以下の値は保存・採点していません'), `Wrong fallback BrawlHub band display: ${mk}:${band}`);
  });
  const get = t => vm.runInContext(`brawlhubMapReferenceHtml(${JSON.stringify(mk)}, 'masters', ${t})`, sandbox);
  assert(get(captured - 1).includes('data-brawlhub-reference="expired"'), `Future BrawlHub snapshot displayed: ${mk}`);
  assert(get(end).includes('data-brawlhub-reference="observed"') && get(end + 1).includes('data-brawlhub-reference="expired"'), `BrawlHub expiry boundary incorrect: ${mk}`);
  const before = vm.runInContext(`JSON.stringify(mapRankedList(${JSON.stringify(mk)}).map(r=>[r.e.k,r.ms.score,r.ms.rank]))`, sandbox);
  vm.runInContext(`BRAWLHUB_MAP_REFERENCE_20270101[${JSON.stringify(mk)}].bands.masters[1][0][2] = 0`, sandbox);
  const after = vm.runInContext(`JSON.stringify(mapRankedList(${JSON.stringify(mk)}).map(r=>[r.e.k,r.ms.score,r.ms.rank]))`, sandbox);
  assert(before === after, `BrawlHub reference mutation changed scores: ${mk}`);
});
assert(bhRows === 60, `Unexpected BrawlHub row count: ${bhRows}`);
const sameDayPatch = vm.runInContext(`(() => { const old = ROSTER[0].patchDate; ROSTER[0].patchDate = '2027-01-01'; try { return brawlhubMapReferenceHtml('gem_grab:gem_fort','masters',Date.parse('2027-01-01T14:00:00+09:00')); } finally { ROSTER[0].patchDate = old; } })()`, sandbox);
assert(sameDayPatch.includes('data-brawlhub-reference="expired"'), 'Same-day patch with unknown time must invalidate snapshot');
const liveBall = vm.runInContext(`(() => {const s=MAP_DATA.active.slots.find(x=>x.key==='brawl_ball:in_demand');const m=MAP_DATA.maps['brawl_ball:in_demand'];return {s,m,rows:mapRankedList('brawl_ball:in_demand').length};})()`, sandbox);
assert(liveBall.s && liveBall.s.id === '15001330' && liveBall.s.predicted === false && liveBall.s.sourceState === 'confirmed-live' && liveBall.s.startUtc === '2027-01-02T08:00:00.000Z' && liveBall.s.endUtc === '2027-01-03T08:00:00.000Z', 'In Demand verified Brawl Ball slot incorrect');
assert(liveBall.m.scope === 'rotation-only' && liveBall.m.mode === 'brawl_ball' && liveBall.rows === 0 && fs.existsSync(path.join(__dirname, '..', 'assets/maps/15001330.webp')), 'In Demand must remain display-only without direct high-rank map evidence');
const liveMapCatalog = vm.runInContext(`(() => {const g='gem_grab:hard_rock_mine_live',k='knockout:out_in_the_open_live';return {gs:MAP_DATA.active.slots.find(x=>x.key===g),ks:MAP_DATA.active.slots.find(x=>x.key===k),gm:MAP_DATA.maps[g],km:MAP_DATA.maps[k],gr:mapRankedList(g).length,kr:mapRankedList(k).length};})()`, sandbox);
assert(liveMapCatalog.gs.id === '15001319' && liveMapCatalog.gm.id === '15001319' && liveMapCatalog.gm.img === 'assets/maps/15001319.webp' && liveMapCatalog.ks.id === '15001318' && liveMapCatalog.km.id === '15001318' && liveMapCatalog.km.img === 'assets/maps/15001318.webp' && liveMapCatalog.gm.scope === 'rotation-only' && liveMapCatalog.km.scope === 'rotation-only' && liveMapCatalog.gr === 0 && liveMapCatalog.kr === 0 && fs.existsSync(path.join(__dirname, '..', 'assets/maps/15001319.webp')) && fs.existsSync(path.join(__dirname, '..', 'assets/maps/15001318.webp')), 'Current Hard Rock Mine / Out in the Open catalog IDs and display-only assets are incorrect');
const rotationNow = vm.runInContext(`(() => ({slots:MAP_DATA.active.slots,upcoming:MAP_DATA.active.upcoming,solo:MAP_DATA.active.solo,fof:MAP_DATA.maps["solo:15000950"],fofRows:mapRankedList("solo:15000950").length}))()`, sandbox);
const expectedLiveKeys = ["brawl_ball:in_demand", "gem_grab:hard_rock_mine_live", "heist:fires_across", "knockout:out_in_the_open_live", "brawl_hockey:nullscapes", "basket_brawl:triple_double", "knockout_5v5:the_emptiness_machine", "brawl_arena:silver_highlands", "duels:warriors_way", "super_hockey:puck_city", "duo_showdown:feast_or_famine", "trio_showdown:feast_or_famine"];
const snapshotNow = Date.parse("2027-01-02T12:23:00.000Z");
assert(rotationNow.slots.length === 12 && expectedLiveKeys.every(k => rotationNow.slots.some(x => x.key === k)) && rotationNow.slots.every(x => x.predicted === false && x.sourceState === "confirmed-live" && Date.parse(x.startUtc) <= snapshotNow && Date.parse(x.endUtc) > snapshotNow) && rotationNow.solo.startUtc === "2027-01-01T20:00:00.000Z" && rotationNow.solo.endUtc === "2027-01-02T20:00:00.000Z" && rotationNow.upcoming.length === 0, "2027-01-02 verified active rotation gate/coverage incorrect");
assert(rotationNow.solo.key === "solo:15000950" && rotationNow.solo.id === "15000950" && rotationNow.solo.mapOnly && !rotationNow.solo.rows && !rotationNow.solo.gamesBtn && rotationNow.fof.scope === "rotation-only" && rotationNow.fofRows === 0, "Solo Feast or Famine must be map-only and must not inherit Truth stats");
console.log('[PASS] BrawlHub: 4 maps × 3 bands × 5 rows, display scope, future/3-day/same-day-patch expiry and score separation verified; 12 timestamp-valid current non-Solo event maps and display-only In Demand/Solo handling verified.');
const bhSlugs = vm.runInContext('BRAWLHUB_BRAWLER_SLUGS', sandbox);
assert(Object.keys(bhSlugs).length === 111 && keys.every(k => /^[a-z0-9-]+$/.test(bhSlugs[k])), 'BrawlHub verified brawler link coverage invalid');
[['8bit','8-bit'],['rt','r-t'],['elizabeth','piper'],['larry','larry-lawrie']].forEach(([k, slug]) => assert(bhSlugs[k] === slug, `BrawlHub slug mismatch for ${k}`));
keys.forEach(k => {
  const link = vm.runInContext(`brawlhubBrawlerLink(${JSON.stringify(k)})`, sandbox);
  assert(link.includes(`https://brawlhub.gg/ja/brawlers/${bhSlugs[k]}/`) && link.includes('rel="noopener noreferrer"'), `BrawlHub character link invalid: ${k}`);
  assert(vm.runInContext(`sheetHtml(${JSON.stringify(k)})`, sandbox).includes(link), `Character sheet link absent: ${k}`);
});
const bhCharacter = (k, opponent, t) => vm.runInContext(`brawlhubCharacterReferenceHtml(${JSON.stringify(k)},${JSON.stringify(opponent)},${t})`, sandbox);
const bhDay = Date.parse('2027-01-01T00:00:00+09:00');
const bhMeta = vm.runInContext('BRAWLHUB_CHARACTER_SOURCE_META_20270101', sandbox);
const bhMatchups = vm.runInContext('BRAWLHUB_MATCHUPS_20270101', sandbox);
const bhStats = vm.runInContext('BRAWLHUB_CHARACTER_STATS_20270101', sandbox);
const bhKeys = Object.keys(bhMatchups);
assert(bhKeys.length === 111 && Object.keys(bhStats).length === 111 && Object.keys(bhMeta).length === 111, 'BrawlHub profile/source metadata coverage must be 111 characters');
assert(bhKeys.every(k => bhMatchups[k].length === 10 && bhStats[k].modes.length === 6 && bhStats[k].maps.length === 6), 'Each BrawlHub profile must have ten matchup and six mode/six map rows');
const bhMatchCount = bhKeys.reduce((n,k) => n + bhMatchups[k].length, 0);
const bhStatCount = bhKeys.reduce((n,k) => n + bhStats[k].modes.length + bhStats[k].maps.length, 0);
assert(bhMatchCount === 1110 && bhStatCount === 1332, 'BrawlHub row totals must match the expanded 111-profile coverage');
bhKeys.forEach(k => {
  assert(bhMeta[k] && bhMeta[k].checkedAt && bhMeta[k].updateDateState && bhMatchups[k].every(x => x[0] && Number.isFinite(x[1]) && x[1] >= 0 && x[1] <= 100 && Number.isInteger(x[2]) && x[2] > 0 && ['得意な相手','苦手な相手'].includes(x[3])), `Malformed BrawlHub matchup metadata/row: ${k}`);
  assert([...bhStats[k].modes,...bhStats[k].maps].every(x => x[0] && Number.isFinite(x[1]) && x[1] >= 0 && x[1] <= 100 && Number.isInteger(x[2]) && x[2] > 0), `Malformed BrawlHub mode/map row: ${k}`);
});
const rubyRef = bhCharacter('ruby','shade',bhDay + 86400000);
assert(rubyRef.includes('ルビー vs') && rubyRef.includes('勝率主体は出典に明記がなく未確認') && !rubyRef.includes('本人視点') && rubyRef.includes('出典区分：得意な相手') && rubyRef.includes('1 1月, 05:24 UTC') && rubyRef.includes('年の記載なし') && rubyRef.includes('ページ取得：2027/1/1'), 'Same-day yearless source label, capture time, source grouping and unknown rate orientation must be shown separately');
assert(rubyRef.includes('勝率 ') && rubyRef.includes('対戦') && rubyRef.includes('ランク帯不明') && rubyRef.includes('カウンター候補選定には不使用'), 'Matchup scope, sample and reference-only disclaimer missing');
const rubyCapture = Date.parse(bhMeta.ruby.checkedAt);
assert(!bhCharacter('ruby','shade',rubyCapture-1).includes('data-brawlhub-matchup-values') && bhCharacter('ruby','shade',rubyCapture).includes('data-brawlhub-matchup-values'), 'BrawlHub snapshot must not be displayed before its capture time');
assert(rubyRef.includes('対面・モード・マップ欄それぞれの更新時刻は未確認'), 'Source update label must not be treated as an individual statistic update time');
[['nori','doug',42,107388,'苦手な相手'],['nori','barley',63,82386,'得意な相手'],['thunder_frogs','dynamike',67,405101,'得意な相手'],['vince','barley',0,0,'']].slice(0,3).forEach(([k,opponent,rate,count,section]) => {
  const ref = bhCharacter(k,opponent,bhDay + 86400000);
  assert(ref.includes(`${rate}%`) && ref.includes(count.toLocaleString('ja-JP')) && ref.includes(`出典区分：${section}`) && ref.includes('勝率主体は出典に明記がなく未確認') && !ref.includes('本人視点'), `Expanded matchup display invalid: ${k}:${opponent}`);
});
const noriRef = bhCharacter('nori','doug',bhDay + 86400000);
assert(noriRef.includes('出典の更新表示：なし') && noriRef.includes('ページ取得：2027/1/1') && noriRef.includes('チーム戦モード・直近30日') && noriRef.includes('対面欄のボット除外は未記載'), 'Blank update label and distinct page-capture/scope metadata must be explicit');
const boRef = bhCharacter('bo',null,bhDay + 86400000);
assert(boRef.includes('94%') && boRef.includes('32試合・少数例') && boRef.includes('ボット戦除外') && boRef.includes('現行ローテとは限りません'), 'Low-sample map/mode rows must retain sample and source scope');
['edgar','vince','starr_nova','juju','bull','berry','sam'].forEach(k => {
  const ref = bhCharacter(k,null,bhDay + 86400000);
  assert(bhMeta[k].updateDateState === 'different-day-year-missing' && !ref.includes('data-brawlhub-matchup-values') && !ref.includes('data-brawlhub-character-stats') && ref.includes('鮮度を確認できず'), `Yearless different-day data must be hidden: ${k}`);
});
assert(!bhCharacter('ruby','shade',bhDay - 1).includes('data-brawlhub-matchup-values') && !bhCharacter('ruby','shade',bhDay + 3*86400000 + 1).includes('data-brawlhub-matchup-values'), 'Snapshot date window must hide values outside the three-day capture window');
const cosmoRef = bhCharacter('cosmo','damian',bhDay + 86400000);
assert(cosmoRef.includes('40%') && cosmoRef.includes('14,933') && cosmoRef.includes('出典区分：苦手な相手') && cosmoRef.includes('勝率主体は出典に明記がなく未確認') && !cosmoRef.includes('本人視点'), 'New Cosmo matchup value/sample/source section must be displayed without asserting rate orientation');
const cosmoStats = bhCharacter('cosmo',null,bhDay + 86400000);
assert(cosmoStats.includes('錬金術') && cosmoStats.includes('61%') && cosmoStats.includes('7,324試合') && cosmoStats.includes('主採点には不使用'), 'New Cosmo map reference value/sample/scope was not integrated');
const nitaRef = bhCharacter('nita',null,bhDay + 86400000);
assert(nitaRef.includes('data-brawlhub-character-stats') && nitaRef.includes('モード：') && nitaRef.includes('マップ：') && !nitaRef.includes('未収録'), 'Newly verified Nita page was not integrated');
const bhScoringSnapshot = () => vm.runInContext(`JSON.stringify({overall:rankedList("all","all").map(r=>[r.e.k,r.s.total,r.s.tier]),mode:rankedList("all","gem_grab").map(r=>[r.e.k,r.s.total,r.s.tier]),map:mapRankedList("gem_grab:gem_fort").map(r=>[r.e.k,r.ms.score,r.ms.rank])})`, sandbox);
const bhScoresBefore = bhScoringSnapshot();
const bhCosmoRate = bhMatchups.cosmo[0][1], bhCosmoMapRate = bhStats.cosmo.maps[0][1];
bhMatchups.cosmo[0][1] = bhCosmoRate === 100 ? 99 : bhCosmoRate + 1;
bhStats.cosmo.maps[0][1] = bhCosmoMapRate === 100 ? 99 : bhCosmoMapRate + 1;
const bhScoresAfter = bhScoringSnapshot();
bhMatchups.cosmo[0][1] = bhCosmoRate; bhStats.cosmo.maps[0][1] = bhCosmoMapRate;
assert(bhScoresBefore === bhScoresAfter, 'BrawlHub character reference values must not enter overall/mode/map scoring');
const sameDayCharacter = vm.runInContext(`(() => { const old=ROSTER[0].patchDate; ROSTER[0].patchDate='2027-01-01'; try { return brawlhubCharacterReferenceHtml('ruby','shade',Date.parse('2027-01-01T14:00:00+09:00')); } finally { ROSTER[0].patchDate=old; } })()`, sandbox);
assert(!sameDayCharacter.includes('data-brawlhub-matchup-values') && sameDayCharacter.includes('バランス調整日以降の鮮度を未確認'), 'BrawlHub matchup must hide after a balance-change date');
console.log(`[PASS] BrawlHub character references: 111 links; ${bhMatchCount} matchup rows for ${bhKeys.length} characters; ${bhStatCount} mode/map rows; scope, unknown matchup rate orientation, source grouping, sample size, source-vs-capture date, yearless-date gate and expiry checked.`);
rankedGuideKeys.forEach(mk => {
  const refs = vm.runInContext(`window.rankedGuideObservedCounterRefs(${JSON.stringify(mk)})`, sandbox);
  assert(Array.isArray(refs) && refs.every(x => Number.isFinite(x.winRate) && Number.isFinite(x.expectedDelta) && Number.isFinite(x.n) && x.n >= 300), `Malformed or undersampled direct counter reference on ${mk}`);
});
const nhDirect = vm.runInContext('window.rankedGuideMapObservedMatchups("knockout:new_horizons")', sandbox);
assert(Array.isArray(nhDirect) && nhDirect.length === 8 && nhDirect.every(x => x.n >= 40 && Number.isFinite(Number(x.value.replace("−", "-")))), "New Horizons direct map matchup snapshot is incomplete or malformed");
const anotherRankedMap = rankedGuideKeys.find(k => k !== "knockout:new_horizons");
assert(Array.isArray(vm.runInContext(`window.rankedGuideMapObservedMatchups(${JSON.stringify(anotherRankedMap)})`, sandbox)) && vm.runInContext(`window.rankedGuideMapObservedMatchups(${JSON.stringify(anotherRankedMap)}).length`, sandbox) === 0, "Unverified map-specific matchup rows were fabricated");
rankedGuideKeys.forEach(mk => {
  const url = vm.runInContext(`window.rankedGuideBrawlZoneMapUrl(${JSON.stringify(mk)})`, sandbox);
  const mode = vm.runInContext(`MAP_DATA.maps[${JSON.stringify(mk)}].mode`, sandbox);
  const slug = mk.split(":")[1].replace(/_/g, "-");
  assert(url === `https://brawlzone.net/maps/${mode.replace(/_/g, "-")}/${slug}`, `Incorrect/missing BrawlZone matchup URL for ${mk}: ${url}`);
});
[["8bit", "8-bit"], ["mr_p", "mr-p"], ["thunder_frogs", "thunder-frogs"], ["surge", "surge"]].forEach(([key, slug]) => {
  const url = vm.runInContext(`window.rankedGuideBrawlZoneCounterUrl(${JSON.stringify(key)})`, sandbox);
  assert(url === `https://brawlzone.net/brawlers/${slug}/counters`, `Incorrect per-brawler counter source link for ${key}`);
});
const snapshotCheck = (observed, expiry, now) => vm.runInContext(`window.rankedGuideSnapshotState(${JSON.stringify(observed)}, ${JSON.stringify(expiry)}, ${now})`, sandbox);
const oldObserved = "2026-12-29T14:40:00+09:00", oldExpiry = "2027-01-05T14:40:00+09:00";
const freshObserved = "2027-01-01T09:55:00+09:00", freshExpiry = "2027-01-08T09:55:00+09:00";
[[oldObserved, oldExpiry], [freshObserved, freshExpiry]].forEach(([observed, expiry]) => {
  const at = Date.parse(observed), end = Date.parse(expiry);
  assert(snapshotCheck(observed, expiry, at).ok, `Snapshot is hidden at observed time ${observed}`);
  assert(snapshotCheck(observed, expiry, end).ok, `Snapshot expired before its exact 7-day boundary ${expiry}`);
  assert(!snapshotCheck(observed, expiry, end + 1).ok, `Snapshot remains visible after expiry ${expiry}`);
  assert(!snapshotCheck(observed, expiry, at - 300001).ok, `Snapshot shown with device clock over 5 minutes before capture ${observed}`);
  assert(snapshotCheck(observed, expiry, at - 300000).ok, `Snapshot unexpectedly hidden at the allowed 5-minute clock tolerance ${observed}`);
});
assert(!snapshotCheck("bad timestamp", oldExpiry, Date.now()).ok, "Malformed snapshot timestamp did not fail closed");
const matchupLabel = vm.runInContext("window.rankedGuideMapObservedLabel", sandbox);
assert(matchupLabel(nhDirect[0]).includes("通常より良い（原文 beats）") && matchupLabel(nhDirect[4]).includes("通常より悪い（原文 loses to）"), "BrawlZone direction labels were not preserved neutrally");
assert(nhDirect.every(x => !/[有不]利/.test(matchupLabel(x))), "Map matchup source direction was overstated as absolute advantage/disadvantage");
assert(html.includes("同キャラ対面") && html.includes("2027-01-05 14:40 JST") && html.includes("2027-01-08 09:55 JST") && html.includes("このマップの対面一覧（Matchups on this map）"), "Matchup quality caveat, exact freshness deadlines, or per-map source links missing");
assert(html.includes("帯補正の期限は2027-01-09 06:53 JST") && html.includes("観測日以降の大規模調整が確認された場合も直ちに除外します"), "Rank correction deadline or post-patch invalidation disclosure missing");
const counterModelSource = vm.runInContext("window.rankedGuideCounterModel.toString()", sandbox);
assert(!counterModelSource.includes("BZ_COUNTERS") && !counterModelSource.includes("rankedGuideObservedCounterRefs"), "All-rank direct matchup references leaked into the structural counter score");
console.log("[PASS] All 24 Ranked maps have 3+3 low-confidence first/late hypotheses, 3 BAN estimates and 3 structural counter hypotheses; direct BrawlZone counter rows are shown separately only at n>=300; New Horizons has 8 map-specific rows (n>=40); all 24 source links, neutral direction labels, 7-day expiry boundaries and fail-closed timestamp handling verified; unsupported map rows stay unfilled and no direct data enters scoring.");
const counterSearchAudit = vm.runInContext(`(() => { const keys=ROSTER.map(e=>e.k); return {count:keys.length,empty:keys.filter(k=>counterSearchModel(k).items.length===0),bad:keys.filter(k=>{const m=counterSearchModel(k);return m.source!=="structural-model-only"||m.items.some(x=>x.confidence!=="△"||!x.estimateOnly||x.k===k);})}; })()`, sandbox);
assert(counterSearchAudit.count === 111 && counterSearchAudit.empty.length === 0 && counterSearchAudit.bad.length === 0, `Counter search model coverage invalid: ${JSON.stringify(counterSearchAudit)}`);
assert(vm.runInContext('counterSearchMatches("elizabeth", "Piper") && counterSearchMatches("shelly", "Shelly") && counterSearchMatches("edgar", "エドガー") && !counterSearchMatches("shelly", "Piper")', sandbox), "Counter search Japanese/English/alias filter failed");
vm.runInContext('csEnemy="edgar"; renderCsResult();', sandbox);
const counterResultHtml = els.get("csResult").innerHTML;
assert(counterResultHtml.includes("カウンター候補") && counterResultHtml.includes("モデル候補・確度△") && counterResultHtml.includes("実測対面の状態") && !counterResultHtml.includes("カウンターおすすめは現在保留です"), "Counter input selection did not produce a separated model result");
noBad(counterResultHtml, "counterSearchResult");
const candidatesAll = vm.runInContext('structCounterFallback("edgar", ROSTER.length).counters', sandbox);
assert(candidatesAll.length > 4, "Counter search is restricted to first four roster entries");
const modelAll = vm.runInContext('counterSearchModel("edgar").items', sandbox);
const bestEligible = vm.runInContext('(() => { const sc=v4OverallBase().scores; return structCounterFallback("edgar", ROSTER.length).counters.map(x=>sc[x.k]).filter(Number.isFinite).sort((a,b)=>b-a)[0]; })()', sandbox);
assert(modelAll[0].score === bestEligible, "Counter search did not evaluate all structurally eligible candidates before ranking");
const counterSearchSource = vm.runInContext("counterSearchModel.toString()", sandbox);
assert(!counterSearchSource.includes("BZ_COUNTERS") && !counterSearchSource.includes("rankedGuideObservedCounterRefs"), "Ambiguous direct matchup rows leaked into counter candidate scores");
console.log("[PASS] Counter search: Japanese/English/alias filters, all 111 targets produce structural-only △ candidates, selection renders clickable results, and direct matchup values stay separate.");

// 7. Solo map reference HTML (15001012, 15001216, unknown)
["15001012", "15001216", "15001087", "99999999"].forEach(mid => {
  const h = vm.runInContext(`soloMapReferenceHtml(${JSON.stringify(mid)})`, sandbox);
  noBad(h, `soloMapRef:${mid}`);
  if (mid === "15001012") assert(h.includes("DraftMeta") && h.includes("BrawlSignal"), "Crystal Eye Castle missing extra sources");
  if (mid === "15001216") assert(h.includes("Mobalyst") && h.includes("BrawlSignal"), "Starfruit missing extra sources");
  if (mid === "15001087") assert(h.includes("BrawlSignal") && h.includes("BrawlPlanet"), "Truth missing BrawlSignal/BrawlPlanet");
});
assert(vm.runInContext('MAP_TERRAIN["solo:15001087"]', sandbox) === "mix", "MAP_TERRAIN solo:15001087 != mix");
console.log("[PASS] Solo map reference HTML verified (Crystal Eye Castle, Starfruit Supernova, Truth + mix terrain, unknown fallback).");

// 8. Priority model + holdRanked separation + single-source consistency
const prRows = vm.runInContext("priorityModel()", sandbox);
const heldP = prRows.filter(r => r.holdRanked);
heldP.forEach(r => assert(r.total === null && r.rank === null, `Held brawler ${r.k} leaked into priority ranking!`));
prRows.forEach(r => {
  assert(r.solo === null, `Held Solo score leaked into priority for ${r.k}: ${r.solo}`);
  if (!r.holdRanked) noBad(r.total, `prio:${r.k}`);
  const bh = vm.runInContext(`prioBasisHtml(${JSON.stringify(r)})`, sandbox);
  assert(!/\bnull\b/.test(bh), `null literal leaked in prioBasisHtml(${r.k}): ${bh}`);
  noBad(bh, `prioBasisHtml:${r.k}`);
});
console.log(`[PASS] Priority model verified (live=${prRows.length - heldP.length}, held separated=${heldP.length}, Solo contribution null for all ${prRows.length} rows, 0 null leaks).`);

// 9. VS comparison + single-source rank/tier consistency + conflict detection
keys.forEach(k => {
  const got = vm.runInContext(`vsInfo(${JSON.stringify(k)})`, sandbox);
  const expected = soloEstimate.byK[k].scores;
  assert(got.solo === expected.all.total && got.soloRank === expected.all.rank && got.soloT4 === expected.top4.total && got.soloT4Rank === expected.top4.rank && got.soloWin === expected.win.total && got.soloWinRank === expected.win.rank, `VS/Solo model mismatch for ${k}`);
});
const vsIdx = vm.runInContext("vsRankIndex()", sandbox);
const ovLive = ovList.filter(r => !(r.s && r.s.holdRanked));
ovLive.forEach((r, i) => {
  assert(vsIdx[r.e.k].rank === i + 1, `VS rank mismatch for ${r.e.k}: ${vsIdx[r.e.k].rank} vs ${i+1}`);
});
const testPairs = [["chester","mandy"],["surge","melodie"],["edgar","shelly"],["thunder_frogs","vince"],["chester","chester"],["eve","mortis"],["colt","brock"]];
testPairs.forEach(([a,b]) => {
  vm.runInContext(`vsA=${JSON.stringify(a)}; vsB=${JSON.stringify(b)}; renderVs();`, sandbox);
  const h = els.get("vsBody").innerHTML;
  assert(h.length > 500, `VS render too short for ${a}/${b}`);
  assert(h.includes("ソロ 総合（モデル推定）") && h.includes("未校正・確度△"), `VS Solo model caveat missing for ${a}/${b}`);
  noBad(h, `renderVs:${a}/${b}`);
  if (a !== b) {
    assert(h.includes("構造プロファイル比較（ドラフト勝率・対面結果未検証）"), `VS missing unverified-structure notice for ${a}/${b}`);
    const banRows = h.split('<div class="vs-tr">').filter(row => row.includes("BAN率 "));
    assert(banRows.length === 2 && banRows.every(row => !row.slice(0, row.indexOf("</div>")).includes('aria-label="優位"')), `VS BAN frequency must not display a strength arrow for ${a}/${b}`);
  }
});
console.log("[PASS] VS comparison verified (100% rank parity, 7 pairs rendered, BAN frequency neutral, structural draft labels unverified, 0 NaN/undefined).");

// 10. All 111 CHAR_TRAITS / charProfileOf / sheetHtml (sample + held + new)
keys.forEach(k => {
  const p = vm.runInContext(`charProfileOf(${JSON.stringify(k)})`, sandbox);
  assert(p.pickType && typeof p.playstyle === "string" && p.playstyle.length > 0, `Bad profile for ${k}`);
  if (p.fpSafety != null) noBad(p.fpSafety, `fpSafety:${k}`);
});
["chester","shelly","colt","eve","thunder_frogs","rey","ruby","vince"].forEach(k => {
  const sh = vm.runInContext(`sheetHtml(${JSON.stringify(k)})`, sandbox);
  assert(sh.includes("多角プロファイル"), `sheetHtml missing profile for ${k}`);
  noBad(sh, `sheetHtml:${k}`);
});
console.log("[PASS] All 111 charProfileOf + sheetHtml verified (0 NaN/undefined).");

// 11. Render all major views (Meta, Solo, Map, Priority, SoloToday)
vm.runInContext("renderAll();", sandbox);
vm.runInContext('currentMode="bounty"; currentMap="bounty:layer_cake"; renderMapView(); renderMapTiers(mapRankedList(currentMap));', sandbox);
assert(els.get("mapView").innerHTML.includes("公式v70.892.1"), "mapView missing v70.892.1");
noBad(els.get("mapView").innerHTML, "mapView:layer_cake");
noBad(els.get("metaTierRows").innerHTML, "metaTierRows");
noBad(els.get("soloTierRows").innerHTML, "soloTierRows");
assert(els.get("soloTierRows").innerHTML.includes("ソロ全111体：モデル推定順位") && !els.get("soloTierRows").innerHTML.includes("ソロ順位・Tier判定：保留"), "Solo UI still presents model output as a full hold");
const soloReferences = els.get("soloSources").innerHTML;
assert(soloReferences.includes('id="soloReferenceScope"') && soloReferences.includes('id="soloReferenceValues"'), "Solo source-specific scope/value panels missing");
assert(soloReferences.includes("個別値一覧は名前順") && soloReferences.includes("個別n未取得"), "Solo source values lack rank-order or unknown-sample labeling");
noBad(soloReferences, "soloSources");
noBad(els.get("prioBody").innerHTML, "prioBody");
["all", "top4", "win"].forEach(mode => {
  assert(html.includes(`data-solo-mode="${mode}"`), `Missing visible Solo mode button: ${mode}`);
  vm.runInContext(`currentSoloMode=${JSON.stringify(mode)}; renderSolo();`, sandbox);
  assert((els.get("soloTierRows").innerHTML.match(/data-bk=/g) || []).length === 111, `Solo ${mode} lacks 111 detail links`);
  const sheet = vm.runInContext('sheetFromSolo=true; sheetHtml("edgar")', sandbox);
  assert(sheet.includes("モデル推定") && sheet.includes("確度△") && !sheet.includes("ソロバトロワ：判定保留"), `Solo ${mode} detail is stale`);
  assert(!/初手|後手|BAN/.test(sheet), `Solo ${mode} detail contains draft labels`);
});
vm.runInContext('sheetFromSolo=false; currentSoloMode="all";', sandbox);
assert(!html.includes("判定保留のため、総合・TOP4・1位の切替は提供していません"), "Stale Solo controls notice");
console.log("[PASS] Full render cycle verified (Meta, Map, 3 Solo estimate views + source-separated references, Priority, VS) with 0 errors and 0 NaN/undefined.");

// 12. New Dec31 features: Search-first build UI, Rank tier switch, Conf ◎/○/△, BiasV2, SOURCE_AUDIT
["masters", "legendary", "mythic", "diamond", "pro"].forEach(rt => {
  vm.runInContext(`currentMode="all"; currentMap="all"; currentRankTier=${JSON.stringify(rt)}; renderAll();`, sandbox);
  noBad(els.get("metaTierRows").innerHTML, `rankTier:${rt}:tiers`);
  noBad(els.get("rankTierNote").innerHTML, `rankTier:${rt}:note`);
  if (rt === "mythic" || rt === "legendary") {
    assert(els.get("rankTierNote").innerHTML.includes("調整前"), `${rt} missing pre-patch warning`);
  }
});
// Search-first build UI & single-source parity
vm.runInContext('buildSearchQ=""; buildRoleF="all"; buildChipF="all"; buildSelK="rey"; renderBuilds();', sandbox);
const bbRey = els.get("buildBody").innerHTML;
noBad(bbRey, "buildBody:rey");
assert(bbRey.includes("クイーンズ・ギャンビット") && bbRey.includes("アンパッサン"), "rey build missing corrected SP/Gadget");
assert(bbRey.includes("バフィー未実装") || bbRey.includes("未実装"), "rey missing Buffie-unreleased marker");
assert(!bbRey.includes("bd-rank"), "legacy build ranking list should be removed");
// Alias search check
vm.runInContext('buildSearchQ="パイパー"; renderBuilds();', sandbox);
assert(els.get("buildBody").innerHTML.includes("エリザベス"), "alias search パイパー failed");
vm.runInContext('buildSearchQ="8ビット"; renderBuilds();', sandbox);
assert(els.get("buildBody").innerHTML.includes("8ビット"), "alias search 8ビット failed");
// Low-adoption gear check across all 111
const lowGearCnt = vm.runInContext(`Object.keys(BUILDS).reduce((s,k)=>s+((BUILDS[k]&&!BUILDS[k].miss&&BUILDS[k].gr)?BUILDS[k].gr.filter(g=>g[1]!=null&&g[1]<20).length:0),0)`, sandbox);
assert(lowGearCnt === 0, `low adoption gears remain: ${lowGearCnt}`);
// Source audit UI check
assert(els.get("metaSources").innerHTML.includes("src-audit") && els.get("soloSources").innerHTML.includes("src-audit"), "SOURCE_AUDIT UI missing");
assert(vm.runInContext("SOURCE_AUDIT.length", sandbox) === 37, "SOURCE_AUDIT length != 37");
const auditStatusCounts = vm.runInContext("SOURCE_AUDIT.reduce((a,x)=>(a[x.status]=(a[x.status]||0)+1,a),{})", sandbox);
assert(auditStatusCounts.reference === 6 && auditStatusCounts.active === 12 && auditStatusCounts.ref === 7 && auditStatusCounts.warn === 3 && auditStatusCounts.excluded === 9, "SOURCE_AUDIT status counts mismatch: " + JSON.stringify(auditStatusCounts));
assert(vm.runInContext(`(() => { const t=USER_OVERALL_TIER_REF.tiers; const k=Object.keys(t).reduce((a,n)=>a.concat(t[n]),[]); return Object.keys(t).map(n=>t[n].length).join(",")==="9,32,32,27,9" && k.length===109 && new Set(k).size===109 && k.every(x=>Object.prototype.hasOwnProperty.call(FACE_INDEX,x)) && USER_OVERALL_TIER_REF.unrated.join(",")==="wendy,dynamike" && !k.includes("wendy") && !k.includes("dynamike") && USER_OVERALL_TIER_REF_W===12; })()`, sandbox), "overall image tier mapping must contain 109 unique known keys, leave Wendy/Dynamike unrated, and cap at 12%");
const rankBandSource = vm.runInContext('SOURCE_AUDIT.find(x => x.name === "BrawlZone 1/2 ランク×モード全表")', sandbox);
assert(rankBandSource && rankBandSource.status === "active" && rankBandSource.upd === "2027-01-02 06:53 JST" && rankBandSource.n.includes("1,917掲載行"), "New rank-band model evidence audit row missing or stale");
const imageAudit = vm.runInContext('SOURCE_AUDIT.find(x => x.name === "ユーザー提供・総合Tier参考画像")', sandbox);
assert(imageAudit && imageAudit.status === "reference" && imageAudit.n.includes("109体") && imageAudit.note.includes("実測") && imageAudit.note.includes("判読できない"), "user image audit row missing or overstates evidence");
const auditUi = els.get("metaSources").innerHTML + els.get("soloSources").innerHTML;
assert(auditUi.includes("BrawlZone 7dモード別上位帯") && auditUi.includes("DraftMeta Ranked map references") && auditUi.includes("Brawl Lab Ranked map reference") && auditUi.includes("ユーザー提供・総合Tier参考画像") && auditUi.includes("参考") && !/undefined/.test(auditUi), "SOURCE_AUDIT reference row label/content failed");
assert(els.get("metaSources").innerHTML.includes("outlier-audit"), "ル2 outlier-audit UI missing");
// Round2 checks: rey/ruby provisional resolved, Heist evidence scoped per brawler, 新3/改2/ル2
const ovAll = vm.runInContext(`rankedList("all","all")`, sandbox);
const imageTierRows = ovAll.filter(r => r.s.userTierRef != null);
const imageWeight = vm.runInContext(`userOverallTierRefWeight()`, sandbox);
assert(imageTierRows.length === 109 && imageTierRows.every(r => Math.abs(r.s.userTierRefW - imageWeight) < 1e-8 && (imageWeight === 0 ? !r.s.parts.some(p => p.key === "userTierRef" && p.eff > 0) : r.s.parts.some(p => p.key === "userTierRef" && Math.abs(p.eff - imageWeight / 100) < 1e-8))), "image reference effective share must be bounded by the current decayed weight");
assert(vm.runInContext(`(() => { const d=Date.parse("2027-01-01T19:15:00+09:00"), day=86400000, p={major:[]}; return userOverallTierRefWeight(d-1,p)===0 && userOverallTierRefWeight(d,p)===12 && Math.abs(userOverallTierRefWeight(d+3*day,p)-6)<1e-9 && userOverallTierRefWeight(d+7*day,p)===0 && userOverallTierRefWeight(d+day,{major:[{date:"2027-01-02"}]})===0; })()`, sandbox), "image reference must decay, expire after 7 days, and stop after a new major balance patch");
assert(["wendy","dynamike"].every(k => { const r=ovAll.find(x=>x.e.k===k); return r && r.s.userTierRef == null && r.s.userTierRefW === 0; }), "unrated image entries must contribute 0%");
assert(ovAll.filter(r => r.s.holdRanked).length === 0, "overall still has held brawlers");
["rey","ruby"].forEach(k => {
  const row = ovAll.find(r => r.e.k === k);
  assert(row && row.s.provisional && !row.s.holdRanked && Number.isFinite(row.s.total), k + " provisional failed");
});
const heistAll = vm.runInContext(`rankedList("all","heist")`, sandbox);
const heistHeld = heistAll.filter(r => r.s.holdRanked);
const geneHeist = heistAll.find(r => r.e.k === "gene");
const ollieHeist = heistAll.find(r => r.e.k === "ollie");
assert(heistHeld.length === 0, "Heist contains unscored rows");
assert(geneHeist && !geneHeist.s.holdRanked && geneHeist.s.modelFallback && geneHeist.s.provisional && Number.isFinite(geneHeist.s.total) && geneHeist.s.provReason.includes("BrawlMetrics Heist") && geneHeist.s.provReason.includes("主得点非使用"), "Gene Heist model or separated reference note missing");
assert(ollieHeist && !ollieHeist.s.holdRanked && Number.isFinite(ollieHeist.s.total), "Ollie Heist captured-row model result missing");
const ollieHeistAudit = vm.runInContext('MODE_HOLD_NOTES["heist:ollie"]', sandbox);
assert(ollieHeistAudit.includes("判定20戦") && ollieHeistAudit.includes("BrawlMetrics Heist 110位/111体") && !ollieHeistAudit.includes("BrawlZone/BrawlUp未掲載"), "Ollie Heist sample caveat is stale");
const hcCount = vm.runInContext(`Object.keys(hiddenCraftIndex()).length`, sandbox);
assert(hcCount >= 4 && hcCount <= 12, "hiddenCraft count unexpected: " + hcCount);
vm.runInContext(`renderSplit();`, sandbox);
assert(els.get("splitBody").innerHTML.includes("split-card") && !/\bNaN\b/.test(els.get("splitBody").innerHTML), "splitBody render failed");
const winsorCnt = ovAll.reduce((a, r) => a + ((r.s.ytCuts || []).filter(c => c.kind === "winsor").length), 0);
assert(winsorCnt >= 10 && winsorCnt <= 45, "winsorCnt unexpected: " + winsorCnt);
assert(vm.runInContext(`sheetHtml("rey").includes("暫定") && sheetHtml("pierce").includes("ル2") && sheetHtml("chuck").includes("隠れ職人")`, sandbox), "sheetHtml badges missing");
vm.runInContext(`renderPriority();`, sandbox);
assert(els.get("prioBody").innerHTML.includes("暫") && !/\bNaN\b/.test(els.get("prioBody").innerHTML), "prioBody provisional mark missing");
console.log("[PASS] Jan1 overall image reference verified (109 unique tier keys, 2 unrated, max 12% blend, 3-day half-life, 7-day/major-patch expiry); SOURCE_AUDIT=37 [active=12, ref=7, reference=6, warn=3, excluded=9]; rey/ruby provisional and Heist scoped rows preserved, 新3 splitBox, 改2 hc=" + hcCount + ", ル2 winsor=" + winsorCnt + ").");

// Current-score explanations must not describe retired weights or stale inputs as active.
vm.runInContext('currentMode="bounty"; currentMap="bounty:layer_cake";', sandbox);
const currentMapBreakdown = vm.runInContext('mapBreakdownHtml(mapRankedList(currentMap)[0])', sandbox);
assert(currentMapBreakdown.includes('モード別スコア土台') && currentMapBreakdown.includes('基準値'), 'map base must be labeled as a baseline');
assert(!currentMapBreakdown.includes('モード別スコア土台（加算基準）') && !currentMapBreakdown.includes('合意(BTN22+SP18+BP30+BM30)'), 'retired map weights displayed');
vm.runInContext('currentMode="all"; currentMap="all";', sandbox);
const overallExplanation = vm.runInContext('breakdownHtml(rankedList("all", "all")[0])', sandbox);
assert(overallExplanation.includes('基本配点はYT') && overallExplanation.includes('主得点に不使用'), 'overall weight or reference separation missing');
assert(!html.includes('重み55%で採用') && !html.includes('＋GameWith最強＝アンカー'), 'retired overall weights shown as active');
assert(html.includes('保存版が期限外なら不使用') && html.includes('Brawl Time Ninjaの保存数値は現行ページとの不一致'), 'stale-source handling notes missing');
console.log('[PASS] Current map baseline, YouTube weights, source separation and stale-source caveats are consistent with the candidate.');
