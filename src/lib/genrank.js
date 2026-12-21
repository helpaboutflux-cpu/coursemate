// GenRank API v2 reader with Cloudflare Cache API storage and weekly refresh.

export const GENRANK_BASE = "https://www.genrank.com/api/v2";
export const CATEGORY_NAMES = {
  "places-cafes": "카페 및 베이커리", "places-dining": "식당", "places-study-cafes": "스터디카페 및 독서실", "places-campsites": "캠핑장 및 글램핑",
  "places-travel-attractions": "관광 명소", "places-cultural": "박물관 및 문화 명소", "places-travel-parks": "국립공원", "places-travel-beaches": "해변",
};

const CACHE_ORIGIN = "https://cache.coursemate.internal";

async function grFetch(env, path) {
  const key = env.GENRANK_API_KEY;
  if (!key) return { ok: false, status: 0, error: "missing_key" };
  try {
    const res = await fetch(GENRANK_BASE + path, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": "CourseMate/1.0 (https://coursemate.helpaboutflux.workers.dev)" },
    });
    return res;
  } catch (e) {
    return { ok: false, status: 0, error: "network" };
  }
}

export async function checkLatestWeek(env, snap) {
  const cache = caches.default;
  const cacheKey = new Request(`${CACHE_ORIGIN}/runs/ko/v1`);
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return await hit.json();
  } catch { /* ignore */ }
  const out = { week: snap.meta.week_start, source: "snapshot", checkedAt: new Date().toISOString() };
  const res = await grFetch(env, "/runs?language=ko&weeks=2");
  if (res && res.ok) {
    try {
      const data = await res.json();
      const done = (data.runs || []).filter((r) => r.language === "ko" && r.status === "completed").sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))[0];
      if (done && done.week_start) { out.week = done.week_start; out.source = "api"; }
      try {
        await cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } }));
      } catch { /* ignore */ }
    } catch { /* ignore */ }
  } else if (res) {
    out.errorStatus = res.status || 0;
  }
  return out;
}

function cleanForSummary(slug, raw, region) {
  const q = raw.question || {};
  const models = (raw.models || []).map((m) => ({ id: m.model_id, name: m.name, provider: m.provider, weight: m.weight }));
  const mname = Object.fromEntries(models.map((m) => [m.id, m.name]));
  const stats = new Map();
  const responses = [];
  const domainCounts = new Map();
  for (const r of raw.responses || []) {
    const modelName = mname[r.model_id] || r.model_id;
    for (const e of r.entities || []) {
      if (!stats.has(e.id)) stats.set(e.id, { id: e.id, slug: e.slug, name: e.name, mentions: 0, rank1: 0, ranks: [], pickModels: [], rank1Models: [] });
      const st = stats.get(e.id);
      if (e.rank === 1 && !st.rank1Models.includes(modelName)) { st.rank1 += 1; st.rank1Models.push(modelName); }
    }
    for (const e of r.entities || []) {
      const st = stats.get(e.id);
      if (!st.pickModels.includes(modelName)) { st.mentions += 1; st.pickModels.push(modelName); st.ranks.push(e.rank); }
    }
    const cits = [];
    for (const c of (r.citations || []).slice(0, 6)) {
      cits.push({ url: c.url, domain: c.domain, title: c.title });
      if (c.domain) domainCounts.set(c.domain, (domainCounts.get(c.domain) || 0) + 1);
    }
    responses.push({
      modelId: r.model_id, modelName, status: r.status, text: String(r.response_text || "").slice(0, 1400),
      entities: (r.entities || []).slice(0, 12).map((e) => ({ id: e.id, slug: e.slug, name: e.name, rank: e.rank })),
      citations: cits,
    });
  }
  const consensus = [...stats.values()].map((st) => {
    const mr = st.ranks.length ? st.ranks.reduce((a, b) => a + b, 0) / st.ranks.length : 99;
    return {
      id: st.id, slug: st.slug, name: st.name, mentions: st.mentions, rank1: st.rank1, meanRank: Math.round(mr * 100) / 100,
      score: Math.round((st.mentions * 10 + st.rank1 * 15 - mr) * 100) / 100,
      pickModels: st.pickModels, rank1Models: st.rank1Models, bestRank: st.ranks.length ? Math.min(...st.ranks) : null,
    };
  }).sort((a, b) => (b.score - a.score) || (a.meanRank - b.meanRank));
  const modelPicks = (raw.responses || []).map((r) => {
    const top = (r.entities || []).find((e) => e.rank === 1) || null;
    return { modelId: r.model_id, modelName: mname[r.model_id] || r.model_id, status: r.status, top: top ? { id: top.id, slug: top.slug, name: top.name } : null };
  });
  const catKey = (q.categories || [])[0] || null;
  return {
    slug, text: q.text || "", week_start: raw.week_start, region,
    categoryKey: catKey, categoryName: CATEGORY_NAMES[catKey] || "",
    models, responses, consensus, modelPicks,
    stats: {
      uniqueEntities: (raw.entities || []).length,
      okModels: (raw.responses || []).filter((r) => r.status === "ok").length,
      citedDomains: [...domainCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([domain, count]) => ({ domain, count })),
    },
  };
}

export async function refreshQuestion(env, snap, slug) {
  const base = snap.questions[slug];
  if (!base) return null;
  const cache = caches.default;
  const cacheKey = new Request(`${CACHE_ORIGIN}/q/ko/${encodeURIComponent(slug)}/v2`);
  try {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const cached = await hit.json();
      if (cached.week_start && cached.week_start > base.week_start) return cached;
    }
  } catch { /* ignore */ }
  const res = await grFetch(env, `/questions/${encodeURIComponent(slug)}/results?language=ko`);
  if (!res || !res.ok) return { error: res ? (res.status || res.error || "fetch") : "fetch" };
  try {
    const raw = await res.json();
    const summary = cleanForSummary(slug, raw, base.region || null);
    if (summary.week_start && summary.week_start > base.week_start) {
      try {
        await cache.put(cacheKey, new Response(JSON.stringify(summary), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=604800" } }));
      } catch { /* ignore */ }
      return summary;
    }
    return null;
  } catch {
    return { error: "parse" };
  }
}


export async function refreshRanking(env, snap, catKey) {
  const base = snap.rankings[catKey];
  if (!base) return null;
  const cache = caches.default;
  const cacheKey = new Request(`${CACHE_ORIGIN}/ranking/ko/${encodeURIComponent(catKey)}/v1`);
  try {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const cached = await hit.json();
      if (cached.week_start && cached.week_start > base.week_start) return cached;
    }
  } catch { /* ignore */ }
  const res = await grFetch(env, `/categories/${encodeURIComponent(catKey)}/rankings?language=ko&limit=30`);
  if (!res || !res.ok) return null;
  try {
    const raw = await res.json();
    if (!raw.week_start || raw.week_start <= base.week_start) return null;
    const labels = editionLabels(raw.week_start);
    const out = {
      key: catKey, name: base.name, week_start: raw.week_start, total: raw.total,
      week_label: labels.week_label, edition_label: labels.edition_label,
      items: (raw.rankings || []).map((r) => ({ id: r.id, slug: r.slug, name: r.name, rank: r.rank, score: r.score, prev: r.previous_rank })),
    };
    try {
      await cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=604800" } }));
    } catch { /* ignore */ }
    return out;
  } catch { return null; }
}

export function editionLabels(weekStart) {
  // week_start is Sunday (KST); the edition's ISO week is taken from its Saturday
  const d = new Date(`${weekStart}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const wk = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
  return { week_label: `${tmp.getUTCFullYear()}-${String(wk).padStart(2, "0")} 주`, edition_label: `${tmp.getUTCFullYear()}-${String(wk).padStart(2, "0")} 주 · ${weekStart} 에디션` };
}

export function questionsForRegion(snap, regionSlug) {
  const region = snap.regions[regionSlug];
  if (!region) return [];
  const qs = region.questions || {};
  const set = new Set([
    ...(qs.cafe || []), ...(qs.dining || []), ...(qs.study || []), ...(qs.camp || []),
    "travel-attractions-best-general", "travel-attractions-best-general-4", "attractions-families-ko", "cultural-best-general-9", "travel-attractions-best-general-2",
  ]);
  return [...set].filter((s) => snap.questions[s]);
}

/**
 * Returns a snapshot clone with fresh question data when a newer completed week exists.
 * Falls back to the bundled snapshot and reports it through freshness flags.
 */
export async function withFreshData(env, snap, regionSlug, latest, simError) {
  const baseFresh = { stale: false, live: false, message: null, simulated: !!simError };
  if (simError) {
    return {
      snap,
      freshness: {
        stale: true, live: false, simulated: true,
        message: "GenRank API가 지금 429(요청 한도 초과) · 503 오류를 반환하고 있어, 직전 정상 응답인 " + snap.meta.edition_label + " 캐시 데이터로 화면을 구성했어요.",
      },
    };
  }
  if (!latest || !latest.week || latest.week <= snap.meta.week_start) return { snap, freshness: baseFresh };
  const slugs = questionsForRegion(snap, regionSlug);
  const cloneQ = { ...snap.questions };
  let live = false;
  let failed = 0;
  let freshWeek = null;
  for (const slug of slugs) {
    const fresh = await refreshQuestion(env, snap, slug);
    if (fresh && fresh.week_start) {
      cloneQ[slug] = fresh;
      live = true;
      if (!freshWeek || fresh.week_start > freshWeek) freshWeek = fresh.week_start;
    } else if (fresh && fresh.error !== undefined) {
      failed += 1;
    }
  }
  if (!live) {
    return {
      snap,
      freshness: {
        stale: failed > 0, live: false, simulated: false,
        message: failed > 0 ? `새 주차(${latest.week}) 측정이 완료됐지만 지금 API를 불러오지 못해(429 · 503 등) ${snap.meta.edition_label} 캐시로 표시 중이에요.` : null,
      },
    };
  }
  const meta = { ...snap.meta };
  if (freshWeek && freshWeek > meta.week_start) {
    meta.prev_week_start = meta.week_start;
    meta.week_start = freshWeek;
    meta.week_label = editionLabels(freshWeek).week_label;
    meta.edition_label = editionLabels(freshWeek).edition_label;
  }
  const out = {
    snap: { ...snap, meta, questions: cloneQ },
    freshness: {
      stale: failed > 0, live: true, simulated: false,
      message: failed > 0 ? `일부 질문(${failed}개)은 새 주차 응답을 불러오지 못해 직전 주차 값을 함께 표시했어요.` : `새 주차(${freshWeek || latest.week}) 측정 데이터를 불러와 최신 값으로 갱신했어요.`,
    },
  };
  return out;
}
