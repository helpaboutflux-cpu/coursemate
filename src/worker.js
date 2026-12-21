import snapshot from "./snapshot.json";
import { SITE, THEME_ORDER, REGION_ORDER, REGION_META, CATEGORY_ORDER } from "./lib/config.js";
import { buildCourse, parseCourseOpts } from "./lib/course.js";
import { getWeather } from "./lib/weather.js";
import { checkLatestWeek, withFreshData, refreshRanking } from "./lib/genrank.js";
import {
  renderHome, renderCoursePage, renderCategoryPage, renderRegionPage, renderAboutPage,
  render404, renderRobots, renderSitemap, renderOgSvg, esc,
} from "./lib/render.js";
import { icon } from "./lib/icons.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" };

async function loadCourse(request, env, regionSlug, themeSlug) {
  const url = new URL(request.url);
  const simError = url.searchParams.get("sim") === "error";
  const opts = parseCourseOpts(url.searchParams);
  const [weather, latest] = await Promise.all([
    getWeather(env, snapshot, regionSlug),
    simError ? Promise.resolve(null) : checkLatestWeek(env, snapshot),
  ]);
  const { snap, freshness } = await withFreshData(env, snapshot, regionSlug, latest, simError);
  const course = buildCourse(snap, regionSlug, themeSlug, { weather, freshness, opts });
  return { snap, course, weather, freshness };
}

function simpleNotice(title, body) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | 코스메이트</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap simple-notice"><h1>${esc(title)}</h1><p>${esc(body)}</p><p><a class="btn btn-primary" href="/">홈으로 돌아가기</a></p></main></body></html>`;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method;
    if (method !== "GET" && method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      // ---- SEO & meta endpoints ----
      if (path === "/robots.txt") {
        return new Response(renderRobots(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
      }
      if (path === "/sitemap.xml") {
        return new Response(renderSitemap(snapshot), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
      }
      if (path === "/og.svg") {
        const svg = renderOgSvg({ title: url.searchParams.get("title"), sub: url.searchParams.get("sub"), kicker: url.searchParams.get("kicker") });
        return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
      }
      if (path === "/api/health") {
        const hubCount = REGION_ORDER.reduce((s, r) => s + ((REGION_META[r].hubs || []).length), 0);
        return new Response(JSON.stringify({
          ok: true, service: "coursemate", week_start: snapshot.meta.week_start, edition: snapshot.meta.edition_label,
          questions: Object.keys(snapshot.questions).length, rankings: Object.keys(snapshot.rankings).length, regions: Object.keys(snapshot.regions).length,
          hubs: hubCount, version: 2,
        }), { headers: JSON_HEADERS });
      }

      // ---- Home ----
      if (path === "/") {
        const { snap, course } = await loadCourse(request, env, "seoul", "date");
        if (!course) return new Response(simpleNotice("코스를 만들 수 없어요", "잠시 후 다시 시도해 주세요."), { status: 503, headers: HTML_HEADERS });
        return new Response(renderHome(course, snap), { headers: HTML_HEADERS });
      }

      // ---- Course page ----
      let m = path.match(/^\/course\/([a-z]+)\/([a-z]+)$/);
      if (m) {
        const [, regionSlug, themeSlug] = m;
        if (!snapshot.regions[regionSlug] || !THEME_ORDER.includes(themeSlug)) {
          return new Response(render404(snapshot), { status: 404, headers: HTML_HEADERS });
        }
        const { snap, course } = await loadCourse(request, env, regionSlug, themeSlug);
        if (!course) return new Response(simpleNotice("코스를 만들 수 없어요", "잠시 후 다시 시도해 주세요."), { status: 503, headers: HTML_HEADERS });
        return new Response(renderCoursePage(course, snap), { headers: HTML_HEADERS });
      }
      // ---- Course JSON API ----
      m = path.match(/^\/api\/course\/([a-z]+)\/([a-z]+)$/);
      if (m) {
        const [, regionSlug, themeSlug] = m;
        if (!snapshot.regions[regionSlug] || !THEME_ORDER.includes(themeSlug)) {
          return new Response(JSON.stringify({ error: "NOT_FOUND" }), { status: 404, headers: JSON_HEADERS });
        }
        const { course } = await loadCourse(request, env, regionSlug, themeSlug);
        if (!course) return new Response(JSON.stringify({ error: "UNAVAILABLE" }), { status: 503, headers: JSON_HEADERS });
        return new Response(JSON.stringify(course), { headers: JSON_HEADERS });
      }

      // ---- Region hub ----
      m = path.match(/^\/r\/([a-z]+)$/);
      if (m) {
        const regionSlug = m[1];
        if (!snapshot.regions[regionSlug]) return new Response(render404(snapshot), { status: 404, headers: HTML_HEADERS });
        const weather = await getWeather(env, snapshot, regionSlug);
        const course = buildCourse(snapshot, regionSlug, "date", { weather: null });
        return new Response(renderRegionPage(regionSlug, snapshot, course, weather), { headers: HTML_HEADERS });
      }

      // ---- Category page ----
      m = path.match(/^\/c\/([a-z-]+)$/);
      if (m) {
        const catKey = m[1];
        if (!snapshot.categories[catKey] || !snapshot.rankings[catKey]) {
          return new Response(render404(snapshot), { status: 404, headers: HTML_HEADERS });
        }
        const simError = url.searchParams.get("sim") === "error";
        let snap = snapshot;
        let freshness = { stale: false, live: false, message: null };
        const latest = simError ? null : await checkLatestWeek(env, snapshot);
        if (simError) {
          freshness = { stale: true, live: false, simulated: true, message: "GenRank API가 지금 429 · 503 오류를 반환하고 있어, 직전 정상 응답인 " + snapshot.meta.edition_label + " 캐시 데이터로 표시 중이에요." };
        } else if (latest && latest.week && latest.week > snapshot.meta.week_start) {
          const fresh = await refreshRanking(env, snapshot, catKey);
          if (fresh && fresh.week_start) {
            snap = { ...snapshot, rankings: { ...snapshot.rankings, [catKey]: fresh }, meta: { ...snapshot.meta, ...(fresh.week_start !== snapshot.meta.week_start ? { week_start: fresh.week_start, week_label: fresh.week_label || snapshot.meta.week_label, edition_label: fresh.edition_label || snapshot.meta.edition_label } : {}) } };
            freshness = { stale: false, live: true, message: `새 주차(${fresh.week_start}) 순위로 갱신했어요.` };
          } else {
            freshness = { stale: true, live: false, message: `새 주차(${latest.week}) 순위를 불러오지 못해 ${snapshot.meta.edition_label} 캐시 순위를 표시 중이에요.` };
          }
        }
        const html = renderCategoryPage(catKey, snap, freshness);
        return new Response(html, { headers: HTML_HEADERS });
      }

      // ---- About ----
      if (path === "/about") {
        return new Response(renderAboutPage(snapshot), { headers: HTML_HEADERS });
      }

      return new Response(render404(snapshot), { status: 404, headers: HTML_HEADERS });
    } catch (err) {
      console.error("WORKER_ERR", err && err.stack ? err.stack : String(err));
      return new Response(simpleNotice("잠시 문제가 생겼어요", "페이지를 만드는 중 오류가 발생했습니다. 새로고침하거나 홈에서 다시 시도해 주세요."), { status: 500, headers: HTML_HEADERS });
    }
  },
};
