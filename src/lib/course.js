// Course builder (2차): GenRank question consensus + national rankings + OpenStreetMap
// coordinates + Haversine shortest route + weekend weather + free-form conditions
// (hub radius, length, indoor / walk / cafe2 toggles, pin, per-stop swap, URL restore).
import { haversineKm, pathKm, round1, round2, legInfo } from "./geo.js";
import {
  THEMES, THEME_ORDER, TIME_SLOTS, TIMES_BY_COUNT, REGION_META, CATEGORY_META,
  HERITAGE_ROLES, HERITAGE_PLANS, ROLE_CODES, CODE_TO_ROLE, SECOND_CAFE_LABEL, shortId, getHub,
} from "./config.js";

export const GR_BASE = "https://www.genrank.com/ko-kr";
export const genrankQuestion = (slug) => `${GR_BASE}/q/${slug}`;
export const genrankEntity = (slug) => `${GR_BASE}/e/${slug}`;
export const genrankCategory = (key) => `${GR_BASE}/c/${key}`;

export function cleanMarkdown(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[(?:\d+(?:[,\s]+\d+)*)\]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[#*_`>|]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/gu, "")
    .replace(/\[강조 표시 (?:시작|끝)\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function findToken(text, name) {
  const core = name.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const tokens = [core, core.split(" ")[0], core.split(" ").slice(0, 2).join(" ")];
  let best = -1;
  for (const t of tokens) {
    if (!t || t.length < 2) continue;
    const p = text.indexOf(t);
    if (p >= 0 && (best < 0 || p < best)) best = p;
  }
  return best;
}

export function evidenceFromResponses(responses, name) {
  for (const r of responses || []) {
    const t = cleanMarkdown(r.text);
    if (!t) continue;
    const idx = findToken(t, name);
    if (idx < 0) continue;
    let start = Math.max(0, idx - 26);
    let end = Math.min(t.length, idx + 140);
    let seg = t.slice(start, end).trim();
    if (start > 0) {
      const tokIdx = Math.max(0, idx - start);
      const before = seg.slice(0, tokIdx);
      const m = before.match(/^(.*)(?:[.!?。]\s|\s[-·]\s|\s—\s)/);
      if (m && m[1] !== undefined) seg = before.slice(m[0].length) + seg.slice(tokIdx);
      else {
        const sp = seg.indexOf(" ");
        if (sp >= 0 && sp < 20) seg = seg.slice(sp + 1);
      }
    }
    if (end < t.length) {
      const cut = Math.max(seg.lastIndexOf(". "), seg.lastIndexOf(" · "), seg.lastIndexOf(" - "));
      if (cut > seg.length * 0.55) seg = seg.slice(0, cut + 1);
      else seg = seg.replace(/\s+\S*$/, "") + "…";
    }
    seg = seg.trim();
    if (seg.length > 150) seg = seg.slice(0, 148).trim() + "…";
    if (findToken(seg, name) >= 0) return seg;
  }
  return "";
}

function withinAdmin(display, regionSlug) {
  if (!display) return true;
  switch (regionSlug) {
    case "incheon": return display.includes("인천광역시");
    case "busan": return display.includes("부산광역시");
    case "jeju": return display.includes("제주특별자치도");
    case "daegu": return display.includes("대구광역시");
    case "daejeon": return /대전광역시|충청남도|충청북도/.test(display);
    case "gangneung": return display.includes("강릉시");
    case "gyeongju": return display.includes("경주시");
    case "jeonju": return display.includes("전주시");
    case "yeosu": return display.includes("여수시");
    case "suwon": return display.includes("수원시");
    default: return true; // seoul: radius filter only
  }
}

const INDOOR_NAME = /아쿠아리움|아쿠아플라넷|도서관|미술관|박물관|과학관|전시|아르떼|뮤지엄|시장|스카이|전망대|스타필드|롯데월드 어드벤처|온천/;
const OUTDOOR_NAME = /해변|해수욕장|공원|궁|마을|길|오름|산(?:$|\s)|못|캠핑|야영|다리|대교|유원지|랜드|월드|타워|케이블카|유적|한옥|종묘|서원|사찰|대릉원|석굴암|첨성대|고분|왕릉|능(?:$|\s)|유람선|크루즈/;

export function classifyIndoor(cand, roleDefault) {
  const name = cand.name || "";
  const cat = cand.categoryKey;
  if (cat === "places-cafes" || cat === "places-dining" || cat === "places-study-cafes") return true;
  if (cat === "places-campsites" || cat === "places-travel-beaches" || cat === "places-travel-parks") return false;
  if (cat === "places-cultural") {
    if (/(경복궁|창덕궁|덕수궁|창경궁|종묘|한옥마을|공원|유적|마을|서원|사찰|돌문화공원|후원|비원|대릉원|석굴암|첨성대|불국사|경기전|향교|동궁|월지|오릉|무열왕릉|왕릉|노적봉)/.test(name)) return false;
    return true;
  }
  if (cat === "places-travel-attractions") {
    if (INDOOR_NAME.test(name)) return true;
    if (OUTDOOR_NAME.test(name)) return false;
    return roleDefault === true;
  }
  return roleDefault === true;
}

function dedupeKey(name, regionName) {
  let k = String(name || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, "").toLowerCase();
  for (const rn of [regionName, "서울", "부산", "제주", "대구", "인천", "대전", "강릉", "경주", "전주", "여수", "수원"]) {
    if (rn && k.startsWith(rn) && k.length > rn.length + 2) k = k.slice(rn.length);
  }
  return k;
}

function samePlace(a, b) {
  const ka = a._key || a, kb = b._key || b;
  if (ka === kb) return true;
  if (ka.length >= 4 && kb.length >= 4 && (ka.includes(kb) || kb.includes(ka))) return true;
  return false;
}

function navLinks(cand, region) {
  const q = encodeURIComponent(`${cand.name} ${REGION_META[region.slug]?.name || region.name}`);
  return {
    kakao: `https://map.kakao.com/?q=${q}`,
    naver: `https://map.naver.com/p/search/${q}`,
    google: `https://www.google.com/maps/search/?api=1&query=${cand.lat.toFixed(6)},${cand.lon.toFixed(6)}`,
  };
}

function rankEvidence(categoryName, item, weekLabel) {
  const prev = item.prev;
  let delta = "";
  if (typeof prev === "number" && prev !== item.rank) {
    delta = prev > item.rank ? ` (지난주 ${prev}위 → ${prev - item.rank}계단 상승)` : ` (지난주 ${prev}위 → ${prev - item.rank}계단 하락)`;
  }
  return `GenRank.com 「${categoryName}」 ${weekLabel} 순위 ${item.rank}위 · 점수 ${Number(item.score).toFixed(1)}${delta}.`;
}

function rankCandidate(snap, region, catKey, item, weekLabel) {
  if (/여러 지점|지점 등|등\)/.test(item.name)) return null;
  const c = snap.coords[item.id];
  if (!c || typeof c.lat !== "number") return null;
  const center = { lat: region.center ? region.center[0] : REGION_META[region.slug].center[0], lon: region.center ? region.center[1] : REGION_META[region.slug].center[1] };
  const dist = haversineKm(center, c);
  if (dist > region.radiusKm) return null;
  if (c.precision === "exact" && !withinAdmin(c.display, region.slug)) return null;
  const catName = snap.categories[catKey]?.name || CATEGORY_META[catKey]?.name || catKey;
  return {
    _key: dedupeKey(item.name, region.name),
    kind: "ranking", id: item.id, slug: item.slug, name: item.name, lat: c.lat, lon: c.lon,
    precision: c.precision, coordLabel: c.label || "",
    categoryKey: catKey, categoryName: catName, questionSlug: null, questionText: null,
    rank: item.rank, rankScore: item.score, prev: item.prev,
    mentions: null, rank1: null, meanRank: null, pickModels: null, rank1Models: null,
    evidence: rankEvidence(catName, item, weekLabel),
  };
}

function questionCandidate(snap, slug, cons) {
  if (/여러 지점|지점 등|등\)/.test(cons.name)) return null;
  const q = snap.questions[slug];
  const coord = snap.coords[cons.id];
  if (!q || !coord || typeof coord.lat !== "number") return null;
  const ev = evidenceFromResponses(q.responses, cons.name);
  const fallback = `GenRank.com 「${q.text}」 질문에 AI ${q.stats.okModels}곳 중 ${cons.mentions}곳이 언급${cons.rank1 ? `, ${cons.rank1}곳이 1순위로 꼽음` : ""}.`;
  return {
    _key: dedupeKey(cons.name, ""),
    kind: "question", id: cons.id, slug: cons.slug, name: cons.name, lat: coord.lat, lon: coord.lon,
    precision: coord.precision, coordLabel: coord.label || "",
    categoryKey: q.categoryKey, categoryName: q.categoryName || CATEGORY_META[q.categoryKey]?.name || "",
    questionSlug: slug, questionText: q.text,
    rank: null, rankScore: null, prev: null,
    mentions: cons.mentions, rank1: cons.rank1, meanRank: cons.meanRank,
    pickModels: cons.pickModels, rank1Models: cons.rank1Models,
    evidence: ev || fallback,
  };
}

function rankingPool(snap, region, catKeys, weekLabel) {
  const out = [];
  const seen = new Set();
  for (const key of catKeys) {
    const rk = snap.rankings[key];
    if (!rk) continue;
    for (const item of rk.items) {
      if (seen.has(item.id)) continue;
      const cand = rankCandidate(snap, region, key, item, weekLabel);
      if (cand && !out.some((o) => samePlace(o._key, cand._key))) { seen.add(item.id); out.push(cand); }
    }
  }
  return out;
}

function questionPool(snap, qslugs, perQ = 6) {
  const lists = (qslugs || []).map((slug) => {
    const q = snap.questions[slug];
    if (!q) return [];
    return q.consensus.slice(0, perQ).map((c) => questionCandidate(snap, slug, c)).filter(Boolean);
  });
  const out = [];
  const seen = new Set();
  for (let i = 0; i < perQ; i++) {
    for (const list of lists) {
      const c = list[i];
      if (c && !seen.has(c.id) && !out.some((o) => samePlace(o._key, c._key))) { seen.add(c.id); out.push(c); }
    }
  }
  return out;
}

export function buildPools(snap, region, weekLabel) {
  const qs = region.questions || {};
  const center = { lat: region.center[0], lon: region.center[1] };
  const inRegion = (c) => {
    const cd = snap.coords[c.id];
    if (!cd) return false;
    const d = haversineKm(center, c);
    if (d > region.radiusKm) return false;
    if (cd.precision === "exact" && !withinAdmin(cd.display, region.slug)) return false;
    return true;
  };
  const nat = (slugs) => questionPool(snap, slugs, 12).filter(inRegion);
  return {
    landmark: [
      ...rankingPool(snap, region, ["places-travel-attractions", "places-travel-beaches", "places-travel-parks"], weekLabel),
      ...nat(["travel-attractions-best-general", "travel-attractions-best-general-4"]),
    ],
    family: [
      ...nat(["attractions-families-ko"]),
      ...rankingPool(snap, region, ["places-travel-beaches", "places-travel-parks", "places-travel-attractions"], weekLabel),
    ],
    culture: [
      ...rankingPool(snap, region, ["places-cultural"], weekLabel),
      ...nat(["cultural-best-general-9", "travel-attractions-best-general-2"]),
    ],
    lunch: questionPool(snap, qs.dining, 6),
    dinner: questionPool(snap, qs.dining, 6),
    cafe: questionPool(snap, qs.cafe, 6),
    study: questionPool(snap, qs.study, 6),
    camp: questionPool(snap, qs.camp, 6),
  };
}

const FALLBACKS = {
  landmark: ["family", "culture", "cafe"],
  family: ["landmark", "culture", "cafe"],
  culture: ["landmark", "family", "cafe"],
  study: ["culture", "cafe"],
  camp: ["landmark", "family", "culture"],
  lunch: ["dinner"],
  dinner: ["lunch"],
  cafe: ["lunch"],
};

export function roleCandidates(role, pools) {
  const out = [];
  const seen = new Set();
  const add = (list) => { for (const c of list || []) { if (!seen.has(c.id) && !out.some((o) => samePlace(o._key, c._key))) { seen.add(c.id); out.push(c); } } };
  add(pools[role.pool]);
  for (const fb of FALLBACKS[role.pool] || []) add(pools[fb]);
  return out;
}

/* ---------------- free-form condition options ---------------- */

export function parseCourseOpts(sp) {
  const get = (k) => (sp && typeof sp.get === "function" ? sp.get(k) : sp ? sp[k] : null);
  const cnt = parseInt(get("count"), 10);
  const count = [2, 3, 5].includes(cnt) ? cnt : 5;
  const areaRaw = String(get("area") || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const area = areaRaw || null;
  const radiusRaw = String(get("radius") || "");
  const radius = radiusRaw === "all" ? "all" : (radiusRaw === "2" || radiusRaw === "4" ? radiusRaw : (area ? "2" : "all"));
  const indoor = get("indoor") === "1";
  const walk = get("walk") === "1";
  const cafeRaw = String(get("cafe") || "");
  const cafe2 = cafeRaw === "2" || cafeRaw === "1";
  const pick = String(get("pick") || "").toLowerCase().replace(/[^0-9a-f-]/g, "") || null;
  const order = String(get("order") || "").replace(/[^0-9a-z_-]/gi, "") || null;
  return { area, radius, count, indoor, walk, cafe2, pick, order };
}

export function courseUrl(regionSlug, themeSlug, opts = {}, extra = {}) {
  const o = { ...opts, ...extra };
  const p = new URLSearchParams();
  if (o.area) { p.set("area", o.area); p.set("radius", o.radius || "2"); }
  if (o.count && Number(o.count) !== 5) p.set("count", String(o.count));
  if (o.indoor) p.set("indoor", "1");
  if (o.walk) p.set("walk", "1");
  if (o.cafe2) p.set("cafe", "2");
  if (o.pick) p.set("pick", o.pick);
  if (o.order) p.set("order", o.order);
  const qs = p.toString();
  return `/course/${regionSlug}/${themeSlug}${qs ? "?" + qs : ""}`;
}

export function orderToken(sid, role) {
  return `${sid}_${ROLE_CODES[role] || "lm"}`;
}

/* ---------------- plan roles ---------------- */

export function buildPlanRoles(theme, noFood, opts) {
  const count = opts.count || 5;
  if (noFood) {
    const names = (HERITAGE_PLANS[theme.slug] || HERITAGE_PLANS.date)[count] || HERITAGE_PLANS.date[5];
    return names.map((r, i) => ({ ...HERITAGE_ROLES[r], planIndex: i, roleCode: ROLE_CODES[r] }));
  }
  let names = (theme.plans[count] || theme.plans[5]).slice();
  if (opts.cafe2) {
    for (let i = names.length - 1; i >= 0; i--) {
      if (!["lunch", "dinner", "cafe"].includes(names[i])) { names[i] = "cafe"; break; }
    }
  }
  let seenCafe = 0;
  return names.map((roleName, i) => {
    const base = theme.roles.find((r) => r.role === roleName);
    const label = roleName === "cafe" ? (seenCafe++ === 0 ? base.label : SECOND_CAFE_LABEL) : base.label;
    return { ...base, label, planIndex: i, roleCode: ROLE_CODES[roleName] };
  });
}

export function allowedPositions(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (n === 1) out.push([0]);
    else if (i === n - 1) out.push([n - 1]);
    else if (i === 0) out.push([0, 1]);
    else if (i === 1) out.push([1, 2]);
    else out.push([Math.max(0, i - 1), i, Math.min(n - 1, i + 1)]);
  }
  return out;
}

/* ---------------- stop / swap shaping ---------------- */

function modelPicksFor(cand, snap) {
  if (!cand.questionSlug) return null;
  return (snap.questions[cand.questionSlug]?.modelPicks || []).map((mp) => ({ modelName: mp.modelName, status: mp.status, top: mp.top }));
}

function shapeStop(cand, rd, region, snap, pos, time) {
  return {
    ...cand,
    _key: cand._key,
    shortId: shortId(cand.id),
    role: rd.role,
    roleLabel: rd.label,
    planIndex: rd.planIndex,
    roleCode: rd.roleCode,
    indoor: classifyIndoor(cand, rd.indoor),
    time,
    dur: rd.dur,
    position: pos + 1,
    nav: navLinks(cand, region),
    entityUrl: genrankEntity(cand.slug),
    questionUrl: cand.questionSlug ? genrankQuestion(cand.questionSlug) : null,
    categoryUrl: cand.categoryKey ? genrankCategory(cand.categoryKey) : null,
    modelPicks: modelPicksFor(cand, snap),
  };
}

function shapeSwapItem(cand, rd, region, snap, inRadiusFlag, hub) {
  const s = shapeStop(cand, rd, region, snap, rd.planIndex, null);
  s.inRadius = inRadiusFlag;
  s.distHub = hub ? round1(haversineKm(hub, cand)) : null;
  return s;
}

/* ---------------- search ---------------- */

function searchStops(planRoles, lists, opts) {
  const n = planRoles.length;
  if (lists.some((l) => !l || !l.length)) return null;
  const shorts = lists.map((l) => l.slice(0, 4));
  const allowed = allowedPositions(n);
  const walkMode = !!opts.walk;
  const dist = (a, b) => haversineKm(a, b);
  let best = null;
  const picked = [];
  const comboCount = shorts.reduce((s, l) => s * l.length, 1);
  if (comboCount > 3000) return null;
  const evaluate = () => {
    const stops = picked.slice();
    let prefSum = 0;
    const chosenIdx = [];
    for (let i = 0; i < n; i++) {
      const idx = shorts[i].indexOf(stops[i]);
      prefSum += idx < 0 ? 0 : idx;
      chosenIdx.push(idx);
    }
    const naiveRaw = pathKm(stops.map((c, i) => ({ lat: c.lat, lon: c.lon })));
    const dm = stops.map((a) => stops.map((b) => dist(a, b)));
    let bKm = Infinity, bOrder = null;
    const order = [];
    const used = new Array(n).fill(false);
    const rec = (pos, km, overflow) => {
      if (pos === n) {
        if (km < bKm - 1e-9) { bKm = km; bOrder = order.slice(); }
        return;
      }
      for (let pi = 0; pi < n; pi++) {
        if (used[pi]) continue;
        if (!allowed[pi].includes(pos)) continue;
        used[pi] = true; order.push(pi);
        let nkm = km, nov = overflow;
        if (pos > 0) {
          const leg = dm[order[pos - 1]][pi];
          nkm += leg;
          if (walkMode && leg > 1.6) nov += (leg - 1.6);
        }
        if (nkm - 1e-9 < bKm) rec(pos + 1, nkm, nov);
        order.pop(); used[pi] = false;
      }
    };
    if (walkMode) {
      // walk cost evaluated inside recursion via custom scoring below
      let bCost = Infinity, bK = Infinity;
      const rec2 = (pos, km, ov) => {
        if (pos === n) {
          const cost = km + ov * 2.5;
          if (cost < bCost - 1e-9 || (Math.abs(cost - bCost) < 1e-9 && km < bK)) { bCost = cost; bK = km; bOrder = order.slice(); }
          return;
        }
        for (let pi = 0; pi < n; pi++) {
          if (used[pi]) continue;
          if (!allowed[pi].includes(pos)) continue;
          used[pi] = true; order.push(pi);
          let nkm = km, nov = ov;
          if (pos > 0) {
            const leg = dm[order[pos - 1]][pi];
            nkm += leg;
            if (leg > 1.6) nov += leg - 1.6;
          }
          rec2(pos + 1, nkm, nov);
          order.pop(); used[pi] = false;
        }
      };
      rec2(0, 0, 0);
      if (bOrder) bKm = bK;
    } else {
      rec(0, 0, 0);
      if (bOrder) bKm = pathKm(bOrder.map((pi) => stops[pi]));
    }
    if (!bOrder) return;
    const cost = bKm + prefSum * (walkMode ? 0.4 : 0.8);
    if (!best || cost < best.cost - 1e-9) {
      best = { stops: stops.slice(), chosenIdx, order: bOrder, km: bKm, naiveKm: naiveRaw, cost };
    }
  };
  const walk = (i) => {
    if (i === n) { evaluate(); return; }
    for (let k = 0; k < shorts[i].length; k++) {
      const c = shorts[i][k];
      if (picked.some((p) => p.id === c.id || samePlace(p._key, c._key))) continue;
      picked.push(c);
      walk(i + 1);
      picked.pop();
    }
  };
  walk(0);
  return best;
}

/* ---------------- builder ---------------- */

function candidateIndex(pools) {
  const map = new Map();
  for (const list of Object.values(pools)) {
    for (const c of list || []) {
      const sid = shortId(c.id);
      if (!map.has(sid)) map.set(sid, c);
    }
  }
  return map;
}

function lookupByPick(index, pick) {
  if (!pick) return null;
  const raw = pick.replace(/-/g, "");
  if (raw.length >= 8) {
    const sid = raw.slice(0, 8);
    if (index.has(sid)) return index.get(sid);
  }
  for (const c of index.values()) if (c.id === pick || c.id.replace(/-/g, "").startsWith(raw)) return c;
  return null;
}

function primaryCandidatesFor(rd, pools) {
  if (rd.role === "indoor") {
    const seen = new Set();
    const out = [];
    for (const c of [...(pools.culture || []), ...(pools.study || []), ...(pools.landmark || [])]) {
      if (seen.has(c.id) || out.some((o) => samePlace(o._key, c._key))) continue;
      seen.add(c.id);
      if (classifyIndoor(c, true)) out.push(c);
    }
    if (out.length) return out;
  }
  return pools[rd.pool] || [];
}

function rawCandidatesFor(rd, theme, pools) {
  if (rd.role === "indoor") {
    const seen = new Set();
    const out = [];
    for (const c of [...(pools.culture || []), ...(pools.study || []), ...(pools.landmark || [])]) {
      if (seen.has(c.id) || out.some((o) => samePlace(o._key, c._key))) continue;
      seen.add(c.id);
      if (classifyIndoor(c, true)) out.push(c);
    }
    if (out.length) return out;
  }
  return roleCandidates(rd, pools);
}

export function buildCourse(snap, regionSlug, themeSlug, ctx = {}) {
  const meta = snap.meta;
  const region = snap.regions[regionSlug];
  const theme = THEMES[themeSlug];
  if (!region || !theme) return null;
  const opts = ctx.opts || parseCourseOpts(new URLSearchParams(""));
  const weekLabel = meta.week_label;
  const regionMeta = REGION_META[regionSlug] || {};
  const pools = buildPools(snap, region, weekLabel);
  const noFood = (pools.lunch || []).length === 0 && (pools.cafe || []).length === 0;
  const planRoles = buildPlanRoles(theme, noFood, opts);
  const n = planRoles.length;
  const times = TIMES_BY_COUNT[n] || TIME_SLOTS.slice(0, n);
  const index = candidateIndex(pools);
  const pinned = opts.pick ? lookupByPick(index, opts.pick) : null;
  const hub = opts.area ? getHub(regionSlug, opts.area) : null;
  const radiusKm = hub && opts.radius !== "all" ? Number(opts.radius) : null;
  const indoorRequired = !!opts.indoor || theme.slug === "rain";
  const inRadius = (c) => {
    if (!hub || radiusKm == null) return true;
    if (c.precision === "city") return false;
    return haversineKm(hub, c) <= radiusKm;
  };

  let rawLists = planRoles.map((rd) => rawCandidatesFor(rd, theme, pools));
  let primaryLists = planRoles.map((rd) => primaryCandidatesFor(rd, pools));

  function findPinIdx() {
    if (!pinned) return -1;
    for (let i = 0; i < n; i++) {
      if ((primaryLists[i] || []).some((c) => c.id === pinned.id)) return i;
    }
    for (let i = 0; i < n; i++) {
      if (rawLists[i].some((c) => c.id === pinned.id)) return i;
    }
    return -1;
  }
  let pinIdx = findPinIdx();
  // 고정한 장소가 현재 일정 길이·카페 조건의 역할 구성에 없으면, 그 장소에 맞는 역할 하나로 슬롯을 바꿔 꼭 포함한다.
  if (pinned && pinIdx < 0) {
    const cat = pinned.categoryKey;
    const planNames = planRoles.map((r) => r.role);
    const prefs = cat === "places-cafes" ? ["cafe"]
      : cat === "places-dining" ? ["lunch", "dinner"]
      : cat === "places-study-cafes" ? ["quiet", "cafe"]
      : cat === "places-campsites" ? ["camp"]
      : cat === "places-cultural" ? ["culture", "indoor"] : ["landmark", "family", "culture"];
    const allDefs = [...theme.roles, ...Object.values(HERITAGE_ROLES)];
    let def = null;
    for (const rn of prefs) {
      if (planNames.includes(rn)) { def = planRoles.find((r) => r.role === rn); break; }
      const d = allDefs.find((x) => x.role === rn);
      if (d) { def = d; break; }
    }
    if (def) {
      // 중복 역할(예: 두 번째 카페)이 있으면 먼저 대체하고, 없으면 저녁을 제외한 뒤쪽 역할을 대체
      let ri = -1;
      for (let i = n - 1; i >= 0; i--) {
        if (planRoles.filter((r) => r.role === planRoles[i].role).length > 1) { ri = i; break; }
      }
      if (ri < 0) {
        for (let i = n - 1; i >= 0; i--) {
          if (!["lunch", "dinner"].includes(planRoles[i].role)) { ri = i; break; }
        }
      }
      if (ri < 0) ri = n - 1;
      planRoles[ri] = { ...def, planIndex: ri, roleCode: ROLE_CODES[def.role], label: def.label };
      rawLists = planRoles.map((rd) => rawCandidatesFor(rd, theme, pools));
      primaryLists = planRoles.map((rd) => primaryCandidatesFor(rd, pools));
      pinIdx = findPinIdx();
    }
  }
  const pinApplied = !!(pinned && pinIdx >= 0);

  function attempt(cfg) {
    const lists = planRoles.map((rd, i) => {
      const base = rawLists[i];
      let list;
      let roleFallback = false;
      if (cfg.radius && hub && radiusKm != null) {
        let prim = primaryLists[i];
        if (cfg.indoor) prim = prim.filter((c) => classifyIndoor(c, rd.indoor));
        const inr = prim.filter(inRadius);
        if (inr.length) list = inr;
        else {
          let wide = prim;
          if (!wide.length) {
            wide = base;
            if (cfg.indoor) wide = wide.filter((c) => classifyIndoor(c, rd.indoor));
          }
          wide = wide.slice().sort((a, b) => haversineKm(hub, a) - haversineKm(hub, b));
          list = wide;
          roleFallback = true;
        }
      } else {
        list = base;
        if (cfg.indoor) list = list.filter((c) => classifyIndoor(c, rd.indoor));
      }
      if (pinApplied) {
        if (i === pinIdx) list = [pinned];
        else list = list.filter((c) => c.id !== pinned.id && !samePlace(c._key, pinned._key));
      }
      return { list, roleFallback };
    });
    if (pinApplied) lists[pinIdx] = { list: [pinned], roleFallback: false };
    const best = searchStops(planRoles, lists.map((l) => l.list), opts);
    if (!best) return null;
    return { best, lists };
  }

  // ordered fallbacks: radius+indoor -> radius(no indoor) -> no radius(+indoor) -> none
  const cfgs = [];
  const hasRadius = !!(hub && radiusKm != null);
  cfgs.push({ radius: hasRadius, indoor: indoorRequired });
  if (indoorRequired) cfgs.push({ radius: hasRadius, indoor: false });
  if (hasRadius) cfgs.push({ radius: false, indoor: indoorRequired });
  if (hasRadius && indoorRequired) cfgs.push({ radius: false, indoor: false });
  const seenCfg = new Set();
  let winner = null, winCfg = null;
  for (const cfg of cfgs) {
    const key = `${cfg.radius}|${cfg.indoor}`;
    if (seenCfg.has(key)) continue;
    seenCfg.add(key);
    const res = attempt(cfg);
    if (res) { winner = res; winCfg = cfg; break; }
  }
  if (!winner) return null;

  const notices = [];
  if (hasRadius && !winCfg.radius) notices.push(`‘${hub.name}’ ${radiusKm}km 안에 조건에 맞는 후보가 부족해 지역 전체로 넓혔어요.`);
  if (indoorRequired && !winCfg.indoor) notices.push("실내 후보가 부족해 야외 장소를 함께 넣었어요.");

  // ---- restore ?order= (shortId_role tokens or legacy 1-0-2-4-3) ----
  let restored = null;
  let legacyIdxs = null;
  if (opts.order && /^[0-4](-[0-4]){1,4}$/.test(opts.order)) {
    legacyIdxs = opts.order.split("-").map(Number);
  } else if (opts.order) {
    const restoredTry = restoreOrder(opts.order, planRoles, index, region, snap, hub, radiusKm, inRadius);
    if (restoredTry) restored = restoredTry;
    else notices.push("주소의 order 값이 현재 조건과 맞지 않아 조건에 맞는 코스로 다시 짰어요.");
  }

  let orderedStops, comboBest = winner.best;
  if (restored) {
    orderedStops = restored.stops;
  } else {
    orderedStops = comboBest.order.map((planIdx, pos) => shapeStop(comboBest.stops[planIdx], planRoles[planIdx], region, snap, pos, times[pos]));
    if (legacyIdxs) {
      const seenL = new Set();
      const okLegacy = legacyIdxs.length === orderedStops.length && legacyIdxs.every((i) => i >= 0 && i < orderedStops.length && !seenL.has(i) && seenL.add(i));
      if (okLegacy) {
        orderedStops = legacyIdxs.map((i, pos) => ({ ...orderedStops[i], time: times[pos], position: pos + 1 }));
        restored = { stops: orderedStops };
        comboBest = null;
      }
    }
  }

  // pin notices
  if (pinned && !pinApplied) notices.push("꼭 갈 곳으로 고정한 장소는 이 조건의 코스에 넣을 수 없어 적용하지 않았어요.");
  if (pinApplied) {
    const pinStop = orderedStops.find((s) => s.id === pinned.id);
    if (indoorRequired && pinStop && !classifyIndoor(pinned, planRoles[pinIdx].indoor)) notices.push(`꼭 갈 곳으로 고정한 ‘${pinned.name}’는 실내 조건과 맞지 않아 예외로 포함했어요.`);
    if (hasRadius && winCfg.radius && pinStop && !inRadius(pinned)) notices.push(`꼭 갈 곳으로 고정한 ‘${pinned.name}’는 ${radiusKm}km 반경 밖이지만 포함했어요.`);
  }
  if (hasRadius && winCfg.radius && !restored) {
    const outside = orderedStops.filter((s) => !inRadius(s));
    if (outside.length) notices.push(`‘${hub.name}’ ${radiusKm}km 안에 후보가 없어 ${outside.map((s) => `‘${s.name}’`).join(", ")} ${outside.length}곳은 반경 밖에서 골랐어요.`);
  }
  // dedupe notices
  const uniqNotices = [...new Set(notices)];

  const legs = [];
  let totalKmRaw = 0;
  for (let i = 1; i < orderedStops.length; i++) {
    const km = haversineKm(orderedStops[i - 1], orderedStops[i]);
    totalKmRaw += km;
    const info = legInfo(km);
    legs.push({ from: i, to: i + 1, km: round2(km), mode: info.mode, label: info.label, minutes: info.minutes });
  }
  const totalKm = round1(totalKmRaw);
  let naiveRaw;
  if (restored) {
    const inPlan = [...restored.stops].sort((a, b) => a.planIndex - b.planIndex);
    naiveRaw = inPlan.length > 1 ? pathKm(inPlan) : totalKmRaw;
  } else naiveRaw = comboBest.naiveKm;
  const naiveKm = round1(naiveRaw);
  const savedKm = round1(Math.max(0, naiveRaw - totalKmRaw));
  const savedMinutes = Math.max(0, Math.round(((Math.max(0, naiveRaw - totalKmRaw)) * 1.28) / 22 * 60));
  const indoorCount = orderedStops.filter((s) => s.indoor).length;
  const outdoor = orderedStops.length - indoorCount;
  const indoorPct = orderedStops.length ? Math.round((indoorCount / orderedStops.length) * 100) : 0;

  // question-level aggregates
  const qSlugs = [...new Set(orderedStops.map((s) => s.questionSlug).filter(Boolean))];
  const uniqueCandidates = qSlugs.reduce((s, slug) => s + (snap.questions[slug]?.stats.uniqueEntities || 0), 0);
  const domainCounts = {};
  for (const slug of qSlugs) {
    for (const d of snap.questions[slug]?.stats.citedDomains || []) domainCounts[d.domain] = (domainCounts[d.domain] || 0) + d.count;
  }
  const topDomains = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d]) => d);

  const questionStops = orderedStops.filter((s) => s.kind === "question");
  const topStop = [...questionStops].sort((a, b) => (b.mentions - a.mentions) || (b.rank1 - a.rank1))[0];
  const weather = ctx.weather || null;
  const tw = weather && weather.target ? weather.target : null;

  const facts = [];
  if (topStop) {
    facts.push({
      icon: "users", label: "공통 언급 1위",
      body: `AI 6곳 중 ${topStop.mentions}곳이 공통으로 꼽은 곳은 "${topStop.name}"${topStop.rank1 ? `, 그중 ${topStop.rank1}곳이 1순위로 꼽았어요` : "이에요"}.`,
    });
  }
  if (hub) {
    const inside = radiusKm != null ? orderedStops.filter((s) => inRadius(s)).length : orderedStops.length;
    facts.push({
      icon: "pin", label: "출발 동네",
      body: radiusKm != null
        ? `‘${hub.name}’ 기준 반경 ${radiusKm}km 안에 ${inside}곳${inside < orderedStops.length ? `, 반경 밖 ${orderedStops.length - inside}곳` : ""}으로 ${orderedStops.length}곳 코스를 짰어요.`
        : `‘${hub.name}’을 출발 거점으로 두고 지역 전체에서 ${orderedStops.length}곳을 골랐어요.`,
    });
  } else {
    facts.push({
      icon: "map", label: "일정 구성",
      body: `${region.name} 반경 ${region.radiusKm}km 안에서 ${orderedStops.length}곳(${times[0]}–${endClock(times[times.length - 1], orderedStops[orderedStops.length - 1]?.dur || 60)}) 일정을 짰어요.`,
    });
  }
  facts.push({
    icon: "cloud", label: "날씨 맞춤",
    body: tw
      ? `${tw.dow} ${tw.dateLabel} ${region.name}${josa(region.name, "은", "는")} ${tw.label}, 최고 ${tw.tmax}° · 최저 ${tw.tmin}°, 강수확률 ${tw.pop}%. 이 코스는 실내 ${indoorCount}곳 · 야외 ${outdoor}곳(${indoorPct}% 실내)이에요.`
      : `이 코스는 실내 ${indoorCount}곳 · 야외 ${outdoor}곳(${indoorPct}% 실내)으로 짰어요.`,
  });
  facts.push({
    icon: "route", label: "동선 절약",
    body: savedKm > 0
      ? `GenRank 추천 순서대로 이동하면 ${naiveKm}km, Haversine 최단 동선으로 다시 이으면 ${totalKm}km. ${savedKm}km(약 ${savedMinutes}분)를 아꼈어요.`
      : `현재 순서 그대로의 이동 거리는 총 ${totalKm}km예요. ‘최단 동선으로 정렬’을 누르면 더 짧게 이을 수 있어요.`,
  });
  if (qSlugs.length) {
    facts.push({
      icon: "search", label: "후보 비교",
      body: `GenRank 질문 ${qSlugs.length}개에서 AI 6곳이 언급한 서로 다른 장소 ${uniqueCandidates}곳 중, 동선에 맞는 ${orderedStops.length}곳을 골랐어요.`,
    });
  }
  if (topDomains.length) {
    facts.push({
      icon: "link", label: "AI가 읽은 출처",
      body: `AI 6곳의 답변이 가장 많이 인용한 도메인은 ${topDomains.slice(0, 3).join(", ")} 순이었어요. 모든 원문은 GenRank.com에서 확인할 수 있어요.`,
    });
  }

  const sources = qSlugs.map((slug) => ({ slug, text: snap.questions[slug].text, url: genrankQuestion(slug), categoryKey: snap.questions[slug].categoryKey, categoryName: snap.questions[slug].categoryName }));
  const categoryKeys = [...new Set(sources.map((s) => s.categoryKey).filter(Boolean))];

  // ---- swap candidates per plan slot ----
  const swap = {};
  const curIds = new Set(orderedStops.map((s) => s.id));
  const curKeys = orderedStops.map((s) => s._key);
  for (let i = 0; i < n; i++) {
    const rd = planRoles[i];
    let base = rawLists[i].slice();
    if (indoorRequired) base = base.filter((c) => classifyIndoor(c, rd.indoor));
    let prim = primaryLists[i].slice();
    if (indoorRequired) prim = prim.filter((c) => classifyIndoor(c, rd.indoor));
    const useRadius = hasRadius && winCfg.radius;
    const inr = useRadius ? prim.filter(inRadius) : prim;
    const ordered = [...inr, ...base.filter((c) => !inr.some((x) => x.id === c.id))];
    const out = [];
    const seenSid = new Set();
    for (const c of ordered) {
      if (out.length >= 5) break;
      if (curIds.has(c.id) || curKeys.some((k) => samePlace(k, c._key))) continue;
      const sid = shortId(c.id);
      if (seenSid.has(sid)) continue;
      seenSid.add(sid);
      out.push(shapeSwapItem(c, rd, region, snap, useRadius ? inRadius(c) : true, hub));
    }
    swap[i] = out.filter((c) => !orderedStops.some((s) => s.planIndex === i && s.id === c.id));
  }

  const hubInfo = hub ? { id: hub.id, name: hub.name, lat: hub.lat, lon: hub.lon } : null;

  return {
    region: { slug: region.slug, name: region.name, fullName: region.fullName, tagline: regionMeta.tagline || "", blurb: regionMeta.blurb || "", center: region.center, radiusKm: region.radiusKm, hubs: regionMeta.hubs || [] },
    theme: { slug: theme.slug, name: theme.name, short: theme.short, icon: theme.icon, desc: theme.desc },
    week: { week_start: meta.week_start, week_label: meta.week_label, edition_label: meta.edition_label, methodology: meta.methodology_version },
    freshness: ctx.freshness || { stale: false, live: false, message: null },
    weather,
    stops: orderedStops,
    legs,
    summary: { totalKm, naiveKm, savedKm, savedMinutes, indoor: indoorCount, outdoor, indoorPct, questionCount: qSlugs.length, uniqueCandidates, models: snap.meta.models.length, topDomains, count: orderedStops.length },
    facts,
    allowed: theme.allowed,
    times,
    sources,
    categories: categoryKeys.map((k) => ({ key: k, name: snap.categories[k]?.name || k, url: genrankCategory(k) })),
    meta: { week_start: meta.week_start, week_label: meta.week_label, edition_label: meta.edition_label, methodology_version: meta.methodology_version, source: meta.source, models: meta.models, generated_at: meta.generated_at },
    // 2차 확장
    conditions: {
      area: opts.area, areaName: hub ? hub.name : null, radius: opts.radius, count: opts.count,
      indoor: !!opts.indoor, walk: !!opts.walk, cafe2: !!opts.cafe2, pick: pinApplied ? shortId(pinned.id) : null,
      pickName: pinApplied ? pinned.name : null, order: opts.order || null, noFood,
    },
    filter: { hub: hubInfo, radiusKm: hasRadius ? radiusKm : null, radiusApplied: !!(hasRadius && winCfg.radius), indoorRequired, indoorApplied: !!winCfg.indoor, notices: uniqNotices, restored: !!restored },
    plan: planRoles.map((rd) => ({ planIndex: rd.planIndex, role: rd.role, roleCode: rd.roleCode, label: rd.label, pool: rd.pool, indoor: rd.indoor, dur: rd.dur })),
    allowedPos: allowedPositions(n),
    swap,
    restored: !!restored,
  };
}

function josa(w, a, b) {
  const ch = String(w || "").trim().slice(-1);
  const c = ch.charCodeAt(0);
  if (!(c >= 0xAC00 && c <= 0xD7A3)) return b;
  return (c - 0xAC00) % 28 ? a : b;
}

function endClock(start, durMin) {
  const [h, m] = String(start || "10:30").split(":").map(Number);
  const t = h * 60 + m + (Number(durMin) || 60);
  const hh = Math.floor(t / 60) % 24, mm = t % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function restoreOrder(orderStr, planRoles, index, region, snap, hub, radiusKm, inRadius) {
  const parts = String(orderStr).split("-").filter(Boolean);
  if (!parts.length) return null;
  const times = TIMES_BY_COUNT[planRoles.length] || TIME_SLOTS.slice(0, planRoles.length);
  // legacy numeric order (1차 호환): 0-1-2-4-3
  if (parts.every((p) => /^[0-4]$/.test(p))) return null; // handled by legacy path in worker/render fallback
  const tokens = [];
  for (const p of parts) {
    const m = p.match(/^([0-9a-f]{8})_([a-z]{2})$/);
    if (!m) return null;
    const role = CODE_TO_ROLE[m[2]];
    if (!role) return null;
    const cand = index.get(m[1]);
    if (!cand) return null;
    tokens.push({ sid: m[1], role, cand });
  }
  if (!tokens.length || tokens.length > planRoles.length) return null;
  const usedPlan = new Set();
  const stops = [];
  for (let pos = 0; pos < tokens.length; pos++) {
    const t = tokens[pos];
    const pi = planRoles.findIndex((rd, i) => rd.role === t.role && !usedPlan.has(i));
    if (pi < 0) return null;
    usedPlan.add(pi);
    const rd = planRoles[pi];
    const stop = shapeStop(t.cand, rd, region, snap, pos, times[pos]);
    stops.push(stop);
  }
  // must not repeat a place
  for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
    if (stops[i].id === stops[j].id || samePlace(stops[i]._key, stops[j]._key)) return null;
  }
  return { stops };
}

export function nearbyRankings(snap, regionSlug, catKey, limit = 6) {
  const region = snap.regions[regionSlug];
  const rk = snap.rankings[catKey];
  if (!region || !rk) return [];
  const out = [];
  for (const item of rk.items) {
    const c = rankCandidate(snap, region, catKey, item, snap.meta.week_label);
    if (c) out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}
