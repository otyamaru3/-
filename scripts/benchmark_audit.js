#!/usr/bin/env node
/**
 * ブロスタ分析サイト 自動採点ベンチマーク＆監査スクリプト
 * 公開用（シークレット・APIキー不要）。Node.js でそのまま実行可能:
 *   node scripts/benchmark_audit.js
 *
 * 検証内容:
 *  1. PRO_YT_RAW_FULL 全クリエイターとの順位相関（Spearman ρ）
 *  2. 上位10体・20体一致率（YT平均・BZ_RANKS_7D 2027-01-02参照）
 *  3. 高BAN・高勝率一致（BZ_RANKS_7D 2027-01-02参照）
 *  4. 大きな外れキャラ TOP10（現行総合 vs YT統合/BZ Masters）
 *  5. 嫌われBAN・人気使用バイアス誤抑制/検知チェック（総合3v3＋ソロ）
 *  6. 確度◎/○/△ 分布・縮小動作（総合・ソロ）
 *  7. ビルド監査（低採用ギア<20%残存数・Buffie有無・rey逆転修正）
 *  8. 情報元監査サマリー・MAP_TERRAIN/MAP_DATA 件数・MY_PROFILE 保護
 *  9. 最新BZ_HIGH_7Dの全6モード母数・行データの整合
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const HTML_PATH = path.resolve(__dirname, "..", "index.html");
const html = fs.readFileSync(HTML_PATH, "utf8");

function makeEl(id = "") {
  return {
    id, innerHTML: "", textContent: "", hidden: false, value: "", style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, removeChild() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, scrollIntoView() {}
  };
}
const els = new Map();
const document = {
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement: makeEl,
  addEventListener() {},
  body: makeEl("body"),
  documentElement: makeEl("html")
};
const sandbox = {
  console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map,
  isFinite, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  fetch: () => Promise.reject(new Error("offline benchmark")),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  window: null, document, navigator: { userAgent: "benchmark-audit" },
  location: { href: "https://otyamaru3.github.io/-/", hash: "", search: "" },
  history: { replaceState() {} },
  URL
};
sandbox.window = sandbox;
vm.createContext(sandbox);

const scripts = [];
html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, code) => { scripts.push(code); });
const t0 = Date.now();
scripts.forEach((c, i) => vm.runInContext(c, sandbox, { filename: `inline_${i}.js` }));
const loadMs = Date.now() - t0;

const report = vm.runInContext(`(() => {
  function rankArr(values) {
    const idx = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const r = new Array(values.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
      i = j + 1;
    }
    return r;
  }
  function spearman(xs, ys) {
    if (xs.length < 5) return null;
    const rx = rankArr(xs), ry = rankArr(ys);
    const n = xs.length;
    const mx = rx.reduce((a, b) => a + b, 0) / n;
    const my = ry.reduce((a, b) => a + b, 0) / n;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < n; i++) {
      const a = rx[i] - mx, b = ry[i] - my;
      num += a * b; dx += a * a; dy += b * b;
    }
    return (dx > 0 && dy > 0) ? (num / Math.sqrt(dx * dy)) : null;
  }

  // 1. 現行総合スコア
  const ov = rankedList("all", "all");
  const liveOv = ov.filter(r => !(r.s && r.s.holdRanked) && r.s && r.s.total != null);
  const rankByK = {}, scoreByK = {}, exactByK = {};
  liveOv.forEach((r, i) => {
    rankByK[r.e.k] = i + 1;
    scoreByK[r.e.k] = r.s.total;
    exactByK[r.e.k] = r.s.exact;
  });
  const heldKs = ov.filter(r => r.s && r.s.holdRanked).map(r => r.e.k);

  // 2. PRO_YT_RAW_FULL 各クリエイターとの相関
  const ytCorrs = {};
  const ytRankAvg = {};
  Object.keys(PRO_YT_RAW_FULL).forEach(cid => {
    const raw = PRO_YT_RAW_FULL[cid];
    if (!raw || !Array.isArray(raw.tiers)) return;
    const xs = [], ys = [];
    const total = raw.tiers.reduce((s, t) => s + (t.keys ? t.keys.length : 0), 0);
    let pos = 0;
    raw.tiers.forEach(t => {
      const ks = t.keys || [];
      const mid = pos + (ks.length - 1) / 2;
      ks.forEach((k, idx) => {
        if (rankByK[k] == null) return;
        const rPct = raw.ordered ? (pos + idx) / Math.max(1, total - 1) : mid / Math.max(1, total - 1);
        const yScore = 100 - rPct * 100;
        xs.push(exactByK[k]);
        ys.push(yScore);
        if (!ytRankAvg[k]) ytRankAvg[k] = [];
        ytRankAvg[k].push(yScore);
      });
      pos += ks.length;
    });
    const rho = spearman(xs, ys);
    if (rho != null) ytCorrs[cid] = { n: xs.length, rho: Number(rho.toFixed(4)) };
  });

  // 3. YT統合平均との比較・TOP10/20一致・外れ値
  const ytKeys = Object.keys(ytRankAvg).filter(k => rankByK[k] != null);
  const ytAvgByK = {};
  ytKeys.forEach(k => { ytAvgByK[k] = ytRankAvg[k].reduce((a, b) => a + b, 0) / ytRankAvg[k].length; });
  const ytSorted = ytKeys.slice().sort((a, b) => ytAvgByK[b] - ytAvgByK[a]);
  const ytRankMap = {}; ytSorted.forEach((k, i) => { ytRankMap[k] = i + 1; });
  const ovTop10 = liveOv.slice(0, 10).map(r => r.e.k);
  const ovTop20 = liveOv.slice(0, 20).map(r => r.e.k);
  const ytTop10 = ytSorted.slice(0, 10);
  const ytTop20 = ytSorted.slice(0, 20);
  const top10HitYT = ovTop10.filter(k => ytTop10.includes(k)).length;
  const top20HitYT = ovTop20.filter(k => ytTop20.includes(k)).length;
  const ytAvgRho = spearman(ytKeys.map(k => exactByK[k]), ytKeys.map(k => ytAvgByK[k]));

  // 4. BZ_RANKS_7D 2027-01-02参照（高BAN・高勝率・TOP10/20）
  const mz = (BZ_RANKS_7D && BZ_RANKS_7D.ranks && BZ_RANKS_7D.ranks.masters) ? BZ_RANKS_7D.ranks.masters.rows : {};
  const mzKeys = Object.keys(mz).filter(k => rankByK[k] != null);
  const mzWrArr = mzKeys.map(k => mz[k][2]);
  const mzBanKeys = mzKeys.filter(k => mz[k][4] != null && isFinite(mz[k][4]));
  const mzTop10Ban = mzBanKeys.slice().sort((a, b) => mz[b][4] - mz[a][4]).slice(0, 10);
  const mzTop10Wr = mzKeys.filter(k => mz[k][5] >= 5000).sort((a, b) => mz[b][2] - mz[a][2]).slice(0, 10);
  const mzTop20Wr = mzKeys.filter(k => mz[k][5] >= 5000).sort((a, b) => mz[b][2] - mz[a][2]).slice(0, 20);
  const bzBanInTop20 = mzTop10Ban.filter(k => ovTop20.includes(k)).length;
  const bzWrInTop20 = mzTop10Wr.filter(k => ovTop20.includes(k)).length;
  const bzWrRho = spearman(mzKeys.map(k => exactByK[k]), mzWrArr);
  const bzBanRho = spearman(mzBanKeys.map(k => exactByK[k]), mzBanKeys.map(k => mz[k][4]));
  const bzSanitizedAnomalies = Object.keys(BZ_RANKS_7D.ranks).reduce((sum, rk) => {
    const rows = BZ_RANKS_7D.ranks[rk].rows;
    return sum + Object.keys(rows).filter(k => rows[k][4] === null && rows[k][3] <= 0.5).length;
  }, 0);
  const bzResidualAnomalies = Object.keys(BZ_RANKS_7D.ranks).reduce((sum, rk) => {
    const rows = BZ_RANKS_7D.ranks[rk].rows;
    return sum + Object.keys(rows).filter(k => rows[k][4] != null && Math.abs(rows[k][4] - rows[k][2]) < 0.001 && rows[k][3] <= 0.5).length;
  }, 0);

  // 5. 大きな外れキャラ TOP10（現行順位 vs YT統合順位）
  const outliers = ytKeys.map(k => ({
    k, jp: jpOf(k),
    curRank: rankByK[k], curScore: scoreByK[k],
    ytRank: ytRankMap[k], ytN: ytRankAvg[k].length,
    diff: rankByK[k] - ytRankMap[k],
    absDiff: Math.abs(rankByK[k] - ytRankMap[k]),
    mWr: mz[k] ? mz[k][2] : null,
    mBan: mz[k] ? mz[k][4] : null
  })).sort((a, b) => b.absDiff - a.absDiff).slice(0, 10);

  // 5. 急上昇候補（総合→モード、モード→固定マップ）。マップ値は実測と誤認させない。
  const sixModes = Object.keys(MODES).filter(mode => mode !== "all");
  const modeRankMaps = {}, modeJumps = [], mapJumps = [], mapUnscored = [];
  sixModes.forEach(mode => {
    const list = rankedList("all", mode).filter(r => !(r.s && r.s.holdRanked) && r.s && r.s.total != null);
    const ranks = {}; list.forEach((r, i) => { ranks[r.e.k] = i + 1; });
    modeRankMaps[mode] = ranks;
    Object.keys(ranks).forEach(k => {
      if (rankByK[k] == null) return;
      const jump = rankByK[k] - ranks[k];
      if (jump < 20) return;
      const l = BZ_HIGH_7D.leg[mode].r[k], m = BZ_HIGH_7D.mas[mode].r[k];
      modeJumps.push({ mode, k, jp: jpOf(k), overallRank: rankByK[k], modeRank: ranks[k], jump,
        decidedBattles: (l ? l[3] : 0) + (m ? m[3] : 0), confidence: confOf(k, "mode:" + mode).score == null ? "未算定" : confOf(k, "mode:" + mode).lvl });
    });
  });
  Object.keys(MAP_DATA.maps).forEach(mapKey => {
    const M = MAP_DATA.maps[mapKey], mode = M.mode;
    if (!M || M.scope !== "ranked" || !modeRankMaps[mode]) return;
    const stats = mapStatsOf(mapKey), allRows = mapRankedList(mapKey);
    const missing = allRows.filter(r => !r.ms || r.ms.score == null || !Number.isFinite(r.ms.score));
    if (missing.length) mapUnscored.push({ map: M.jp || mapKey, mapKey, brawlers: missing.map(r => r.e.jp || r.e.k) });
    const list = allRows.filter(r => r.ms && Number.isFinite(r.ms.score));
    const ranks = {}; list.forEach((r, i) => { ranks[r.e.k] = i + 1; });
    Object.keys(ranks).forEach(k => {
      const modeRank = modeRankMaps[mode][k];
      if (modeRank == null) return;
      const jump = modeRank - ranks[k];
      if (jump < 20) return;
      const row = stats[k] || {};
      mapJumps.push({ mapKey, map: M.jp || mapKey, mode, k, jp: jpOf(k), modeRank, mapRank: ranks[k], jump,
        dataStatus: M.data_status || "", mapSampleN: row.nRec == null ? null : row.nRec, confidence: row.conf || null });
    });
  });
  modeJumps.sort((a, b) => b.jump - a.jump || a.jp.localeCompare(b.jp, "ja"));
  mapJumps.sort((a, b) => b.jump - a.jump || a.map.localeCompare(b.map, "ja"));

  // 6. バイアス V2 チェック（総合3v3のみ）
  const bv = biasV2Index();
  const bvSummary = {
    protectedStrongBan: Object.keys(bv).filter(k => bv[k].realBanProt && bv[k].mBan >= 20).map(k => ({ k, jp: jpOf(k), mBan: bv[k].mBan, adj: bv[k].delta })),
    hateBanSuppressed: Object.keys(bv).filter(k => bv[k].hateBan).map(k => ({ k, jp: jpOf(k), adj: bv[k].hateAdj, reason: bv[k].hateReason })),
    popTrapSuppressed: Object.keys(bv).filter(k => bv[k].popTrap).map(k => ({ k, jp: jpOf(k), adj: bv[k].popAdj, reason: bv[k].popReason }))
  };
  // 7. 確度◎/○/△分布
  const confAll = { "◎": 0, "○": 0, "△": 0 };
  let soloModelOnlyCount = 0;
  let soloUnscoredCount = 0;
  ROSTER.forEach(e => {
    confAll[confOf(e.k, "all").lvl]++;
    const c = confOf(e.k, "solo");
    const m = soloEstimateModel().byK[e.k];
    if (c && c.modelOnly) soloModelOnlyCount++;
    if (!m || !Number.isFinite(m.scores.all.total)) soloUnscoredCount++;
  });
  const soloEstimate = soloEstimateModel();
  const soloRankAudit = Object.keys(SOLO_MODEL_ESTIMATE_WEIGHTS).map(mode => {
    const rows = soloEstimate.rows;
    const ranks = rows.map(r => r.scores[mode] && r.scores[mode].rank).sort((a, b) => a - b);
    return { mode, rows: rows.length, fullPermutation: ranks.length === ROSTER.length && ranks.every((rank, i) => rank === i + 1),
      finiteScores: rows.every(r => Number.isFinite(r.scores[mode].total) && Number.isFinite(r.scores[mode].exact)) };
  });
  const mapEstimateAudit = (() => {
    let scored = 0, estimated = 0, existingScored = 0, invalid = 0;
    const rankedMaps = Object.keys(MAP_DATA.maps).filter(k => MAP_DATA.maps[k] && MAP_DATA.maps[k].scope === "ranked");
    rankedMaps.forEach(k => mapRankedList(k).forEach(r => {
      if (!r.ms || !Number.isFinite(r.ms.score)) { invalid++; return; }
      scored++;
      if (r.ms.estimateOnly) estimated++; else existingScored++;
    }));
    return { rankedMaps: rankedMaps.length, rows: scored, estimated, existingScored, invalid };
  })();

  // 8. ビルド監査（低採用ギア<20%残存・rey・Buffie）
  const lowGears = [];
  Object.keys(BUILDS).forEach(k => {
    const b = BUILDS[k];
    if (!b || b.miss) return;
    (b.gr || []).forEach(g => {
      if (g[1] != null && g[1] < 20) lowGears.push({ k, jp: jpOf(k), gear: g[0], pct: g[1] });
    });
  });
  const buffieYes = Object.keys(BUILDS).filter(k => BUILDS[k].bf === 1).length;
  const buffieNo = Object.keys(BUILDS).filter(k => BUILDS[k].bf === 0).length;
  const reyBuild = buildSummaryObj("rey");

  return {
    rosterCount: ROSTER.length,
    heldKs,
    top12: liveOv.slice(0, 12).map((r, i) => ({ rank: i + 1, k: r.e.k, jp: r.e.jp, score: r.s.total, conf: confOf(r.e.k, "all").lvl })),
    ytCorrs,
    ytAvgRho: ytAvgRho != null ? Number(ytAvgRho.toFixed(4)) : null,
    top10HitYT, top20HitYT,
    bzBanInTop20, bzWrInTop20,
    bzWrRho: bzWrRho != null ? Number(bzWrRho.toFixed(4)) : null,
    bzBanRho: bzBanRho != null ? Number(bzBanRho.toFixed(4)) : null,
    mzTop10Ban: mzTop10Ban.map(k => ({ k, jp: jpOf(k), ban: mz[k][4], wr: mz[k][2], curRank: rankByK[k] })),
    bzSanitizedAnomalies, bzResidualAnomalies,
    outliers,
    modeJumpCount: modeJumps.length, modeTopJumps: modeJumps.slice(0, 12),
    mapJumpCount: mapJumps.length, mapTopJumps: mapJumps.slice(0, 12), mapUnscored,
    bvSummary,
    soloModelOnlyCount, soloUnscoredCount, soloRankAudit, mapEstimateAudit,
    confAll,
    mapUnscoredCount: mapUnscored.reduce((n, x) => n + x.brawlers.length, 0),
    lowGears, buffieYes, buffieNo,
    reyBuild: { sp: reyBuild.sp && reyBuild.sp[0], gd: reyBuild.gd && reyBuild.gd[0], bf: reyBuild.bf },
    sourceAuditCounts: SOURCE_AUDIT.reduce((a, s) => { a[s.status] = (a[s.status] || 0) + 1; return a; }, {}),
    mapTerrainCount: Object.keys(MAP_TERRAIN).length,
    mapDataCount: Object.keys(MAP_DATA.maps).length,
    mapScopeCounts: Object.values(MAP_DATA.maps).reduce((a, m) => { const scope = m && m.scope || "missing"; a[scope] = (a[scope] || 0) + 1; return a; }, {}),
    displayOnlyMapKeys: Object.keys(MAP_DATA.maps).filter(k => MAP_DATA.maps[k] && MAP_DATA.maps[k].scope === "rotation-only" && !MAP_TERRAIN[k] && mapRankedList(k).length === 0),
    brawlhubAudit: (() => {
      const matchups = BRAWLHUB_MATCHUPS_20270101 || {};
      const stats = BRAWLHUB_CHARACTER_STATS_20270101 || {};
      const meta = BRAWLHUB_CHARACTER_SOURCE_META_20270101 || {};
      const keys = Object.keys(matchups);
      const updateStates = Object.values(meta).reduce((a, m) => { const state = m && m.updateDateState || "missing"; a[state] = (a[state] || 0) + 1; return a; }, {});
      const invalidProfiles = keys.filter(k => !stats[k] || !meta[k] || !Array.isArray(matchups[k]) || matchups[k].length !== 10 || !Array.isArray(stats[k].modes) || stats[k].modes.length !== 6 || !Array.isArray(stats[k].maps) || stats[k].maps.length !== 6 || [...(matchups[k] || []), ...(stats[k] ? [...(stats[k].modes || []), ...(stats[k].maps || [])] : [])].some(row => !Array.isArray(row) || !row[0] || !Number.isFinite(row[1]) || row[1] < 0 || row[1] > 100 || !Number.isInteger(row[2]) || row[2] <= 0));
      return { profiles: keys.length, matchupRows: keys.reduce((n, k) => n + ((matchups[k] || []).length), 0), modeRows: keys.reduce((n, k) => n + ((stats[k] && stats[k].modes || []).length), 0), mapRows: keys.reduce((n, k) => n + ((stats[k] && stats[k].maps || []).length), 0), metadataProfiles: Object.keys(meta).length, rankBandsKnown: keys.filter(k => meta[k] && String(meta[k].rankScope || "").trim()).length, updateStates, invalidProfiles: invalidProfiles.length };
    })(),
    bzHighAudit: (() => {
      const modes = ["brawl_ball", "gem_grab", "heist", "bounty", "hot_zone", "knockout"];
      return ["leg", "mas"].map(band => {
        const data = BZ_HIGH_7D[band] || {};
        const invalidRows = [];
        modes.forEach(mode => Object.entries((data[mode] && data[mode].r) || {}).forEach(([k, row]) => {
          if (!Array.isArray(row) || row.length !== 5 || !row.slice(0, 3).every(v => Number.isFinite(v) && v >= 0 && v <= 100) || !Number.isFinite(row[3]) || row[3] < 20 || !Number.isFinite(row[4]) || row[4] < 0 || row[4] > 10) invalidRows.push(mode + ":" + k);
        }));
        return {
          band, overviewBattles: data.all && data.all.b,
          modeCount: modes.filter(mode => data[mode] && data[mode].r).length,
          modeBattles: Object.fromEntries(modes.map(mode => [mode, data[mode] && data[mode].b])),
          rowCounts: Object.fromEntries(modes.map(mode => [mode, Object.keys((data[mode] && data[mode].r) || {}).length])),
          invalidRows
        };
      });
    })()
  };
})()`, sandbox);

const mpLine = html.split("\n").find(l => l.startsWith("const MY_PROFILE"));
const mpHash = crypto.createHash("sha256").update(mpLine, "utf8").digest("hex");

console.log("=== ブロスタ分析サイト 自動採点ベンチマーク (2027-01-02 JST) ===");
console.log(`ロード＆初回描画時間: ${loadMs} ms`);
console.log(`対象キャラ数: ${report.rosterCount}（総合の算定保留: ${report.heldKs.join(", ") || "なし"}）`);
console.log(`ソロ：モデル推定 ${report.rosterCount - report.soloUnscoredCount}/${report.rosterCount}体（実測順位ではない）。独立精度ベンチマークは未実施。`);
console.log(`MAP_DATA: ${report.mapDataCount} (Ranked ${report.mapScopeCounts.ranked || 0} / rotation ${report.mapScopeCounts.rotation || 0} / rotation-only ${report.mapScopeCounts["rotation-only"] || 0}) / MAP_TERRAIN: ${report.mapTerrainCount} / 表示専用・順位未対応: ${report.displayOnlyMapKeys.join(", ") || "なし"}`);
console.log(`BrawlHub個別ページ参照（採点には不使用）: ${JSON.stringify(report.brawlhubAudit)}`);
console.log(`MY_PROFILE SHA-256: ${mpHash}`);
console.log(`情報元監査件数:`, JSON.stringify(report.sourceAuditCounts));
console.log("最新 BZ_HIGH_7D (overview / 6モード母数・採用行数):", JSON.stringify(report.bzHighAudit));
console.log("\n[1] 総合 TOP12:");
console.log(" ", report.top12.map(x => `${x.rank}.${x.jp}(${x.score},${x.conf})`).join("  "));

console.log("\n[2] プロYT相関 (Spearman ρ):");
Object.entries(report.ytCorrs).forEach(([cid, v]) => {
  console.log(`  - ${cid}: ρ=${v.rho} (n=${v.n})`);
});
console.log(`  => YT統合平均相関: ρ=${report.ytAvgRho} | TOP10一致: ${report.top10HitYT}/10 | TOP20一致: ${report.top20HitYT}/20`);

console.log("\n[3] BZ_RANKS_7D (2027-01-02参照スナップショット) 照合:");
console.log(`  => 勝率相関: ρ=${report.bzWrRho} | BAN相関: ρ=${report.bzBanRho}`);
console.log(`  => 高BAN TOP10 のうち現行TOP20入り: ${report.bzBanInTop20}/10`);
console.log(`  => 高勝率(n>=5000) TOP10 のうち現行TOP20入り: ${report.bzWrInTop20}/10`);
console.log(`  => 異常値サニタイズ済(null): ${report.bzSanitizedAnomalies} / 残存異常値: ${report.bzResidualAnomalies}`);
console.log("  Masters 高BAN TOP10:", report.mzTop10Ban.map(x => `${x.jp}(BAN${x.ban}%/勝${x.wr}%→${x.curRank}位)`).join(", "));

console.log("\n[3b] 総合→モード・モード→固定マップ 急上昇候補（20位以上）:");
console.log(`  総合→モード候補=${report.modeJumpCount}`, report.modeTopJumps.map(x => `${x.jp}/${x.mode} ${x.overallRank}→${x.modeRank}(+${x.jump}, ${x.decidedBattles}判定戦, 確度${x.confidence})`).join(" / ") || "なし");
console.log(`  モード→固定マップ候補=${report.mapJumpCount}`, report.mapTopJumps.map(x => `${x.jp}/${x.map} ${x.modeRank}→${x.mapRank}(+${x.jump}, mapN=${x.mapSampleN ?? "未計測"}, ${x.dataStatus || "status未記載"})`).join(" / ") || "なし");
console.log("  マップ行はMapStatsの出典/サンプル状態を併記。mapN未計測はモード土台＋地形の推定として扱う。");
console.log(`  固定マップ行監査: ${JSON.stringify(report.mapEstimateAudit)}（estimateOnlyをモデル推定、その他を既存スコア行として区別）`);
console.log("  固定マップの未採点キャラ行:", JSON.stringify(report.mapUnscored));
console.log(`  未採点キャラ行合計: ${report.mapUnscoredCount}件（該当マップ${report.mapUnscored.length}/24。上記にマップ名とキャラ名を列挙）`);

console.log("\n[4] 大きな外れキャラ TOP10 (現行順位 - YT統合順位):");
report.outliers.forEach(o => {
  console.log(`  ${o.jp}(${o.k}): 現行${o.curRank}位(${o.curScore}) vs YT統合${o.ytRank}位(n=${o.ytN}) [差=${o.diff > 0 ? "+" : ""}${o.diff}] M勝${o.mWr ?? "—"}%/BAN${o.mBan ?? "—"}%`);
});

console.log("\n[5] バイアス V2 点検（3v3）:");
console.log(`  強BAN保護 (${report.bvSummary.protectedStrongBan.length}体):`, report.bvSummary.protectedStrongBan.map(x => `${x.jp}(${x.mBan}%,adj=${x.adj})`).join(", ") || "なし");
console.log(`  嫌われBAN抑制 (${report.bvSummary.hateBanSuppressed.length}体):`, report.bvSummary.hateBanSuppressed.map(x => `${x.jp}(${x.adj})`).join(", ") || "なし");
console.log(`  人気罠抑制 (${report.bvSummary.popTrapSuppressed.length}体):`, report.bvSummary.popTrapSuppressed.map(x => `${x.jp}(${x.adj})`).join(", ") || "なし");

console.log(`\n[6] ソロ：モデル推定順位 ${report.rosterCount - report.soloUnscoredCount}/${report.rosterCount}体、未採点${report.soloUnscoredCount}体、モデルのみ確度△ ${report.soloModelOnlyCount}体`);
console.log(`  全/Top4/1位狙い順位監査: ${JSON.stringify(report.soloRankAudit)}。高ランク総合v4＋CHAR_TRAITSのみを直接使用。全帯/帯不明Solo統計は不使用。上位帯3v3統計は総合v4経由で間接反映。`);

console.log("\n[7] 確度 ◎/○/△ 分布:");
console.log(`  総合: ◎${report.confAll["◎"]} / ○${report.confAll["○"]} / △${report.confAll["△"]}`);
console.log(`  ソロ：モデル確度△ ${report.soloModelOnlyCount}体（校正済み確率ではない。独立検証なし）`);

console.log("\n[8] ビルド監査:");
console.log(`  低採用ギア(<20%)残存: ${report.lowGears.length}件`, report.lowGears.slice(0, 10));
console.log(`  Buffie明記: 実装済(bf=1)=${report.buffieYes}体 / 未実装(bf=0)=${report.buffieNo}体`);
console.log(`  レイ修正後:`, JSON.stringify(report.reyBuild));

// 異常があれば終了コード1（CI用途にも利用可）
const fails = [];
if (report.bzResidualAnomalies > 0) fails.push(`BZ残存異常値 ${report.bzResidualAnomalies}件`);
if (report.bzHighAudit.some(x => x.modeCount !== 6 || Object.values(x.rowCounts).some(n => !(n > 0)) || x.invalidRows.length)) fails.push("BZ_HIGH_7Dの6モード欠落・空データ・異常行");
if (report.lowGears.length > 0) fails.push(`低採用ギア(<20%)残存 ${report.lowGears.length}件`);
if (report.mapDataCount !== 61) fails.push(`MAP_DATA件数=${report.mapDataCount} (期待61)`);
if (report.mapScopeCounts.ranked !== 24 || report.mapScopeCounts.rotation !== 19 || report.mapScopeCounts["rotation-only"] !== 18) fails.push(`MAP_DATA scope件数不一致: ${JSON.stringify(report.mapScopeCounts)} (期待: Ranked24/rotation19/rotation-only18)`);
if (report.mapTerrainCount !== 46) fails.push(`MAP_TERRAIN件数=${report.mapTerrainCount} (期待46個の採点対応マップ)`);
if (JSON.stringify(report.displayOnlyMapKeys) !== JSON.stringify(["wipeout:palette_hangout", "brawl_hockey:arabesque", "brawl_arena:silver_highlands", "wipeout_5v5:big_battle_basin", "duels:warriors_way", "solo:15000950", "brawl_ball:in_demand", "gem_grab:hard_rock_mine_live", "knockout:out_in_the_open_live", "brawl_hockey:nullscapes", "basket_brawl:triple_double", "knockout_5v5:the_emptiness_machine", "duo_showdown:feast_or_famine", "trio_showdown:feast_or_famine"])) fails.push(`表示専用マップの識別不一致: ${JSON.stringify(report.displayOnlyMapKeys)} (期待: 既存6＋現在イベント8)`);
if (report.brawlhubAudit.profiles !== 111 || report.brawlhubAudit.metadataProfiles !== 111 || report.brawlhubAudit.matchupRows !== 1110 || report.brawlhubAudit.modeRows !== 666 || report.brawlhubAudit.mapRows !== 666 || report.brawlhubAudit.rankBandsKnown !== 0 || report.brawlhubAudit.invalidProfiles !== 0 || report.brawlhubAudit.updateStates["different-day-year-missing"] !== 7 || report.brawlhubAudit.updateStates["same-day-year-missing"] !== 19 || report.brawlhubAudit.updateStates["unknown-or-blank"] !== 85) fails.push(`BrawlHub参照データの件数/日付ゲート不一致: ${JSON.stringify(report.brawlhubAudit)}`);
if (report.soloUnscoredCount !== 0 || report.soloModelOnlyCount !== report.rosterCount || report.soloRankAudit.some(x => x.rows !== report.rosterCount || !x.fullPermutation || !x.finiteScores)) fails.push("Soloモデル順位が全キャラ完全順位/有限値ではない");
if (report.mapEstimateAudit.rankedMaps !== 24 || report.mapEstimateAudit.rows !== 24 * report.rosterCount || report.mapEstimateAudit.invalid !== 0 || report.mapUnscoredCount !== 0) fails.push(`固定Ranked map score coverage不一致: ${JSON.stringify(report.mapEstimateAudit)}`);
if (fails.length) {
  console.error("\n[WARN/FAIL]", fails.join(" / "));
  process.exitCode = 1;
} else {
  console.log(`\n[PASS] 構文・プロフィール・データ構造・異常値ゲート通過。固定24マップ ${report.mapEstimateAudit.rows}行を採点、未採点${report.mapUnscoredCount}。ソロは全${report.rosterCount}体のモデル順位を生成。独立した正解ラベル検証は未実施です。`);
}
