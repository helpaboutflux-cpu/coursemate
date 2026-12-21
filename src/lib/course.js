// Course builder: combines GenRank question results + national rankings with
// OpenStreetMap coordinates, Haversine route optimisation and weekend weather.
import { haversineKm, pathKm, round1, round2, legInfo } from "./geo.js";
import { THEMES, TIME_SLOTS, REGION_META, CATEGORY_META } from "./config.js";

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
    default: return true; // seoul: radius filter only
  }
}

const CATEGORY_INDOOR = {
  "places-cafes": true, "places-dining": true, "places-study-cafes": true,
  "places-campsites": false, "places-travel-beaches": false, "places-travel-parks": false,
};
const INDOOR_NAME = /아쿠아리움|아쿠아플라넷|도서관|미술관|박물관|과학관|전시|아르떼|뮤지엄|시장|스카이|전망대/;
const OUTDOOR_NAME = /해변|해수욕장|공원|궁|마을|길|오름|산(?:$|\s)|못|캠핑|야영|다리|대교|유원지|랜드|월드|타워|케이블카|유적|한옥|종묘|서원|사찰/;

export function classifyIndoor(cand, roleDefault) {
  const name = cand.name || "";
  const cat = cand.categoryKey;
  if (cat === "places-cafes" || cat === "places-dining" || cat === "places-study-cafes") return true;
  if (cat === "places-campsites" || cat === "places-travel-beaches" || cat === "places-travel-parks") return false;
  if (cat === "places-cultural") {
    if (/(경복궁|창덕궁|덕수궁|창경궁|종묘|한옥마을|공원|유적|마을|서원|사찰|돌문화공원|후원|비원)/.test(name)) return false;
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
  for (const rn of [regionName, "서울", "부산", "제주", "대구", "인천", "대전"]) {
    if (k.startsWith(rn) && k.length > rn.length + 2) k = k.slice(rn.length);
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
  const q = encodeURIComponent(`${cand.name} ${REGION_META[region.slug].name}`);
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

function questionPool(snap, qslugs, perQ = 4) {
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
  const nationalQs = (keys) => keys;
  return {
    landmark: [
      ...rankingPool(snap, region, ["places-travel-attractions", "places-travel-beaches", "places-travel-parks"], weekLabel),
      ...questionPool(snap, nationalQs(["travel-attractions-best-general", "travel-attractions-best-general-4"]), 3)
        .filter((c) => { const cd = snap.coords[c.id]; if (cd.precision !== "exact") return true; const d = haversineKm({ lat: region.center[0], lon: region.center[1] }, c); return d <= region.radiusKm && withinAdmin(cd.display, region.slug); }),
    ],
    family: [
      ...questionPool(snap, ["attractions-families-ko"], 4)
        .filter((c) => { const cd = snap.coords[c.id]; if (cd.precision !== "exact") return true; const d = haversineKm({ lat: region.center[0], lon: region.center[1] }, c); return d <= region.radiusKm && withinAdmin(cd.display, region.slug); }),
      ...rankingPool(snap, region, ["places-travel-beaches", "places-travel-parks", "places-travel-attractions"], weekLabel),
    ],
    culture: [
      ...rankingPool(snap, region, ["places-cultural"], weekLabel),
      ...questionPool(snap, ["cultural-best-general-9", "travel-attractions-best-general-2"], 3)
        .filter((c) => { const cd = snap.coords[c.id]; if (cd.precision !== "exact") return true; const d = haversineKm({ lat: region.center[0], lon: region.center[1] }, c); return d <= region.radiusKm && withinAdmin(cd.display, region.slug); }),
    ],
    lunch: questionPool(snap, qs.dining, 4),
    dinner: questionPool(snap, qs.dining, 4),
    cafe: questionPool(snap, qs.cafe, 4),
    study: questionPool(snap, qs.study, 4),
    camp: questionPool(snap, qs.camp, 4),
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

function bestPermutation(stops, allowed) {
  const n = stops.length;
  const dist = stops.map((a) => stops.map((b) => haversineKm(a, b)));
  let best = null;
  const idx = stops.map((_, i) => i);
  const permute = (arr, k) => {
    if (k === arr.length) {
      if (allowed) {
        for (let pos = 0; pos < n; pos++) {
          const a = allowed[stops[arr[pos]].role];
          if (a && !a.includes(pos)) return;
        }
      }
      let km = 0;
      for (let i = 1; i < n; i++) km += dist[arr[i - 1]][arr[i]];
      if (!best || km < best.km - 1e-9) best = { order: arr.slice(), km };
      return;
    }
    for (let i = k; i < arr.length; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(arr, k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(idx, 0);
  return best || { order: idx, km: pathKm(stops) };
}

function chooseStops(theme, pools) {
  const roles = theme.roles;
  const lists = roles.map((r) => {
    let cands;
    if (theme.slug === "rain" && r.role === "indoor") {
      // rain theme opens with an indoor attraction / museum / library rather than a cafe
      const seen = new Set();
      cands = [];
      for (const c of [...(pools.culture || []), ...(pools.study || []), ...(pools.landmark || [])]) {
        if (seen.has(c.id) || cands.some((o) => samePlace(o._key, c._key))) continue;
        seen.add(c.id);
        if (classifyIndoor(c, true)) cands.push(c);
      }
      if (!cands.length) cands = roleCandidates(r, pools);
    } else {
      cands = roleCandidates(r, pools);
      if (theme.slug === "rain") {
        const indoorOnly = cands.filter((c) => classifyIndoor(c, r.indoor));
        if (indoorOnly.length >= 2) cands = indoorOnly;
      }
    }
    return cands.slice(0, 3);
  });
  if (lists.some((l) => l.length === 0)) return null;
  let best = null;
  const n = roles.length;
  const picked = [];
  const usedIds = new Set();
  const walk = (i) => {
    if (i === n) {
      const stops = picked.map((c, ri) => ({ ...c, role: roles[ri].role }));
      const naiveKm = pathKm(stops);
      const opt = bestPermutation(stops, theme.allowed);
      const prefSum = picked.reduce((s, c, ri) => s + lists[ri].indexOf(c), 0);
      const cost = opt.km + prefSum * 0.8;
      if (!best || cost < best.cost - 1e-9) best = { stops, order: opt.order, km: opt.km, naiveKm, cost };
      return;
    }
    for (const c of lists[i]) {
      if (usedIds.has(c.id) || picked.some((p) => samePlace(p._key, c._key))) continue;
      usedIds.add(c.id); picked.push(c);
      walk(i + 1);
      picked.pop(); usedIds.delete(c.id);
    }
  };
  walk(0);
  return best;
}

export function buildCourse(snap, regionSlug, themeSlug, ctx = {}) {
  const meta = snap.meta;
  const region = snap.regions[regionSlug];
  const theme = THEMES[themeSlug];
  if (!region || !theme) return null;
  const weekLabel = meta.week_label;
  const pools = buildPools(snap, region, weekLabel);
  const chosen = chooseStops(theme, pools);
  if (!chosen) return null;

  const ordered = chosen.order.map((idx, pos) => {
    const roleDef = theme.roles[idx];
    const cand = chosen.stops[idx];
    return {
      ...cand,
      role: roleDef.role,
      roleLabel: roleDef.label,
      indoor: classifyIndoor(cand, roleDef.indoor),
      time: TIME_SLOTS[pos],
      dur: roleDef.dur,
      position: pos + 1,
      nav: navLinks(cand, region),
      entityUrl: genrankEntity(cand.slug),
      questionUrl: cand.questionSlug ? genrankQuestion(cand.questionSlug) : null,
      categoryUrl: cand.categoryKey ? genrankCategory(cand.categoryKey) : null,
      modelPicks: cand.questionSlug
        ? (snap.questions[cand.questionSlug]?.modelPicks || []).map((mp) => ({ modelName: mp.modelName, status: mp.status, top: mp.top }))
        : null,
    };
  });

  const legs = [];
  let totalKmRaw = 0;
  for (let i = 1; i < ordered.length; i++) {
    const km = haversineKm(ordered[i - 1], ordered[i]);
    totalKmRaw += km;
    const info = legInfo(km);
    legs.push({ from: i, to: i + 1, km: round2(km), mode: info.mode, label: info.label, minutes: info.minutes });
  }
  const naiveRaw = chosen.naiveKm;
  const totalKm = round1(totalKmRaw);
  const naiveKm = round1(naiveRaw);
  const savedKm = round1(Math.max(0, naiveRaw - totalKmRaw));
  const savedMinutes = Math.max(0, Math.round(((Math.max(0, naiveRaw - totalKmRaw)) * 1.28) / 22 * 60));
  const indoor = ordered.filter((s) => s.indoor).length;
  const outdoor = ordered.length - indoor;
  const indoorPct = Math.round((indoor / ordered.length) * 100);

  // question-level aggregates
  const qSlugs = [...new Set(ordered.map((s) => s.questionSlug).filter(Boolean))];
  const uniqueCandidates = qSlugs.reduce((s, slug) => s + (snap.questions[slug]?.stats.uniqueEntities || 0), 0);
  const domainCounts = {};
  for (const slug of qSlugs) {
    for (const d of snap.questions[slug]?.stats.citedDomains || []) domainCounts[d.domain] = (domainCounts[d.domain] || 0) + d.count;
  }
  const topDomains = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d]) => d);

  const questionStops = ordered.filter((s) => s.kind === "question");
  const topStop = [...questionStops].sort((a, b) => (b.mentions - a.mentions) || (b.rank1 - a.rank1))[0];
  const weather = ctx.weather || null;
  const tw = weather && weather.target ? weather.target : null;

  const facts = [];
  if (topStop) {
    facts.push({
      icon: "users",
      label: "공통 언급 1위",
      body: `AI 6곳 중 ${topStop.mentions}곳이 공통으로 꼽은 곳은 "${topStop.name}"${topStop.rank1 ? `, 그중 ${topStop.rank1}곳이 1순위로 꼽았어요` : "이에요"}.`,
    });
  }
  facts.push({
    icon: "cloud",
    label: "날씨 맞춤",
    body: tw
      ? `${tw.dow} ${tw.dateLabel} ${region.name} 예보는 ${tw.label}, 최고 ${tw.tmax}° · 최저 ${tw.tmin}°, 강수확률 ${tw.pop}%. 이 코스는 실내 ${indoor}곳 · 야외 ${outdoor}곳(${indoorPct}% 실내)이에요.`
      : `이 코스는 실내 ${indoor}곳 · 야외 ${outdoor}곳(${indoorPct}% 실내)으로 짰어요.`,
  });
  facts.push({
    icon: "route",
    label: "동선 절약",
    body: savedKm > 0
      ? `GenRank 추천 순서대로 이동하면 ${naiveKm}km, Haversine 최단 동선으로 다시 이으면 ${totalKm}km. ${savedKm}km(약 ${savedMinutes}분)를 아꼈어요.`
      : `GenRank 추천 순서가 이미 최단 동선이에요. 총 이동 ${totalKm}km.`,
  });
  if (qSlugs.length) {
    facts.push({
      icon: "search",
      label: "후보 비교",
      body: `GenRank 질문 ${qSlugs.length}개에서 AI 6곳이 언급한 서로 다른 장소 ${uniqueCandidates}곳 중, 동선에 맞는 ${ordered.length}곳을 골랐어요.`,
    });
  }
  if (topDomains.length) {
    facts.push({
      icon: "link",
      label: "AI가 읽은 출처",
      body: `AI 6곳의 답변이 가장 많이 인용한 도메인은 ${topDomains.slice(0, 3).join(", ")} 순이었어요. 모든 원문은 GenRank.com에서 확인할 수 있어요.`,
    });
  }

  const sources = qSlugs.map((slug) => ({ slug, text: snap.questions[slug].text, url: genrankQuestion(slug), categoryKey: snap.questions[slug].categoryKey, categoryName: snap.questions[slug].categoryName }));
  const categoryKeys = [...new Set(sources.map((s) => s.categoryKey).filter(Boolean))];

  return {
    region: { slug: region.slug, name: region.name, fullName: region.fullName, tagline: REGION_META[region.slug]?.tagline || "", blurb: REGION_META[region.slug]?.blurb || "", center: region.center },
    theme: { slug: theme.slug, name: theme.name, short: theme.short, icon: theme.icon, desc: theme.desc },
    week: { week_start: meta.week_start, week_label: meta.week_label, edition_label: meta.edition_label, methodology: meta.methodology_version },
    freshness: ctx.freshness || { stale: false, live: false, message: null },
    weather,
    stops: ordered,
    legs,
    summary: { totalKm, naiveKm, savedKm, savedMinutes, indoor, outdoor, indoorPct, questionCount: qSlugs.length, uniqueCandidates, models: snap.meta.models.length, topDomains },
    facts,
    allowed: theme.allowed,
    times: TIME_SLOTS,
    sources,
    categories: categoryKeys.map((k) => ({ key: k, name: snap.categories[k]?.name || k, url: genrankCategory(k) })),
    meta: { week_start: meta.week_start, week_label: meta.week_label, edition_label: meta.edition_label, methodology_version: meta.methodology_version, source: meta.source, models: meta.models, generated_at: meta.generated_at },
  };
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
