import { SITE, THEMES, THEME_ORDER, REGION_ORDER, REGION_META, CATEGORY_ORDER, CATEGORY_META } from "./config.js";
import { icon, iconSprite } from "./icons.js";
import { buildCourse, nearbyRankings, genrankQuestion, genrankEntity, genrankCategory } from "./course.js";

export function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
export function jsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
const abs = (p) => (p.startsWith("http") ? p : SITE.baseUrl + p);

function sourceBar(meta) {
  return `<div class="source-bar"><div class="wrap source-inner">
    <span>출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(meta.week_label)} · ${esc(meta.week_start)} 에디션</span>
    <span class="source-panel">AI ${meta.models.length}곳 패널 · 방법론 v${esc(meta.methodology_version)}</span>
  </div></div>`;
}

function header() {
  return `<header class="site-header"><div class="wrap header-inner">
    <a class="brand" href="/" aria-label="코스메이트 홈">${icon("logo")}<span>코스메이트</span></a>
    <nav class="site-nav" aria-label="주요 메뉴">
      <a href="/course/seoul/date">서울</a>
      <a href="/course/busan/date">부산</a>
      <a href="/course/jeju/date">제주</a>
      <a href="/about">데이터·출처</a>
    </nav>
  </div></header>`;
}

function footer(meta) {
  return `<footer class="site-footer"><div class="wrap footer-grid">
    <div class="footer-brand">
      <a class="brand small" href="/">${icon("logo")}<span>코스메이트</span></a>
      <p>GenRank.com의 AI 6곳 추천 순위에 실제 주말 날씨와 지도 좌표, Haversine 최단 동선을 묶어 하루 코스를 짜 주는 서비스.</p>
    </div>
    <div>
      <h4>데이터 출처</h4>
      <ul class="footer-list">
        <li><a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> — AI 6곳 추천 순위 (${esc(meta.edition_label)})</li>
        <li><a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> — 주말 날씨 예보</li>
        <li><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> — 좌표·지도 타일 (© OpenStreetMap contributors)</li>
      </ul>
    </div>
    <div>
      <h4>둘러보기</h4>
      <ul class="footer-list footer-links">
        ${CATEGORY_ORDER.map((k) => `<li><a href="/c/${k}">${esc(CATEGORY_META[k].name)}</a></li>`).join("")}
        <li><a href="/about">데이터·동작 방식</a></li>
      </ul>
    </div>
  </div>
  <div class="wrap footer-bottom"><p>GenRank.com 측정 결과는 주간 단위로 갱신됩니다. 이 화면은 ${esc(meta.edition_label)}을 기준으로 하며, 방문 전 영업시간·휴무는 한 번 더 확인하세요.</p></div>
  </footer>`;
}

function layout({ title, description, path, ogImage, body, jsonLd, noindex = false, meta, pageClass = "" }) {
  const canonical = abs(path);
  const og = abs(ogImage);
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<meta property="og:site_name" content="코스메이트">
<meta property="og:locale" content="ko_KR">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(og)}">
<meta name="theme-color" content="#FAF9F6">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="/styles.css">
${jsonLd ? `<script type="application/ld+json">${jsonForScript(jsonLd)}</script>` : ""}
</head>
<body class="${esc(pageClass)}">
${iconSprite()}
<a class="skip-link" href="#main">본문으로 건너뛰기</a>
${sourceBar(meta)}
${header()}
<main id="main">${body}</main>
${footer(meta)}
<script src="/vendor/leaflet/leaflet.js" defer></script>
<script src="/app.js" defer></script>
</body>
</html>`;
}

function selector(region, theme) {
  return `<section class="selector" aria-label="지역과 테마 선택">
    <div class="chips-row">
      <span class="chips-label">지역</span>
      <div class="chips" role="list">
        ${REGION_ORDER.map((r) => `<a role="listitem" class="chip${r === region.slug ? " is-active" : ""}" href="/course/${r}/${theme.slug}"${r === region.slug ? ' aria-current="page"' : ""}>${esc(REGION_META[r].name)}</a>`).join("")}
      </div>
    </div>
    <div class="chips-row">
      <span class="chips-label">테마</span>
      <div class="chips" role="list">
        ${THEME_ORDER.map((t) => `<a role="listitem" class="chip chip-theme${t === theme.slug ? " is-active" : ""}" href="/course/${region.slug}/${t}"${t === theme.slug ? ' aria-current="page"' : ""}>${icon(THEMES[t].icon, "ic-sm")}<span>${esc(THEMES[t].name)}</span></a>`).join("")}
      </div>
    </div>
  </section>`;
}

function weatherCard(course) {
  const w = course.weather;
  if (!w || !w.days || !w.days.length) {
    return `<section class="weather-card weather-empty" aria-label="이번 주말 날씨">
      <div class="weather-head">${icon("cloud")}<h2>이번 주말 날씨 · ${esc(course.region.name)}</h2></div>
      <p class="weather-fail">날씨 예보를 잠시 불러오지 못했어요. 실내·야외 비중은 계절과 코스 구성만으로 표시합니다.</p>
    </section>`;
  }
  const targetDate = w.target ? w.target.date : null;
  return `<section class="weather-card" aria-label="이번 주말 날씨">
    <div class="weather-head">${icon("cloud")}<h2>이번 주말 날씨 · ${esc(course.region.name)}</h2><span class="weather-src">Open-Meteo</span></div>
    <div class="weather-days">
      ${w.days.map((d) => `<div class="weather-day${d.date === targetDate ? " is-target" : ""}">
        <div class="wd-top"><span class="wd-day">${esc(d.dow)} ${esc(d.dateLabel)}</span>${d.date === targetDate ? '<span class="wd-badge">코스 기준일</span>' : ""}</div>
        <div class="wd-mid">${icon(d.icon)}<span class="wd-label">${esc(d.label)}</span></div>
        <div class="wd-meta">최고 ${d.tmax}° · 최저 ${d.tmin}° · 강수확률 ${d.pop}%</div>
      </div>`).join("")}
    </div>
  </section>`;
}

function freshnessNotice(course) {
  const f = course.freshness || {};
  if (!f.message) {
    if (f.live) return `<div class="notice notice-ok" role="status">${icon("refresh")}<div><strong>최신 주차로 갱신됨</strong><p>${esc(f.message || "")}</p></div></div>`;
    return "";
  }
  const cls = f.stale ? "notice-warn" : "notice-ok";
  const title = f.stale ? "캐시 데이터로 표시 중" : "최신 데이터로 갱신됨";
  return `<div class="notice ${cls}" role="status">${icon("info")}<div><strong>${title}</strong><p>${esc(f.message)}</p></div></div>`;
}

function factsHtml(course) {
  return `<section class="facts" aria-labelledby="facts-title">
    <h2 class="section-title" id="facts-title">이 데이터에서 발견한 사실</h2>
    <ul class="fact-list">
      ${course.facts.map((f) => `<li class="fact">${icon(f.icon, "ic-fact")}<div><span class="fact-label">${esc(f.label)}</span><p>${esc(f.body)}</p></div></li>`).join("")}
    </ul>
  </section>`;
}

function navLinksHtml(nav) {
  return `<a class="btn btn-sm" href="${esc(nav.kakao)}" target="_blank" rel="noopener">${icon("pin", "ic-sm")}<span>카카오맵</span></a>
    <a class="btn btn-sm" href="${esc(nav.naver)}" target="_blank" rel="noopener">${icon("pin", "ic-sm")}<span>네이버지도</span></a>
    <a class="btn btn-sm" href="${esc(nav.google)}" target="_blank" rel="noopener">${icon("pin", "ic-sm")}<span>Google Maps</span></a>`;
}

function stopMetaHtml(stop, snap) {
  const prec = { exact: "OSM 정확 좌표", neighborhood: "OSM 동네 기준", city: "시 중심 기준" }[stop.precision] || "좌표 근사";
  const srcQ = stop.kind === "question"
    ? `<a href="${esc(stop.questionUrl)}" target="_blank" rel="noopener">GenRank 질문 「${esc(stop.questionText)}」 ${icon("external", "ic-xs")}</a>`
    : `<a href="${esc(stop.categoryUrl)}" target="_blank" rel="noopener">GenRank 「${esc(stop.categoryName)}」 순위 ${stop.rank}위 ${icon("external", "ic-xs")}</a>`;
  const cat = stop.categoryKey ? `<a href="/c/${esc(stop.categoryKey)}">${esc(stop.categoryName)}</a>` : esc(stop.categoryName || "");
  return `<div class="stop-meta"><span class="stop-meta-item">${srcQ}</span><span class="stop-meta-item">${cat}</span><span class="stop-meta-item">위치: ${esc(prec)}${stop.coordLabel ? ` · ${esc(stop.coordLabel)}` : ""}</span></div>`;
}

function stopEvidenceBadges(stop) {
  if (stop.kind === "question") {
    const badge = `AI 6곳 중 ${stop.mentions}곳 언급${stop.rank1 ? ` · ${stop.rank1}곳 1순위` : ""}`;
    return `<span class="pick-badge">${icon("users", "ic-xs")}<span>${esc(badge)}</span></span><span class="pick-models">${esc((stop.pickModels || []).join(" · "))}</span>`;
  }
  const delta = typeof stop.prev === "number" && stop.prev !== stop.rank
    ? `<span class="rank-delta">${stop.prev > stop.rank ? icon("arrowUp", "ic-xs") : icon("arrowDown", "ic-xs")}${Math.abs(stop.prev - stop.rank)}계단</span>` : "";
  return `<span class="pick-badge">${icon("route", "ic-xs")}<span>GenRank 「${esc(stop.categoryName)}」 ${stop.rank}위 ${delta}</span></span><span class="pick-models">점수 ${Number(stop.rankScore).toFixed(1)}</span>`;
}

function modelPicksHtml(stop) {
  if (!stop.modelPicks || !stop.modelPicks.length) return "";
  return `<details class="stop-details">
    <summary>${icon("chevron", "ic-sm")}<span>AI 6곳 각자가 1순위로 꼽은 곳</span></summary>
    <ul class="model-picks">
      ${stop.modelPicks.map((mp) => `<li><span class="mp-model">${esc(mp.modelName)}</span>${mp.top ? `<a href="${esc(genrankEntity(mp.top.slug))}" target="_blank" rel="noopener">${esc(mp.top.name)} ${icon("external", "ic-xs")}</a>` : `<span class="mp-none">${mp.status === "empty" ? "응답 없음" : "순위 없음"}</span>`}</li>`).join("")}
    </ul>
  </details>`;
}

export function stopHtml(stop, leg, snap, idx, total) {
  const io = stop.indoor ? "실내" : "야외";
  return `<li class="stop" data-stop-id="${esc(stop.id)}" data-role="${esc(stop.role)}">
    <div class="stop-time"><span class="stop-clock">${esc(stop.time)}</span><span class="stop-dur">${stop.dur}분</span></div>
    <div class="stop-rail"><span class="stop-num">${idx + 1}</span>${idx < total - 1 ? '<span class="stop-line"></span>' : ""}</div>
    <div class="stop-body">
      <div class="stop-kicker"><span class="tag tag-role">${esc(stop.roleLabel)}</span><span class="tag tag-io${stop.indoor ? " is-in" : " is-out"}">${io}</span></div>
      <h3 class="stop-name"><a href="${esc(stop.entityUrl)}" target="_blank" rel="noopener">${esc(stop.name)} ${icon("external", "ic-xs")}</a></h3>
      <p class="stop-evidence">${esc(stop.evidence)}</p>
      <div class="stop-pickrow">${stopEvidenceBadges(stop)}</div>
      ${stopMetaHtml(stop, snap)}
      <div class="stop-actions">
        ${navLinksHtml(stop.nav)}
        <span class="stop-order-actions">
          <button type="button" class="icon-btn js-up" aria-label="${esc(stop.name)} 위로 이동" title="위로 이동"${idx === 0 ? " disabled" : ""}>${icon("arrowUp", "ic-sm")}</button>
          <button type="button" class="icon-btn js-down" aria-label="${esc(stop.name)} 아래로 이동" title="아래로 이동"${idx === total - 1 ? " disabled" : ""}>${icon("arrowDown", "ic-sm")}</button>
          <button type="button" class="icon-btn icon-btn-text js-remove" aria-label="${esc(stop.name)} 코스에서 빼기">${icon("x", "ic-sm")}<span>빼기</span></button>
        </span>
      </div>
      ${modelPicksHtml(stop)}
    </div>
  </li>${leg ? `<li class="leg" aria-hidden="true"><div class="leg-time"></div><div class="leg-rail"><span class="leg-dot"></span></div><div class="leg-text">${icon("route", "ic-xs")}<span>${leg.km.toFixed(1)} km · ${esc(leg.label)} 약 ${leg.minutes}분</span></div></li>` : ""}`;
}

function sourcesDetail(course, snap) {
  const models = course.meta.models || [];
  return `<section class="sources-block" aria-label="데이터 출처와 모델">
    <h2 class="section-title">이 코스에 쓰인 GenRank 데이터</h2>
    <ul class="sources-list">
      ${course.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">「${esc(s.text)}」 ${icon("external", "ic-xs")}</a><span>${esc(s.categoryName)} · ${esc(s.categoryKey)}</span></li>`).join("")}
    </ul>
    <p class="sources-meta">출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(course.meta.week_label)} · ${esc(course.meta.week_start)} 에디션 · 방법론 v${esc(course.meta.methodology_version)}</p>
    <div class="models-row">
      <span class="models-label">AI 6곳 패널</span>
      ${models.map((m) => `<span class="model-pill">${esc(m.name)} <small>${esc(m.provider)} · ${Math.round(m.weight * 100)}%</small></span>`).join("")}
    </div>
  </section>`;
}

function courseSection(course, snap) {
  const summary = course.summary;
  return `<section class="course-section" id="course" aria-label="${esc(course.region.name)} ${esc(course.theme.name)} 코스">
    ${freshnessNotice(course)}
    ${weatherCard(course)}
    <div class="course-grid">
      <div class="col-main">
        ${factsHtml(course)}
        <div class="toolbar" role="toolbar" aria-label="코스 편집 도구">
          <button type="button" class="btn btn-primary" id="btn-optimize">${icon("route", "ic-sm")}<span>최단 동선으로 정렬</span></button>
          <button type="button" class="btn" id="btn-reset">${icon("refresh", "ic-sm")}<span>원래 순서로</span></button>
          <button type="button" class="btn" id="btn-save">${icon("bookmark", "ic-sm")}<span>내 코스 저장</span></button>
          <button type="button" class="btn" id="btn-copy">${icon("copy", "ic-sm")}<span>URL 복사</span></button>
          <button type="button" class="btn" id="btn-share">${icon("share", "ic-sm")}<span>공유</span></button>
        </div>
        <p class="toolbar-hint" id="toolbar-status" role="status" aria-live="polite">${course.freshness && course.freshness.stale ? "캐시 데이터 기준이에요. 순서 변경과 빼기는 그대로 동작합니다." : "순서를 바꾸거나 장소를 빼면 이동 거리와 동선 요약이 바로 다시 계산돼요."}</p>
        <ol class="timeline" id="timeline" aria-label="시간대별 코스">
          ${course.stops.map((s, i) => stopHtml(s, course.legs[i] || null, snap, i, course.stops.length)).join("")}
        </ol>
        <div class="empty-state" id="timeline-empty" hidden>
          <h3>코스에서 모든 장소를 뺐어요</h3>
          <p>“원래 순서로”를 누르면 처음 추천 코스로 되돌아갑니다.</p>
        </div>
        ${sourcesDetail(course, snap)}
      </div>
      <aside class="map-panel" aria-label="코스 지도와 동선 요약">
        <div id="map" class="map" role="img" aria-label="${esc(course.region.name)} ${esc(course.theme.name)} 코스 지도"></div>
        <div class="map-fallback" id="map-fallback" hidden>${icon("map")}<span>지도를 불러오지 못했어요. 아래 시간표와 길찾기 링크는 그대로 쓸 수 있어요.</span></div>
        <div class="route-summary">
          <div class="rs-head"><span class="rs-label">총 이동 거리</span><strong id="sum-total">${summary.totalKm.toFixed(1)} km</strong></div>
          <p class="rs-saved" id="sum-saved">${summary.savedKm > 0 ? `최단 동선 정렬로 ${summary.savedKm.toFixed(1)} km · 약 ${summary.savedMinutes}분 절약` : "GenRank 추천 순서가 이미 최단 동선"}</p>
          <div class="io-bar" aria-hidden="true"><span id="sum-bar-in" style="width:${summary.indoorPct}%"></span></div>
          <p class="rs-io" id="sum-io">실내 ${summary.indoor}곳 · 야외 ${summary.outdoor}곳 (${summary.indoorPct}% 실내)</p>
          <p class="rs-legend">${icon("route", "ic-xs")} Haversine 최단 동선 · 좌표 OpenStreetMap · 타일 © OpenStreetMap contributors</p>
        </div>
      </aside>
    </div>
    <script type="application/json" id="course-data">${jsonForScript(course)}</script>
  </section>`;
}

function moreCourses(currentRegion, currentTheme, snap) {
  return `<section class="more-courses" aria-labelledby="more-title">
    <h2 class="section-title" id="more-title">다른 지역·테마 코스</h2>
    <div class="more-regions">
      ${REGION_ORDER.map((r) => {
        const meta = REGION_META[r];
        return `<div class="region-row">
          <div class="region-info"><a class="region-name" href="/r/${r}">${esc(meta.name)}</a><span class="region-tagline">${esc(meta.tagline)}</span></div>
          <div class="region-themes">
            ${THEME_ORDER.map((t) => `<a class="mini-link${r === currentRegion && t === currentTheme ? " is-current" : ""}" href="/course/${r}/${t}">${esc(THEMES[t].short)}</a>`).join("")}
          </div>
        </div>`;
      }).join("")}
    </div>
    <h3 class="sub-title">AI 추천 순위 카테고리</h3>
    <div class="cat-links">
      ${CATEGORY_ORDER.map((k) => `<a class="cat-link" href="/c/${k}">${icon("chevron", "ic-xs")}<span>${esc(CATEGORY_META[k].name)}</span></a>`).join("")}
    </div>
  </section>`;
}

function savedSection() {
  return `<section class="saved-section" id="saved-section" hidden aria-labelledby="saved-title">
    <h2 class="section-title" id="saved-title">내 코스</h2>
    <p class="saved-desc">이 브라우저에 저장한 코스예요. 다른 기기와는 동기화되지 않아요.</p>
    <ul class="saved-list" id="saved-list"></ul>
  </section>`;
}

function courseLd(course) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${course.region.name} ${course.theme.name} 코스`,
    itemListElement: course.stops.map((s, i) => ({
      "@type": "ListItem", position: i + 1,
      item: { "@type": "Place", name: s.name, geo: { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lon }, address: { "@type": "PostalAddress", addressRegion: course.region.fullName, addressCountry: "KR" } },
    })),
  };
}

function heroCourse(course) {
  const summary = course.summary;
  const tw = course.weather && course.weather.target;
  const lede = tw
    ? `${tw.dow} ${tw.dateLabel} ${course.region.name}은 ${tw.label}, 최고 ${tw.tmax}° · 최저 ${tw.tmin}° · 강수확률 ${tw.pop}%. AI 6곳이 고른 ${summary.models ? "" : ""}명소·맛집·카페 5곳을 날씨에 맞춰 한 줄로 이었어요.`
    : `AI 6곳이 고른 명소·맛집·카페 5곳을 실제 날씨와 동선에 맞춰 한 줄로 이었어요.`;
  return `<section class="hero">
    <div class="wrap">
      <nav class="crumbs" aria-label="현재 위치"><a href="/">홈</a>${icon("chevron", "ic-xs")}<a href="/r/${course.region.slug}">${esc(course.region.name)}</a>${icon("chevron", "ic-xs")}<span>${esc(course.theme.name)}</span></nav>
      <p class="eyebrow">${esc(course.region.fullName)} · ${esc(course.theme.name)} · AI 6곳 추천 코스</p>
      <h1>${esc(course.region.name)} ${esc(course.theme.name)} 코스</h1>
      <p class="lede">${esc(lede)}</p>
      <p class="hero-meta"><span>${icon("clock", "ic-xs")} 5곳 · 10:30–20:00</span><span>${icon("route", "ic-xs")} 총 이동 ${summary.totalKm.toFixed(1)} km</span><span>${icon("map", "ic-xs")} 실내 ${summary.indoor}곳 · 야외 ${summary.outdoor}곳</span></p>
    </div>
  </section>`;
}

export function renderCoursePage(course, snap) {
  const title = `${course.region.name} ${course.theme.name} 코스 — AI 6곳 추천 + 주말 날씨 + 최단 동선 | 코스메이트`;
  const description = `${course.region.name} ${course.theme.name} 하루 코스: ${course.stops.map((s) => s.name).join(" → ")}. GenRank.com AI 6곳 추천 순위를 실제 주말 날씨와 Haversine 최단 동선으로 정리했어요. 출처: GenRank.com ${course.meta.edition_label}.`;
  const body = `${heroCourse(course)}
    <div class="wrap course-wrap">
      ${selector(course.region, course.theme)}
      ${courseSection(course, snap)}
      ${savedSection()}
      ${moreCourses(course.region.slug, course.theme.slug, snap)}
    </div>`;
  return layout({ title, description, path: `/course/${course.region.slug}/${course.theme.slug}`, ogImage: `/og/${course.region.slug}-${course.theme.slug}.png`, body, jsonLd: courseLd(course), meta: course.meta, pageClass: "page-course" });
}

export function renderHome(course, snap) {
  const title = `코스메이트 — AI 6곳 추천 주말 코스, 날씨와 동선까지 한 장으로 | GenRank.com`;
  const description = `이번 주말 서울·부산·제주 어디 가지? GenRank.com의 AI 6곳 추천 순위를 실제 주말 날씨와 지도 최단 동선으로 묶어 하루 코스를 짜 주는 코스메이트. ${course.region.name} ${course.theme.name} 예시 코스를 바로 볼 수 있어요.`;
  const body = `<section class="hero hero-home">
    <div class="wrap">
      <p class="eyebrow">주말 나들이 코스 플래너 · 출처 GenRank.com</p>
      <h1>AI 6곳이 고른 주말 코스,<br>날씨와 동선까지 한 장으로.</h1>
      <p class="lede">주말 전날 밤 “서울·부산·제주 어디 가지?” 고민될 때 여는 서비스예요. GenRank.com의 AI 6곳 추천 순위에서 명소·맛집·카페를 고르고, 실제 주말 날씨와 Haversine 최단 동선으로 한 줄 일정을 짭니다. 아래에는 실제 ${esc(snap.meta.week_label)} 데이터로 만든 <strong>${esc(course.region.name)} ${esc(course.theme.name)} 코스</strong>가 바로 열려 있어요.</p>
      <p class="hero-cta"><a class="btn btn-primary" href="#course">${icon("map", "ic-sm")}<span>예시 코스 지도 보기</span></a><a class="btn" href="#more-courses">${icon("chevron", "ic-sm")}<span>6개 지역 · 4개 테마</span></a></p>
    </div>
  </section>
  <div class="wrap course-wrap">
    ${selector(course.region, course.theme)}
    ${courseSection(course, snap)}
    ${savedSection()}
    ${moreCourses(course.region.slug, course.theme.slug, snap)}
  </div>`;
  const ld = { "@context": "https://schema.org", "@type": "WebSite", name: "코스메이트", alternateName: "CourseMate", url: SITE.baseUrl, description, inLanguage: "ko-KR", isBasedOn: "https://www.genrank.com/api/v2/docs.md" };
  return layout({ title, description, path: "/", ogImage: "/og/home.png", body, jsonLd: ld, meta: course.meta, pageClass: "page-home" });
}

export function renderCategoryPage(catKey, snap, freshness) {
  const cat = snap.categories[catKey];
  const rk = snap.rankings[catKey];
  if (!cat || !rk) return null;
  const meta = { ...snap.meta };
  const items = rk.items.slice(0, 30);
  const title = `${cat.name} AI 추천 순위 — GenRank.com ${meta.week_label} | 코스메이트`;
  const description = `${cat.name} GenRank.com ${meta.edition_label} AI 6곳 추천 순위 ${items.length}선. ${cat.blurb}`;
  const q = cat.question ? snap.questions[cat.question] : null;
  const head = `<section class="hero hero-sub"><div class="wrap">
    <nav class="crumbs" aria-label="현재 위치"><a href="/">홈</a>${icon("chevron", "ic-xs")}<span>${esc(cat.name)}</span></nav>
    <p class="eyebrow">GenRank.com 카테고리 순위 · ${esc(meta.edition_label)}</p>
    <h1>${esc(cat.name)} AI 추천 순위</h1>
    <p class="lede">${esc(cat.blurb)}</p>
    <p class="hero-meta"><span>${icon("clock", "ic-xs")} ${esc(meta.week_label)} 측정</span><span>${icon("users", "ic-xs")} AI 6곳 패널</span><span>${icon("link", "ic-xs")} 출처 GenRank.com</span></p>
  </div></section>`;
  const rows = items.map((it) => {
    const delta = typeof it.prev === "number" && it.prev !== it.rank
      ? `<span class="rank-delta ${it.prev > it.rank ? "up" : "down"}">${it.prev > it.rank ? icon("arrowUp", "ic-xs") : icon("arrowDown", "ic-xs")}${Math.abs(it.prev - it.rank)}</span>` : `<span class="rank-delta is-new">—</span>`;
    return `<li class="rank-row">
      <span class="rank-num">${it.rank}</span>
      <div class="rank-main">
        <a class="rank-name" href="${esc(genrankEntity(it.slug))}" target="_blank" rel="noopener">${esc(it.name)} ${icon("external", "ic-xs")}</a>
        <span class="rank-sub">GenRank 원문 보기 · ${esc(it.slug)}</span>
      </div>
      <div class="rank-side"><span class="rank-score">${Number(it.score).toFixed(1)}</span>${delta}</div>
    </li>`;
  }).join("");
  const regionBlocks = REGION_ORDER.map((r) => {
    const list = nearbyRankings(snap, r, catKey, 3);
    if (!list.length) return "";
    return `<div class="cat-region"><a class="cat-region-name" href="/r/${r}">${esc(REGION_META[r].name)}</a><span>${list.map((c) => esc(c.name)).join(" · ")}</span></div>`;
  }).filter(Boolean).join("");
  const relatedCourses = [];
  for (const r of REGION_ORDER) {
    for (const t of CATEGORY_META[catKey]?.related || ["date"]) {
      relatedCourses.push(`<a class="mini-link" href="/course/${r}/${t}">${esc(REGION_META[r].name)} ${esc(THEMES[t].short)}</a>`);
    }
  }
  const notice = freshness && freshness.message
    ? `<div class="wrap sub-wrap"><div class="notice ${freshness.stale ? "notice-warn" : "notice-ok"}" role="status">${icon("info")}<div><strong>${freshness.stale ? "캐시 데이터로 표시 중" : "최신 데이터로 갱신됨"}</strong><p>${esc(freshness.message)}</p></div></div></div>`
    : "";
  const body = `${head}${notice}
  <div class="wrap sub-wrap">
    <div class="sub-grid">
      <section class="ranking-card" aria-label="${esc(cat.name)} 순위">
        <div class="ranking-head"><h2 class="section-title">${esc(meta.week_label)} 순위 ${items.length}선</h2><a class="text-link" href="${esc(genrankCategory(catKey))}" target="_blank" rel="noopener">GenRank.com에서 전체 순위 보기 ${icon("external", "ic-xs")}</a></div>
        <ol class="rank-list">${rows}</ol>
        <p class="rank-note">점수는 GenRank.com이 AI 6곳 응답을 가중합한 자체 점수예요. 출처: GenRank.com · ${esc(meta.edition_label)}</p>
      </section>
      <aside class="sub-aside">
        ${q ? `<section class="aside-card"><h2 class="section-title small">이 카테고리의 GenRank 질문</h2><p class="aside-q"><a href="${esc(genrankQuestion(q.slug))}" target="_blank" rel="noopener">「${esc(q.text)}」 ${icon("external", "ic-xs")}</a></p><p class="aside-note">AI 6곳 중 ${q.stats.okModels}곳 응답 · 서로 다른 장소 ${q.stats.uniqueEntities}곳 언급</p></section>` : ""}
        ${regionBlocks ? `<section class="aside-card"><h2 class="section-title small">지역별 상위</h2><div class="cat-regions">${regionBlocks}</div></section>` : ""}
        <section class="aside-card"><h2 class="section-title small">이 카테고리로 만든 코스</h2><div class="mini-links">${relatedCourses.join("")}</div></section>
      </aside>
    </div>
  </div>`;
  const ld = { "@context": "https://schema.org", "@type": "ItemList", name: `${cat.name} AI 추천 순위`, itemListElement: items.slice(0, 10).map((it, i) => ({ "@type": "ListItem", position: it.rank, name: it.name, url: genrankEntity(it.slug) })) };
  return layout({ title, description, path: `/c/${catKey}`, ogImage: `/og/c-${catKey}.png`, body, jsonLd: ld, meta, pageClass: "page-category" });
}

export function renderRegionPage(regionSlug, snap, course, weather) {
  const region = snap.regions[regionSlug];
  if (!region) return null;
  const meta = snap.meta;
  const rm = REGION_META[regionSlug];
  const title = `${rm.name} 주말 코스 — 데이트·비 오는 날·혼자·가족 나들이 | 코스메이트`;
  const description = `${rm.name} 주말 코스 4가지: ${THEME_ORDER.map((t) => THEMES[t].name).join(", ")}. GenRank.com AI 6곳 추천 순위와 주말 날씨·최단 동선으로 짠 ${rm.name} 하루 코스.`;
  const head = `<section class="hero hero-sub"><div class="wrap">
    <nav class="crumbs" aria-label="현재 위치"><a href="/">홈</a>${icon("chevron", "ic-xs")}<span>${esc(rm.name)}</span></nav>
    <p class="eyebrow">${esc(region.fullName)} · GenRank.com ${esc(meta.edition_label)}</p>
    <h1>${esc(rm.name)} 주말 코스</h1>
    <p class="lede">${esc(rm.blurb)}</p>
  </section>`;
  const themes = THEME_ORDER.map((t) => {
    const c = buildCourse(snap, regionSlug, t, { weather: null });
    const names = c ? c.stops.map((s) => s.name).join(" → ") : "";
    const km = c ? c.summary.totalKm.toFixed(1) : "";
    return `<li class="theme-row"><div class="theme-row-main"><a class="theme-row-name" href="/course/${regionSlug}/${t}">${icon(THEMES[t].icon, "ic-sm")}<span>${esc(THEMES[t].name)}</span></a><p class="theme-row-desc">${esc(THEMES[t].desc)}</p><p class="theme-row-names">${esc(names)}</p></div><div class="theme-row-side"><span>총 ${km} km</span><a class="btn btn-sm" href="/course/${regionSlug}/${t}">코스 보기 ${icon("chevron", "ic-xs")}</a></div></li>`;
  }).join("");
  const nearAtt = nearbyRankings(snap, regionSlug, "places-travel-attractions", 5);
  const nearCul = nearbyRankings(snap, regionSlug, "places-cultural", 5);
  const listHtml = (list, catKey) => list.length ? list.map((c) => `<li><a href="${esc(c.entityUrl || genrankEntity(c.slug))}" target="_blank" rel="noopener">${esc(c.name)} ${icon("external", "ic-xs")}</a><span>GenRank ${esc(c.categoryName)} ${c.rank}위</span></li>`).join("") : `<li class="empty-li">이 지역에서 반경 안에 들어오는 순위 항목이 없어요.</li>`;
  const body = `${head}
  <div class="wrap sub-wrap">
    <div class="sub-grid">
      <section class="region-themes-card">
        <h2 class="section-title">${esc(rm.name)}의 4가지 테마 코스</h2>
        <ul class="theme-list">${themes}</ul>
        <div class="weather-inline">${weather ? weather.days.map((d) => `<span class="wi-day">${icon(d.icon, "ic-sm")}${esc(d.dow)} ${esc(d.dateLabel)} ${esc(d.label)} ${d.tmin}°/${d.tmax}° · 강수 ${d.pop}%</span>`).join("") : "날씨 예보를 잠시 불러오지 못했어요."}</div>
      </section>
      <aside class="sub-aside">
        <section class="aside-card"><h2 class="section-title small">가까운 관광 명소 순위</h2><ul class="near-list">${listHtml(nearAtt, "places-travel-attractions")}</ul><a class="text-link" href="/c/places-travel-attractions">카테고리 전체 순위 ${icon("chevron", "ic-xs")}</a></section>
        <section class="aside-card"><h2 class="section-title small">가까운 문화 명소 순위</h2><ul class="near-list">${listHtml(nearCul, "places-cultural")}</ul><a class="text-link" href="/c/places-cultural">카테고리 전체 순위 ${icon("chevron", "ic-xs")}</a></section>
      </aside>
    </div>
  </div>`;
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: `${rm.name} 주말 코스`, url: abs(`/r/${regionSlug}`), inLanguage: "ko-KR" };
  return layout({ title, description, path: `/r/${regionSlug}`, ogImage: `/og/home.png`, body, jsonLd: ld, meta, pageClass: "page-region" });
}

export function renderAboutPage(snap) {
  const meta = snap.meta;
  const title = `데이터·출처·동작 방식 — 코스메이트는 이렇게 만듭니다 | GenRank.com`;
  const description = `코스메이트가 GenRank.com API v2, Open-Meteo 날씨, OpenStreetMap 좌표, Haversine 최단 동선, Cloudflare Cache API 주간 갱신을 어떻게 엮는지 정리했습니다.`;
  const body = `<section class="hero hero-sub"><div class="wrap">
    <nav class="crumbs" aria-label="현재 위치"><a href="/">홈</a>${icon("chevron", "ic-xs")}<span>데이터·출처</span></nav>
    <p class="eyebrow">데이터 · 출처 · 동작 방식</p>
    <h1>코스메이트는 이렇게 만듭니다</h1>
    <p class="lede">AI 6곳의 추천은 그대로 두고, 그 위에 실제 날씨·지도 좌표·이동 거리·주간 갱신을 얹어 “오늘 바로 갈 수 있는 하루 코스”로 바꿉니다.</p>
  </div></section>
  <div class="wrap sub-wrap about-wrap">
    <section class="about-card">
      <h2 class="section-title">1. 데이터 출처</h2>
      <ul class="about-list">
        <li><strong>GenRank.com API v2</strong> — ChatGPT·Claude·Gemini·네이버 AI 등 AI 6곳의 브랜드·장소 추천 순위와 질문별 원문 응답. ${esc(meta.edition_label)} · 방법론 v${esc(meta.methodology_version)} 기준. <a href="https://www.genrank.com/api/v2/docs.md" target="_blank" rel="noopener">API 문서 ${icon("external", "ic-xs")}</a></li>
        <li><strong>Open-Meteo</strong> — 주말 최고·최저기온, 날씨 코드, 강수확률 예보(무료, API 키 없음).</li>
        <li><strong>OpenStreetMap Nominatim</strong> — 장소 좌표 지오코딩. 정확한 좌표가 없는 작은 가게는 AI 응답 본문의 동네 언급(예: 광안리, 성수)으로 동네 기준 좌표를 씁니다. 지도 타일 © OpenStreetMap contributors.</li>
      </ul>
    </section>
    <section class="about-card">
      <h2 class="section-title">2. 사용한 GenRank API v2 경로</h2>
      <div class="table-wrap"><table class="api-table">
        <thead><tr><th>경로</th><th>쓰임</th></tr></thead>
        <tbody>
          <tr><td><code>GET /regions?language=ko</code></td><td>지역 목록과 (카테고리, 지역) 측정 여부 확인</td></tr>
          <tr><td><code>GET /categories?language=ko</code></td><td>카테고리 트리·리더·질문 수 확인</td></tr>
          <tr><td><code>GET /runs?language=ko</code></td><td>주차별 측정 완료 상태 — 새 주 측정이 끝났는지 확인해 갱신</td></tr>
          <tr><td><code>GET /categories/{key}/questions?language=ko</code></td><td>지역·카테고리별 질문 슬러그와 공개 게이트 확인</td></tr>
          <tr><td><code>GET /questions/{slug}/results?language=ko</code></td><td>질문별 AI 6곳 원문 응답·언급 엔티티·인용 출처·4주 셀</td></tr>
          <tr><td><code>GET /categories/{key}/rankings?language=ko</code></td><td>관광 명소·문화 명소·해변·국립공원·카페·식당·스터디카페·캠핑장 순위</td></tr>
        </tbody>
      </table></div>
    </section>
    <section class="about-card">
      <h2 class="section-title">3. 코스를 짜는 방법</h2>
      <ol class="about-list ordered">
        <li><strong>질문별 합의 순위</strong> — 6개 모델 응답을 모아 “몇 곳이 언급했는지, 몇 곳이 1순위로 꼽았는지, 평균 순위”로 점수를 매깁니다.</li>
        <li><strong>지역 반경 필터</strong> — 전국 카테고리 순위에서 해당 지역 중심 반경 안(& 서울 30km, 부산 45km, 제주 65km, 대구 40km, 인천 40km, 대전 32km)의 장소만 후보로 씁니다.</li>
        <li><strong>테마별 5개 역할</strong> — 오전 명소 → 점심 → 카페 → 전시·실내·야외 나들이 → 저녁. 테마마다 후보 풀과 시간 제약이 다릅니다.</li>
        <li><strong>Haversine 최단 동선</strong> — 후보 조합마다 5! 순열을 모두 계산해 의미 있는 시간 제약을 지키는 최단 경로를 고르고, GenRank 추천 순서와 비교해 절약 거리를 보여 줍니다.</li>
        <li><strong>날씨 맞춤</strong> — 비 오는 날 테마는 실내 장소만으로 짜고, 다른 테마는 주말 강수확률과 실내·야외 비중을 함께 표시합니다.</li>
      </ol>
    </section>
    <section class="about-card">
      <h2 class="section-title">4. 캐시와 주간 갱신</h2>
      <p>GenRank API 키는 하루 100회·분당 10회 한도가 있어, 모든 질문 응답을 <code>snapshot.json</code>으로 정리해 Worker에 함께 배포합니다. Cloudflare Cache API에는 날씨(3시간), 주차 확인(1시간), 새 주차 질문 응답(7일)을 저장합니다. <code>/runs?language=ko</code>가 “완료된 새 주차”를 알리면 그 주차의 질문을 다시 불러와 합의 순위를 즉시 다시 계산하고, <strong>429 · 503 · 네트워크 오류</strong> 때는 직전 정상 응답을 “캐시 데이터로 표시 중” 안내와 함께 보여 줍니다.</p>
    </section>
    <section class="about-card">
      <h2 class="section-title">5. 한계와 주의</h2>
      <p>GenRank.com 순위는 주간 측정 시점의 AI 응답을 집계한 값이며 실제 방문 후기가 아닙니다. 작은 가게는 OpenStreetMap에 좌표가 없어 동네·시 중심 좌표로 표시될 수 있고, 지도 위 거리는 직선거리(Haversine)에 도로 굴곡 계수를 곱한 추정치입니다. 영업시간·휴무·입장료는 방문 전에 한 번 더 확인하세요.</p>
      <p class="about-source">출처: <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a> · ${esc(meta.edition_label)} · 생성 ${esc(meta.generated_at)}</p>
    </section>
  </div>`;
  const ld = { "@context": "https://schema.org", "@type": "AboutPage", name: "코스메이트 데이터·출처", url: abs("/about"), inLanguage: "ko-KR" };
  return layout({ title, description, path: "/about", ogImage: "/og/home.png", body, jsonLd: ld, meta, pageClass: "page-about" });
}

export function render404(snap) {
  const meta = snap.meta;
  const body = `<section class="hero hero-sub"><div class="wrap">
    <p class="eyebrow">404</p>
    <h1>찾으시는 코스를 찾지 못했어요</h1>
    <p class="lede">주소를 다시 확인하거나, 아래에서 지역과 테마를 골라 보세요.</p>
    <p class="hero-cta"><a class="btn btn-primary" href="/">홈에서 서울 데이트 코스 보기</a></p>
  </div></section>
  <div class="wrap sub-wrap">${moreCourses("seoul", "date", snap)}</div>`;
  return layout({ title: "페이지를 찾을 수 없어요 | 코스메이트", description: "요청하신 페이지가 없습니다. 코스메이트 홈에서 지역과 테마를 골라 주말 코스를 확인하세요.", path: "/404", ogImage: "/og/home.png", body, meta, noindex: true, pageClass: "page-404" });
}

export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.baseUrl}/sitemap.xml\n`;
}

export function renderSitemap(snap) {
  const lastmod = snap.meta.week_start;
  const urls = [{ loc: "/", pr: "1.0" }];
  for (const r of REGION_ORDER) {
    urls.push({ loc: `/r/${r}`, pr: "0.8" });
    for (const t of THEME_ORDER) urls.push({ loc: `/course/${r}/${t}`, pr: "0.9" });
  }
  for (const k of CATEGORY_ORDER) urls.push({ loc: `/c/${k}`, pr: "0.7" });
  urls.push({ loc: "/about", pr: "0.4" });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(SITE.baseUrl + u.loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>${u.pr}</priority></url>`).join("\n")}\n</urlset>\n`;
}

export function renderOgSvg({ title, sub, kicker }) {
  const t = esc(title || "코스메이트").slice(0, 80);
  const s = esc(sub || "").slice(0, 120);
  const k = esc(kicker || "GenRank.com").slice(0, 80);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#FAF9F6"/>
    <rect x="0" y="0" width="1200" height="14" fill="#E11D48"/>
    <text x="72" y="112" font-family="Pretendard, Noto Sans KR, sans-serif" font-size="30" font-weight="700" fill="#E11D48">${k}</text>
    <text x="72" y="250" font-family="Pretendard, Noto Sans KR, sans-serif" font-size="72" font-weight="800" fill="#18181B">${t}</text>
    <text x="72" y="330" font-family="Pretendard, Noto Sans KR, sans-serif" font-size="34" font-weight="500" fill="#52525B">${s}</text>
    <circle cx="88" cy="500" r="14" fill="#18181B"/><circle cx="300" cy="500" r="14" fill="#18181B"/>
    <path d="M120 492 C 190 470, 220 530, 276 500" stroke="#E11D48" stroke-width="8" fill="none" stroke-linecap="round"/>
    <text x="1128" y="590" text-anchor="end" font-family="Pretendard, Noto Sans KR, sans-serif" font-size="28" font-weight="700" fill="#18181B">코스메이트 · CourseMate</text>
  </svg>`;
}
