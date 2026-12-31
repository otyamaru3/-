# Season 52 Ranked source snapshot (v5 candidate)

Fetched through public page extraction: 2027-01-01 00:42 JST.

## BrawlZone current pool / all-rank reference

- Source: https://brawlzone.net/ranked
- Page title: Ranked maps · Season 52; page states as of 31 Dec 2026; 3,119,371 Ranked battles sampled 60 minutes ago; 24/24 maps had a pick.
- Scope: competitive Ranked aggregate; map totals are not rank-specific and must remain reference-only, never used as main score or high-rank recommendation. Each map reports 109 brawlers seen.
- Rows below are map battle counts only; no interpretation of tier-specific values or unsampled lists. The map details page is the canonical live link.

| Mode | Map | Map total Ranked battles | brawlers seen | detail URL |
|---|---|---:|---:|---|
| エメラルドハント | Double Swoosh | 128,870 | 109 | https://brawlzone.net/maps/gem-grab/double-swoosh |
| エメラルドハント | Gem Fort | 129,724 | 109 | https://brawlzone.net/maps/gem-grab/gem-fort |
| エメラルドハント | Hard Rock Mine | 129,046 | 109 | https://brawlzone.net/maps/gem-grab/hard-rock-mine |
| エメラルドハント | Undermine | 129,519 | 109 | https://brawlzone.net/maps/gem-grab/undermine |
| 強奪 | Bridge Too Far | 127,885 | 109 | https://brawlzone.net/maps/heist/bridge-too-far |
| 強奪 | Hot Potato | 129,390 | 109 | https://brawlzone.net/maps/heist/hot-potato |
| 強奪 | Kaboom Canyon | 125,550 | 109 | https://brawlzone.net/maps/heist/kaboom-canyon |
| 強奪 | Safe Zone | 126,819 | 109 | https://brawlzone.net/maps/heist/safe-zone |
| 賞金稼ぎ | Dry Season | 133,382 | 109 | https://brawlzone.net/maps/bounty/dry-season |
| 賞金稼ぎ | Hideout | 134,119 | 109 | https://brawlzone.net/maps/bounty/hideout |
| 賞金稼ぎ | Layer Cake | 131,811 | 109 | https://brawlzone.net/maps/bounty/layer-cake |
| 賞金稼ぎ | Shooting Star | 134,222 | 109 | https://brawlzone.net/maps/bounty/shooting-star |
| ブロストライカー | Center Stage | 129,597 | 109 | https://brawlzone.net/maps/brawl-ball/center-stage |
| ブロストライカー | Pinball Dreams | 126,761 | 109 | https://brawlzone.net/maps/brawl-ball/pinball-dreams |
| ブロストライカー | Sneaky Fields | 130,185 | 109 | https://brawlzone.net/maps/brawl-ball/sneaky-fields |
| ブロストライカー | Triple Dribble | 129,921 | 109 | https://brawlzone.net/maps/brawl-ball/triple-dribble |
| ホットゾーン | Dueling Beetles | 125,825 | 109 | https://brawlzone.net/maps/hot-zone/dueling-beetles |
| ホットゾーン | Open Business | 125,517 | 109 | https://brawlzone.net/maps/hot-zone/open-business |
| ホットゾーン | Parallel Plays | 122,714 | 109 | https://brawlzone.net/maps/hot-zone/parallel-plays |
| ホットゾーン | Ring of Fire | 125,856 | 109 | https://brawlzone.net/maps/hot-zone/ring-of-fire |
| ノックアウト | Belle's Rock | 134,716 | 109 | https://brawlzone.net/maps/knockout/belles-rock |
| ノックアウト | Flaring Phoenix | 134,812 | 109 | https://brawlzone.net/maps/knockout/flaring-phoenix |
| ノックアウト | New Horizons | 136,255 | 109 | https://brawlzone.net/maps/knockout/new-horizons |
| ノックアウト | Out in the Open | 136,875 | 109 | https://brawlzone.net/maps/knockout/out-in-the-open |

## BrawlTime Ninja caveat

- Source: https://brawltime.ninja/tier-list/ranked
- Page labels the global view “Updated Dec 29” and “Based on 33M battles”, with filter “Ranked Legendary+”. It describes map values as “win rate advantage”; per-map period, sample counts, rank classification method, and per-card update time are not shown in the retrieved content.
- Its live map figures differ from the saved 2026-12-31 snapshot (examples: Dry Season top values and Gem Fort changed), so the previous 24-map numeric snapshot must not be shown as current or used in scoring. For v5, retain only a direct source link and methodology caveat; leave cached BrawlTime numbers hidden.

## BrawlZone rank×map sample (Gem Fort)

- Source: https://brawlzone.net/maps/gem-grab/gem-fort
- Retrieved 2027-01-01 00:43 JST. Page: 129,724 sampled Ranked battles, 109 brawlers; aggregate top values are rank-mixed. Four rank-specific top-fives (Diamond and below, Mythic, Legendary, Masters to Pro) are displayed, but individual rank×brawler n / exact observation window / update timestamp are not.
- Keep rank-specific percentages as reference only; never treat aggregate n as a per-rank or per-brawler n.

## Fresh BrawlZone rank×mode references — fetched 2027-01-01 07:15 JST

- Sources: 12 direct BrawlZone pages (6 Ranked modes × Legendary and Masters-to-Pro); each page states a trailing 7-day window, as-of date, page-level battle total, and how long before retrieval it was sampled. The page’s 0–10 meta score is built from adjusted win rate and log-scaled pick rate, calibrated within that rank×mode list; it is **not comparable across lists**. Each brawler row has its own decided-battle count and requires at least 20 decided battles. Brawler n is not the page total.
- These are Ranked 3v3 mode tables, not fixed-map evidence and not Solo Showdown. Do not interpret page-level aggregate battles as per-brawler samples. Full parsed rows are archived in `bz-rank-mode-v5.json` for repeatable review.

| Rank | Mode | Page battles (7d) | Brawlers rated | Top 3 source meta score (individual decided n) | As of / sampled | Source |
|---|---|---:|---:|---|---|---|
| レジェンド | ブロストライカー | 499,830 | 108 | EL PRIMO 9.0（10,553 decided）; EMZ 8.3（19,921 decided）; HANK 8.3（3,576 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/brawl-ball |
| レジェンド | エメラルドハント | 495,006 | 109 | BOLT 8.6（1,597 decided）; BO 8.2（19,492 decided）; MR. P 8.2（6,936 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/gem-grab |
| レジェンド | 強奪 | 491,700 | 108 | CHUCK 9.3（15,558 decided）; NORI 8.7（22,921 decided）; MELODIE 8.4（31,458 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/heist |
| レジェンド | 賞金稼ぎ | 509,850 | 109 | MR. P 9.2（19,245 decided）; BOLT 8.9（2,803 decided）; SURGE 7.4（15,272 decided） | 31 December 2026 / sampled 58 minutes ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/bounty |
| レジェンド | ノックアウト | 529,746 | 109 | MR. P 9.2（22,017 decided）; EDGAR 8.0（17,112 decided）; BOLT 7.5（1,384 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/knockout |
| レジェンド | ホットゾーン | 444,804 | 109 | CHUCK 9.8（15,291 decided）; BO 9.1（19,314 decided）; HANK 8.9（5,022 decided） | 31 December 2026 / sampled 14 seconds ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/legendary/hot-zone |
| マスター〜プロ | ブロストライカー | 199,572 | 101 | EL PRIMO 8.8（5,354 decided）; HANK 8.7（2,564 decided）; CHARLIE 8.6（645 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/brawl-ball |
| マスター〜プロ | エメラルドハント | 202,908 | 102 | BOLT 8.8（1,066 decided）; CHARLIE 8.7（833 decided）; SHELLY 7.8（807 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/gem-grab |
| マスター〜プロ | 強奪 | 199,980 | 95 | CHUCK 9.2（6,396 decided）; BOLT 8.3（631 decided）; NORI 8.2（8,993 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/heist |
| マスター〜プロ | 賞金稼ぎ | 207,456 | 108 | BOLT 9.0（1,574 decided）; BEA 8.8（1,201 decided）; SURGE 8.2（8,319 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/bounty |
| マスター〜プロ | ノックアウト | 214,158 | 104 | BEA 8.3（819 decided）; BOLT 7.7（1,098 decided）; EDGAR 7.7（7,137 decided） | 31 December 2026 / sampled 1 hour ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/knockout |
| マスター〜プロ | ホットゾーン | 192,066 | 104 | CHUCK 9.9（8,550 decided）; HANK 9.2（3,393 decided）; CHARLIE 8.5（642 decided） | 31 December 2026 / sampled 55 minutes ago before retrieval | https://brawlzone.net/tier-list/ranked/rank/masters/hot-zone |

## BrawlZone rank×overall pages — checked 2027-01-01 07:31–07:33 JST

- Each page labels Season 52, as of 31 December 2026, last 7 days, 109 rated, and minimum 20 decided battles per rated brawler. Source meta score combines adjusted win rate and log-scaled pick rate and is calibrated within each list; do not compare numeric scores between lists. Page-level total is not per-brawler n.
- Diamond and below: 575,004 sampled battles; top Bo 9.3 (16,956 decided), Bibi 9.1 (14,151), Mr. P 8.9 (3,336). https://brawlzone.net/tier-list/ranked/rank/diamond . Low-rank values are reference only.
- Mythic (Japanese game label エリート): page snapshots differed between fetches. Initial 1,484,622 total, next 1,507,098 total; second snapshot top Mr. P 9.5 (26,577), Bo 9.3 (53,137), Chuck 8.4 (9,317). Do not blend the two snapshots. https://brawlzone.net/tier-list/ranked/rank/mythic
- Legendary: 2,964,024 total; Chuck 9.3 (34,851), Mr. P 8.6 (57,595), Bolt 8.4 (7,252). https://brawlzone.net/tier-list/ranked/rank/legendary
- Masters to Pro: 1,198,290 total; Chuck 9.1 (17,039), Bolt 8.7 (5,413), Hank 8.3 (7,579). Per-brawler n confirmed from each row's title/description in the source page. https://brawlzone.net/tier-list/ranked/rank/masters
- The rank×mode source snapshot above comes from an earlier retrieval (07:15); the rank×overall pages and rank×mode pages are separately sampled, and their displayed totals must not be summed. Different fetches of the same URL may yield different page snapshots, so preserve each observed set coherently.
