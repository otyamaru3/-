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
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, removeChild() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, scrollIntoView() {}
  };
}
const document = {
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); }, addEventListener() {},
  body: makeEl("body"), documentElement: makeEl("html")
};
let testNow = Date.parse("2027-01-01T08:00:00+09:00");
class TestDate extends Date { static now() { return testNow; } }
const sandbox = {
  console, Math, Date: TestDate, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map,
  isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  fetch: () => Promise.reject(new Error("network disabled in regression")),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  window: null, document, navigator: { userAgent: "rank-switch-regression-v4" },
  location: { href: "https://otyamaru3.github.io/-/", hash: "", search: "" },
  history: { replaceState() {} }, URL
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (let i = 0; i < scripts.length; i++) vm.runInContext(scripts[i], sandbox, { filename: `inline_${i}.js` });
const run = expr => vm.runInContext(expr, sandbox);
const assert = (ok, msg) => { if (!ok) throw new Error("[FAIL] " + msg); };
const bands = ["pro", "masters", "legendary", "mythic", "diamond"];
const modes = { brawl_ball: "brawl-ball", gem_grab: "gem-grab", heist: "heist", bounty: "bounty", knockout: "knockout", hot_zone: "hot-zone" };

// Mode references follow the selected rank and mode; site model tiers remain invariant.
for (const [mode, slug] of Object.entries(modes)) {
  run(`currentBand="all"; currentMode=${JSON.stringify(mode)}; currentMap="all"; currentRankTier="pro"; renderAll();`);
  const modelOrder = run("rankedList(currentBand,currentMode).map(r=>r.e.k).join(',')");
  const modelCards = els.get("metaTierRows").innerHTML;
  for (const band of bands) {
    run(`currentRankTier=${JSON.stringify(band)}; renderAll();`);
    const note = els.get("rankTierNote").innerHTML;
    assert(run("rankedList(currentBand,currentMode).map(r=>r.e.k).join(',')") === modelOrder, `model order changed on ${mode}/${band}`);
    assert(els.get("metaTierRows").innerHTML === modelCards, `model tiers changed on ${mode}/${band}`);
    assert(note.includes("モデル順位・Tier・TOP8は<b>ランク帯で変わりません</b>"), `no-delta disclosure missing on ${mode}/${band}`);
    assert(note.includes("BrawlPickの掲載統計はRankedと通常3v3を混在"), `mixed-scope exclusion missing on ${mode}/${band}`);
    if (band === "pro") {
      assert(!note.includes("brawlzone.net/tier-list/ranked/rank/"), `pro-only BrawlZone mode link should be absent on ${mode}`);
      assert(note.includes("rank×mode保存参考"), `pro unavailable explanation missing on ${mode}`);
    } else {
      const expectedUrl = `https://brawlzone.net/tier-list/ranked/rank/${band}/${slug}`;
      const link = `href="${expectedUrl}"`;
      assert(note.includes(link) && note.includes('rel="noopener noreferrer"'), `wrong or unsafe mode source URL on ${mode}/${band}`);
      if (["masters", "legendary", "mythic"].includes(band)) {
        const ref = run(`BZ_RANK_MODE_REFERENCE_20261231.ranks[${JSON.stringify(band)}][${JSON.stringify(mode)}]`);
        assert(ref && note.includes("BrawlZone別集計・参考TOP3") && note.includes(`帯×モード全体 ${ref.n.toLocaleString("en-US")}戦`), `rank×mode sample/range missing on ${mode}/${band}`);
        for (const [k, score, decidedN] of ref.top) {
          const name = run(`jpOf(${JSON.stringify(k)})`);
          assert(note.includes(`${name}（BZ ${Number(score).toFixed(1)}/10`), `rank×mode top reference missing ${mode}/${band}/${k}`);
          if (Number.isFinite(decidedN)) assert(note.includes(`勝敗決定 ${decidedN.toLocaleString("en-US")}戦`), `rank×mode brawler sample missing ${mode}/${band}/${k}`);
          else assert(note.includes("キャラ別n未取得"), `rank×mode missing brawler sample must remain unknown ${mode}/${band}/${k}`);
        }
        assert(note.includes("全体の件数とは別です") && note.includes("帯間比較やサイト内順位への加減点には使いません"), `rank×mode limitations missing on ${mode}/${band}`);
      } else {
        assert(note.includes("対象帯が未収録") && note.includes("参考・不安定／メイン評価に非使用"), `diamond source status missing on ${mode}`);
      }
    }
  }
}
console.log("[PASS] All 6 modes × 5 rank selections: selected high-band rank×mode TOP3 reference and mode sample count change with selection; internal mode order and rendered tiers remain identical.");

// Direct map references are shown only for saved, rank-specific map snapshots.
const bridge = "heist:bridge_too_far";
run(`currentMode="heist"; currentMap=${JSON.stringify(bridge)}; currentRankTier="pro"; renderAll();`);
const baseMapOrder = run(`mapRankedList(${JSON.stringify(bridge)}).map(r=>r.e.k).join(',')`);
const baseMapCards = els.get("metaTierRows").innerHTML;
const expectedMap = {
  masters: [["チャーリー",57.5]], legendary: [["ノリ",57.1]], mythic: [["8ビット",58.0]]
};
for (const band of bands) {
  run(`currentRankTier=${JSON.stringify(band)}; renderAll();`);
  const note = els.get("rankTierNote").innerHTML;
  assert(run(`mapRankedList(${JSON.stringify(bridge)}).map(r=>r.e.k).join(',')`) === baseMapOrder, `map model order changed on bridge/${band}`);
  assert(els.get("metaTierRows").innerHTML === baseMapCards, `map tiers changed on bridge/${band}`);
  assert(note.includes("モデル順位・Tier・TOP8は<b>ランク帯で変わりません</b>"), `map no-delta disclosure missing on ${band}`);
  assert(note.includes('href="https://brawlzone.net/maps/heist/bridge-too-far"') && note.includes('rel="noopener noreferrer"'), `map-specific source link missing on ${band}`);
  if (expectedMap[band]) {
    assert(note.includes("BrawlZone直接参考上位5") && note.includes(expectedMap[band][0][0] + " " + expectedMap[band][0][1].toFixed(1) + "%"), `selected rank×map reference missing on ${band}`);
    assert(note.includes("帯別キャラn・観測期間はページに確認できず"), `rank×map missing-sample caveat missing on ${band}`);
  } else {
    assert(note.includes("保存スナップショットは未収録、または表示期限切れです") && note.includes("補完せずモデルにも適用していません"), `uncollected map reference caveat missing on ${band}`);
  }
}
console.log("[PASS] Bridge Too Far: Masters-to-Pro / Legendary / Elite reference rows follow rank selection; Pro and Diamond show no fabricated saved rows; internal map order and tiers stay unchanged.");

// A map without an in-candidate direct snapshot remains explicitly unfilled and links to its own map, not the mode page.
const otherMap = "bounty:layer_cake";
run(`currentMode="bounty"; currentMap=${JSON.stringify(otherMap)}; currentRankTier="legendary"; renderAll();`);
let note = els.get("rankTierNote").innerHTML;
assert(note.includes("保存スナップショットは未収録、または表示期限切れです") && note.includes('href="https://brawlzone.net/maps/bounty/layer-cake"'), "uncollected rank×map source should link to exact map page and state missing snapshot");
assert(!note.includes("リンク先はモード集計。マップ別データではありません"), "obsolete/false no-map-data caveat remains");
console.log("[PASS] Uncaptured map views link to the exact map page and state the uncollected range instead of substituting mode-level data.");

// Every map's actual mode is used for its external detail route and the model is unchanged across rank choices.
const firstMapByMode = run('Object.keys(MAP_DATA.maps).reduce((a,k)=>{const m=MAP_DATA.maps[k].mode;if(!a[m])a[m]=k;return a;},{})');
for (const [mode, slug] of Object.entries(modes)) {
  const key = firstMapByMode[mode];
  assert(key, `no map found for ${mode}`);
  run(`currentMode=${JSON.stringify(mode)}; currentMap=${JSON.stringify(key)}; currentRankTier="pro"; renderAll();`);
  const baseline = run(`mapRankedList(${JSON.stringify(key)}).map(r=>r.e.k).join(',')`);
  for (const band of bands) {
    run(`currentRankTier=${JSON.stringify(band)}; renderAll();`);
    const mapNote = els.get("rankTierNote").innerHTML;
    assert(run(`mapRankedList(${JSON.stringify(key)}).map(r=>r.e.k).join(',')`) === baseline, `map model changed on ${key}/${band}`);
    const url = `https://brawlzone.net/maps/${slug}/${key.split(":")[1].replace(/_/g,"-")}`;
    assert(mapNote.includes(`href="${url}"`) && mapNote.includes('rel="noopener noreferrer"'), `wrong or unsafe map URL on ${key}/${band}`);
  }
}
console.log("[PASS] All six mode-map routes use the actual selected map's direct BrawlZone map URL and keep the internal model rank-invariant.");
console.log(JSON.stringify({ modes: 6, modeRankSelections: 30, mapRankSelections: 5, capturedMapReferences: 8, internalModeAndMapOrdersInvariant: true, sourceReferencesRankResponsive: true }, null, 2));

// Snapshots must disappear after their conservative seven-day deadline and before capture.
for (const t of ["2027-01-09T08:00:00+09:00", "2026-12-01T00:00:00+09:00"]) {
  testNow = Date.parse(t);
  run('currentMode="heist"; currentMap="all"; currentRankTier="masters"; renderAll();');
  assert(!els.get("rankTierNote").innerHTML.includes("BrawlZone別集計・参考TOP3") && els.get("rankTierNote").innerHTML.includes("表示期限切れ"), "mode snapshot outside valid window: " + t);
  run('currentMode="heist"; currentMap="heist:bridge_too_far"; currentRankTier="masters"; renderAll();');
  assert(!els.get("rankTierNote").innerHTML.includes("BrawlZone直接参考上位5") && els.get("rankTierNote").innerHTML.includes("表示期限切れ"), "map snapshot outside valid window: " + t);
}
console.log("[PASS] rank×mode and rank×map snapshot values are hidden outside their freshness window.");
