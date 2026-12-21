/* 코스메이트 client (2차): 지도, 조건·동네 검색, 장소 교체, 고정, 순서·빼기, URL 동기화, 저장·복사·공유. */
(function () {
  "use strict";
  var dataEl = document.getElementById("course-data");
  if (!dataEl) return;
  var course;
  try { course = JSON.parse(dataEl.textContent); } catch (e) { return; }

  var SAVED_KEY = "coursemate.saved.v1";
  var cond = course.conditions || { count: 5, radius: "all" };
  var allowedPos = course.allowedPos || [];
  var planLen = (course.plan || []).length || course.stops.length;
  var orig = course.stops.map(function (s, i) { s._orig = i; return s; });
  var stops = orig.map(function (s) { return Object.assign({}, s); });
  var times = course.times || ["10:30", "12:30", "14:30", "16:30", "18:30"];
  var modified = !!course.restored;
  var pinned = cond.pick || null;
  var openSwap = null;
  var isCoursePage = location.pathname.indexOf("/course/") === 0;

  function josa(w, a, b) { var ch = String(w || "").trim().slice(-1); var c = ch.charCodeAt(0); if (!(c >= 0xAC00 && c <= 0xD7A3)) return b; return (c - 0xAC00) % 28 ? a : b; }
  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function haversineKm(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var p1 = a.lat * rad, p2 = b.lat * rad, dp = (b.lat - a.lat) * rad, dl = (b.lon - a.lon) * rad;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function pathKm(arr) { var km = 0; for (var i = 1; i < arr.length; i++) km += haversineKm(arr[i - 1], arr[i]); return km; }
  function legInfo(km) {
    var routeKm = km * 1.28;
    if (km < 1.6) return { label: "도보", minutes: Math.max(3, Math.round(routeKm / 4.4 * 60)) };
    return { label: "차량", minutes: Math.max(5, Math.round(routeKm / 22 * 60)) };
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  function allowedFor(stop, pos, n) {
    if (n !== planLen || !allowedPos.length) return true;
    var a = allowedPos[stop.planIndex];
    if (!a) return true;
    return a.indexOf(pos) >= 0;
  }

  function shortestOrder(list) {
    var n = list.length;
    if (n <= 1) return { order: list.map(function (_, i) { return i; }), km: 0 };
    var dist = [];
    for (var i = 0; i < n; i++) { dist.push([]); for (var j = 0; j < n; j++) dist[i].push(i === j ? 0 : haversineKm(list[i], list[j])); }
    function run(useConstraints) {
      var best = null;
      var arr = list.map(function (_, i) { return i; });
      function permute(k) {
        if (k === n) {
          if (useConstraints) {
            for (var p = 0; p < n; p++) { if (!allowedFor(list[arr[p]], p, n)) return; }
          }
          var km = 0; for (var q = 1; q < n; q++) km += dist[arr[q - 1]][arr[q]];
          if (!best || km < best.km - 1e-9) best = { order: arr.slice(), km: km };
          return;
        }
        for (var i2 = k; i2 < n; i2++) { var t = arr[k]; arr[k] = arr[i2]; arr[i2] = t; permute(k + 1); t = arr[k]; arr[k] = arr[i2]; arr[i2] = t; }
      }
      permute(0);
      return best;
    }
    return run(true) || run(false) || { order: list.map(function (_, i) { return i; }), km: pathKm(list) };
  }

  /* ---------- URL 동기화 ---------- */
  function orderString() {
    return stops.map(function (s) { return s.shortId + "_" + (s.roleCode || roleCodeOf(s.role)); }).join("-");
  }
  function roleCodeOf(role) {
    var map = { landmark: "lm", lunch: "ln", cafe: "cf", culture: "cu", dinner: "dn", indoor: "in", quiet: "qt", family: "fm", camp: "cp" };
    return map[role] || "lm";
  }
  function buildUrl(withOrder) {
    var p = new URLSearchParams();
    if (cond.area) { p.set("area", cond.area); p.set("radius", cond.radius || "2"); }
    if (cond.count && Number(cond.count) !== 5) p.set("count", String(cond.count));
    if (cond.indoor) p.set("indoor", "1");
    if (cond.walk) p.set("walk", "1");
    if (cond.cafe2) p.set("cafe", "2");
    if (pinned) p.set("pick", pinned);
    if (withOrder && (modified || course.restored)) p.set("order", orderString());
    var qs = p.toString();
    return location.origin + "/course/" + course.region.slug + "/" + course.theme.slug + (qs ? "?" + qs : "");
  }
  function syncUrl() {
    var url = buildUrl(true);
    try {
      var rel = url.replace(location.origin, "");
      if (rel !== location.pathname + location.search) history.replaceState(null, "", rel);
    } catch (e) { /* ignore */ }
  }

  /* ---------- toast ---------- */
  var toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite");
  document.body.appendChild(toastEl);
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2600);
  }

  /* ---------- map ---------- */
  var map = null, mapLayer = null, mapReady = false;
  function initMap() {
    var el = document.getElementById("map");
    if (!el) return;
    if (typeof window.L === "undefined") { showMapFallback(); return; }
    try {
      map = window.L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
      window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      mapLayer = window.L.layerGroup().addTo(map);
      mapReady = true;
    } catch (e) { showMapFallback(); }
  }
  function showMapFallback() {
    var el = document.getElementById("map"), fb = document.getElementById("map-fallback");
    if (el) el.style.display = "none";
    if (fb) fb.hidden = false;
  }
  function renderMap() {
    if (!mapReady) return;
    var L = window.L;
    mapLayer.clearLayers();
    var hub = course.filter && course.filter.hub;
    var rkm = course.filter && course.filter.radiusApplied ? course.filter.radiusKm : null;
    if (hub && rkm) {
      L.circle([hub.lat, hub.lon], { radius: rkm * 1000, color: "#E11D48", weight: 1.5, dashArray: "5 5", fillColor: "#E11D48", fillOpacity: 0.04, interactive: false }).addTo(mapLayer);
      L.circleMarker([hub.lat, hub.lon], { radius: 5, color: "#E11D48", weight: 2, fillColor: "#FFFFFF", fillOpacity: 1, interactive: false }).addTo(mapLayer);
    }
    if (!stops.length) return;
    var latlngs = stops.map(function (s) { return [s.lat, s.lon]; });
    L.polyline(latlngs, { color: "#E11D48", weight: 3, opacity: 0.85 }).addTo(mapLayer);
    stops.forEach(function (s, i) {
      var icon = L.divIcon({ className: "map-pin" + (s.indoor ? " is-indoor" : "") + (pinned && pinned === s.shortId ? " is-pinned" : ""), html: "<span>" + (i + 1) + "</span>", iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
      L.marker([s.lat, s.lon], { icon: icon, title: s.name, keyboard: false })
        .bindPopup("<strong>" + esc(s.name) + "</strong><br>" + esc(s.roleLabel) + " · " + (s.indoor ? "실내" : "야외"))
        .addTo(mapLayer);
    });
    if (latlngs.length === 1) map.setView(latlngs[0], 14);
    else map.fitBounds(L.latLngBounds(latlngs), { padding: [28, 28], maxZoom: 14 });
  }

  /* ---------- html helpers ---------- */
  var PIN_SVG = '<svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>';
  var SWAP_SVG = '<svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/></svg>';
  var UP_SVG = '<svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  var DOWN_SVG = '<svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
  var X_SVG = '<svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var CHEV_SVG = '<svg class="ic ic-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  function navLinksHtml(nav) {
    var out = "";
    [["카카오맵", nav.kakao], ["네이버지도", nav.naver], ["Google Maps", nav.google]].forEach(function (p) {
      out += '<a class="btn btn-sm" href="' + esc(p[1]) + '" target="_blank" rel="noopener">' + PIN_SVG + "<span>" + p[0] + "</span></a>";
    });
    return out;
  }
  function modelPicksHtml(s) {
    if (!s.modelPicks || !s.modelPicks.length) return "";
    var rows = s.modelPicks.map(function (mp) {
      var top = mp.top
        ? '<a href="https://www.genrank.com/ko-kr/e/' + encodeURIComponent(mp.top.slug) + '" target="_blank" rel="noopener">' + esc(mp.top.name) + "</a>"
        : '<span class="mp-none">' + (mp.status === "empty" ? "응답 없음" : "순위 없음") + "</span>";
      return '<li><span class="mp-model">' + esc(mp.modelName) + "</span>" + top + "</li>";
    }).join("");
    return '<details class="stop-details"><summary>' + CHEV_SVG + "<span>AI 6곳 각자가 1순위로 꼽은 곳</span></summary><ul class=\"model-picks\">" + rows + "</ul></details>";
  }
  function badgesHtml(s) {
    if (s.kind === "question") {
      return '<span class="pick-badge"><span>AI 6곳 중 ' + s.mentions + "곳 언급" + (s.rank1 ? " · " + s.rank1 + "곳 1순위" : "") + '</span></span><span class="pick-models">' + esc((s.pickModels || []).join(" · ")) + "</span>";
    }
    var delta = (typeof s.prev === "number" && s.prev !== s.rank)
      ? '<span class="rank-delta">' + (s.prev > s.rank ? "↑" : "↓") + Math.abs(s.prev - s.rank) + "계단</span>" : "";
    return '<span class="pick-badge"><span>GenRank 「' + esc(s.categoryName) + "」 " + s.rank + "위 " + delta + '</span></span><span class="pick-models">점수 ' + Number(s.rankScore).toFixed(1) + "</span>";
  }
  function swapPanelHtml(idx) {
    var s = stops[idx];
    if (!s) return "";
    var list = (course.swap && course.swap[s.planIndex]) || [];
    var curSid = s.shortId;
    list = list.filter(function (c) { return c.shortId !== curSid && c.id !== s.id; });
    var prevStop = stops[idx - 1], nextStop = stops[idx + 1];
    var rows = list.map(function (c) {
      var neigh = null;
      if (prevStop) neigh = { name: "앞 장소", km: haversineKm(prevStop, c) };
      else if (nextStop) neigh = { name: "다음 장소", km: haversineKm(c, nextStop) };
      var distTxt = neigh ? neigh.name + "에서 " + round1(neigh.km) + "km" : "";
      var areaTxt = "";
      if (c.distHub != null) areaTxt = (c.inRadius ? "반경 안 · " : "반경 밖 · ") + "거점 " + round1(c.distHub) + "km";
      return '<li class="swap-item">' +
        '<div class="swap-main">' +
        '<span class="swap-name">' + esc(c.name) + '</span>' +
        '<span class="swap-tags"><span class="tag tag-io ' + (c.indoor ? "is-in" : "is-out") + '">' + (c.indoor ? "실내" : "야외") + "</span>" +
        '<span class="swap-badge">' + (c.kind === "question" ? "AI 6곳 중 " + c.mentions + "곳 언급" + (c.rank1 ? " · " + c.rank1 + "곳 1순위" : "") : "GenRank " + esc(c.categoryName) + " " + c.rank + "위") + "</span></span>" +
        '<span class="swap-meta">' + esc([distTxt, areaTxt].filter(Boolean).join(" · ")) + "</span>" +
        "</div>" +
        '<button type="button" class="btn btn-sm btn-choose" data-act="choose" data-idx="' + idx + '" data-sid="' + esc(c.shortId) + '">이곳으로 바꾸기</button>' +
        "</li>";
    }).join("");
    if (!rows) rows = '<li class="swap-empty">이 조건에서 바꿀 수 있는 다른 후보가 없어요. 동네·반경을 넓히거나 조건을 풀어 보세요.</li>';
    return '<div class="swap-panel" role="region" aria-label="' + esc(s.name) + ' 대신 넣을 후보">' +
      '<div class="swap-head"><strong>' + esc(s.roleLabel) + ' 자리 — 다른 곳으로 바꾸기</strong><button type="button" class="swap-close" data-act="swap-close" aria-label="후보 닫기">' + X_SVG + "</button></div>" +
      '<p class="swap-sub">현재 지역·반경·조건에 맞는 GenRank 상위 후보예요. 고르면 이동 거리·지도·동선 요약이 바로 다시 계산됩니다.</p>' +
      '<ul class="swap-list">' + rows + "</ul></div>";
  }

  function stopHtml(s, idx, total, leg) {
    var io = s.indoor ? "실내" : "야외";
    var isPinned = !!pinned && pinned === s.shortId;
    var srcQ = s.kind === "question"
      ? '<a href="' + esc(s.questionUrl) + '" target="_blank" rel="noopener">GenRank 질문 「' + esc(s.questionText) + '」</a>'
      : '<a href="' + esc(s.categoryUrl) + '" target="_blank" rel="noopener">GenRank 「' + esc(s.categoryName) + "」 순위 " + s.rank + "위</a>";
    var prec = { exact: "OSM 정확 좌표", neighborhood: "OSM 동네 기준", city: "시 중심 기준" }[s.precision] || "좌표 근사";
    var meta = '<div class="stop-meta"><span class="stop-meta-item">' + srcQ + '</span><span class="stop-meta-item"><a href="/c/' + esc(s.categoryKey) + '">' + esc(s.categoryName) + '</a></span><span class="stop-meta-item">위치: ' + esc(prec) + (s.coordLabel ? " · " + esc(s.coordLabel) : "") + "</span></div>";
    var html = '<li class="stop' + (isPinned ? " is-pinned" : "") + '" data-stop-id="' + esc(s.id) + '" data-short-id="' + esc(s.shortId) + '" data-role="' + esc(s.role) + '" data-plan="' + s.planIndex + '">' +
      '<div class="stop-time"><span class="stop-clock">' + esc(times[idx] || s.time || "") + '</span><span class="stop-dur">' + s.dur + "분</span></div>" +
      '<div class="stop-rail"><span class="stop-num">' + (idx + 1) + "</span>" + (idx < total - 1 ? '<span class="stop-line"></span>' : "") + "</div>" +
      '<div class="stop-body">' +
      '<div class="stop-kicker"><span class="tag tag-role">' + esc(s.roleLabel) + '</span><span class="tag tag-io ' + (s.indoor ? "is-in" : "is-out") + '">' + io + "</span>" + (isPinned ? '<span class="tag tag-pin">' + PIN_SVG + " 꼭 갈 곳</span>" : "") + "</div>" +
      '<h3 class="stop-name"><a href="' + esc(s.entityUrl) + '" target="_blank" rel="noopener">' + esc(s.name) + "</a></h3>" +
      '<p class="stop-evidence">' + esc(s.evidence) + "</p>" +
      '<div class="stop-pickrow">' + badgesHtml(s) + "</div>" + meta +
      '<div class="stop-actions">' + navLinksHtml(s.nav) +
      '<span class="stop-order-actions">' +
      '<button type="button" class="icon-btn icon-btn-text js-swap" data-act="swap" data-idx="' + idx + '" aria-expanded="' + (openSwap === idx ? "true" : "false") + '" aria-label="' + esc(s.name) + ' 다른 곳으로 바꾸기">' + SWAP_SVG + "<span>다른 곳으로 바꾸기</span></button>" +
      '<button type="button" class="icon-btn js-pin' + (isPinned ? " is-on" : "") + '" data-act="pin" data-idx="' + idx + '" aria-pressed="' + (isPinned ? "true" : "false") + '" aria-label="' + esc(s.name) + ' 꼭 갈 곳으로 고정" title="꼭 갈 곳으로 고정">' + PIN_SVG + "</button>" +
      '<button type="button" class="icon-btn js-up" data-act="up" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 위로 이동" title="위로 이동"' + (idx === 0 ? " disabled" : "") + ">" + UP_SVG + "</button>" +
      '<button type="button" class="icon-btn js-down" data-act="down" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 아래로 이동" title="아래로 이동"' + (idx === total - 1 ? " disabled" : "") + ">" + DOWN_SVG + "</button>" +
      '<button type="button" class="icon-btn js-remove" data-act="remove" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 코스에서 빼기" title="빼기">' + X_SVG + "</button>" +
      "</span></div>" + modelPicksHtml(s) + (openSwap === idx ? swapPanelHtml(idx) : "") + "</div></li>";
    if (leg) {
      html += '<li class="leg" aria-hidden="true"><div class="leg-time"></div><div class="leg-rail"><span class="leg-dot"></span></div><div class="leg-text"><span>' + leg.km.toFixed(1) + " km · " + esc(leg.label) + " 약 " + leg.minutes + "분</span></div></li>";
    }
    return html;
  }

  function computeLegs() {
    var legs = [];
    for (var i = 1; i < stops.length; i++) {
      var km = haversineKm(stops[i - 1], stops[i]);
      var info = legInfo(km);
      legs.push({ km: Math.round(km * 100) / 100, label: info.label, minutes: info.minutes });
    }
    return legs;
  }

  function render() {
    var timeline = document.getElementById("timeline");
    var empty = document.getElementById("timeline-empty");
    if (!timeline) return;
    var legs = computeLegs();
    timeline.innerHTML = stops.map(function (s, i) { return stopHtml(s, i, stops.length, legs[i] || null); }).join("");
    timeline.hidden = stops.length === 0;
    if (empty) empty.hidden = stops.length !== 0;

    var totalRaw = 0; for (var i = 1; i < stops.length; i++) totalRaw += haversineKm(stops[i - 1], stops[i]);
    var totalEl = document.getElementById("sum-total");
    if (totalEl) totalEl.textContent = round1(totalRaw).toFixed(1) + " km";
    var savedEl = document.getElementById("sum-saved");
    var sum = course.summary || {};
    if (savedEl) {
      if (stops.length < 2) {
        savedEl.textContent = "장소가 1곳 이하라 이동 거리가 없어요";
      } else if (modified) {
        var diff = round1(totalRaw) - (typeof sum.totalKm === "number" ? sum.totalKm : round1(totalRaw));
        savedEl.textContent = "현재 순서 그대로 이동하면 " + round1(totalRaw).toFixed(1) + " km" + (Math.abs(diff) >= 0.1 ? (diff > 0 ? " (+" + diff.toFixed(1) + " km)" : " (-" + Math.abs(diff).toFixed(1) + " km)") : " · 기준 코스와 같아요");
      } else if (sum.savedKm > 0.05) {
        savedEl.textContent = "최단 동선 정렬로 " + Number(sum.savedKm).toFixed(1) + " km · 약 " + sum.savedMinutes + "분 절약";
      } else {
        savedEl.textContent = "지금 순서가 기준 코스예요 — ‘최단 동선으로 정렬’로 더 줄일 수 있어요";
      }
    }
    var indoor = stops.filter(function (s) { return s.indoor; }).length;
    var pct = stops.length ? Math.round(indoor / stops.length * 100) : 0;
    var ioEl = document.getElementById("sum-io");
    if (ioEl) ioEl.textContent = "실내 " + indoor + "곳 · 야외 " + (stops.length - indoor) + "곳 (" + pct + "% 실내)";
    var bar = document.getElementById("sum-bar-in");
    if (bar) bar.style.width = pct + "%";

    renderMap();
    renderSaveButton();
  }

  function setStatus(msg) {
    var el = document.getElementById("toolbar-status");
    if (el) el.textContent = msg;
  }

  /* ---------- timeline events ---------- */
  var timeline = document.getElementById("timeline");
  if (timeline) {
    timeline.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest("button[data-act]") : null;
      if (!btn) return;
      var act = btn.getAttribute("data-act");
      var idx = parseInt(btn.getAttribute("data-idx"), 10);
      if (act === "swap-close") { openSwap = null; render(); setStatus("후보 목록을 닫았어요."); return; }
      if (act === "choose") {
        var sid = btn.getAttribute("data-sid");
        chooseSwap(idx, sid);
        return;
      }
      if (isNaN(idx)) return;
      if (act === "swap") {
        openSwap = openSwap === idx ? null : idx;
        render();
        if (openSwap === idx) {
          var panel = timeline.querySelector(".swap-panel");
          if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
          setStatus("‘" + stops[idx].name + "’ 대신 넣을 후보를 골라 보세요.");
        } else setStatus("후보 목록을 닫았어요.");
        return;
      }
      if (act === "pin") {
        var s = stops[idx];
        if (pinned === s.shortId) { pinned = null; setStatus("‘" + s.name + "’ 고정을 풀었어요."); toast("꼭 갈 곳 고정을 풀었어요"); }
        else { pinned = s.shortId; setStatus("‘" + s.name + "’" + josa(s.name, "을", "를") + " 꼭 갈 곳으로 고정했어요. 다른 조건으로 다시 짜도 이곳은 그대로 남아요."); toast("꼭 갈 곳으로 고정했어요"); }
        openSwap = null; render(); syncUrl(); updateConditionLinks(); return;
      }
      if (act === "up" && idx > 0) {
        var t = stops[idx - 1]; stops[idx - 1] = stops[idx]; stops[idx] = t;
        modified = true; openSwap = null; render(); syncUrl(); setStatus("순서를 바꿨어요. 이동 거리와 동선을 다시 계산했습니다.");
      } else if (act === "down" && idx < stops.length - 1) {
        var t2 = stops[idx + 1]; stops[idx + 1] = stops[idx]; stops[idx] = t2;
        modified = true; openSwap = null; render(); syncUrl(); setStatus("순서를 바꿨어요. 이동 거리와 동선을 다시 계산했습니다.");
      } else if (act === "remove") {
        var removed = stops.splice(idx, 1)[0];
        if (pinned === removed.shortId) pinned = null;
        modified = true; openSwap = null; render(); syncUrl(); updateConditionLinks();
        setStatus("‘" + removed.name + "’" + josa(removed.name, "을", "를") + " 코스에서 뺐어요. 남은 " + stops.length + "곳으로 동선을 다시 계산했습니다. ‘원래 순서로’를 누르면 되돌아와요.");
      }
    });
  }

  function updatePinBadge(s) {
    var el = document.getElementById("builder-pin");
    if (!el) return;
    var txt = el.querySelector("span");
    if (pinned && s) { el.hidden = false; if (txt) txt.textContent = "꼭 갈 곳: " + s.name; }
    else { el.hidden = true; if (txt) txt.textContent = "꼭 갈 곳: "; }
  }
  function updateConditionLinks() {
    var name = null;
    for (var i = 0; i < stops.length; i++) if (pinned && stops[i].shortId === pinned) { name = stops[i].name; break; }
    updatePinBadge(name ? { name: name } : null);
    var links = document.querySelectorAll(".builder a[href], .selector a[href]");
    for (var j = 0; j < links.length; j++) {
      var a = links[j];
      var raw = a.getAttribute("href") || "";
      if (raw.indexOf("/course/") !== 0) continue;
      if (a.classList.contains("b-reset")) continue;
      try {
        var u = new URL(raw, location.origin);
        var sameRegion = u.pathname.indexOf("/course/" + course.region.slug + "/") === 0;
        if (sameRegion && pinned) u.searchParams.set("pick", pinned); else u.searchParams.delete("pick");
        a.setAttribute("href", u.pathname + (u.search ? u.search : ""));
      } catch (e) { /* ignore */ }
    }
  }

  function chooseSwap(idx, sid) {
    var cur = stops[idx];
    if (!cur) return;
    if (pinned && pinned === cur.shortId) { toast("꼭 갈 곳으로 고정된 장소예요. 먼저 고정을 풀어 주세요."); return; }
    var options = (course.swap && course.swap[cur.planIndex]) || [];
    var cand = null;
    for (var i = 0; i < options.length; i++) if (options[i].shortId === sid) { cand = options[i]; break; }
    if (!cand) return;
    var next = Object.assign({}, cand);
    next.role = cur.role; next.roleLabel = cur.roleLabel; next.planIndex = cur.planIndex; next.roleCode = cur.roleCode; next.dur = cur.dur;
    next.time = times[idx];
    var oldName = cur.name;
    stops[idx] = next;
    modified = true; openSwap = null;
    // 새 장소가 타임라인 다른 곳과 겹치면 안내
    render(); syncUrl();
    var total = round1((function () { var s = 0; for (var k = 1; k < stops.length; k++) s += haversineKm(stops[k - 1], stops[k]); return s; })());
    setStatus("‘" + oldName + "’" + josa(oldName, "을", "를") + " ‘" + next.name + "’" + josa(next.name, "으로", "로") + " 바꿨어요. 총 이동 " + total.toFixed(1) + " km로 다시 계산했습니다.");
    toast("‘" + next.name + "’" + josa(next.name, "으로", "로") + " 바꿨어요");
  }

  var btnOptimize = document.getElementById("btn-optimize");
  if (btnOptimize) btnOptimize.addEventListener("click", function () {
    if (stops.length < 2) { toast("정렬할 장소가 부족해요"); return; }
    var res = shortestOrder(stops);
    stops = res.order.map(function (i) { return stops[i]; });
    modified = true; openSwap = null; render(); syncUrl();
    setStatus("Haversine 최단 동선으로 정렬했어요 — 총 " + round1(res.km).toFixed(1) + " km.");
    toast("최단 동선으로 정렬했어요");
  });

  var btnReset = document.getElementById("btn-reset");
  if (btnReset) btnReset.addEventListener("click", function () {
    stops = orig.map(function (s) { return Object.assign({}, s); });
    modified = false; openSwap = null; render(); syncUrl();
    setStatus("처음 추천 코스로 되돌렸어요.");
    toast("원래 추천 코스로 되돌렸어요");
  });

  /* ---------- hub search filter ---------- */
  var hubSearch = document.getElementById("hub-search");
  if (hubSearch) {
    var hubChips = Array.prototype.slice.call(document.querySelectorAll("#hub-chips .chip-hub"));
    var emptyEl = document.getElementById("hub-search-empty");
    hubSearch.addEventListener("input", function () {
      var q = hubSearch.value.replace(/\s+/g, "").toLowerCase();
      var visible = 0;
      hubChips.forEach(function (a) {
        var label = (a.getAttribute("data-hub-label") || "").replace(/\s+/g, "").toLowerCase();
        var isAll = label === "지역전체";
        var show = !q || isAll || label.indexOf(q) >= 0;
        a.hidden = !show;
        a.style.display = show ? "" : "none";
        if (show && !isAll) visible++;
      });
      if (emptyEl) emptyEl.hidden = !(q && visible === 0);
    });
  }

  /* ---------- save ---------- */
  function readSaved() {
    try { var raw = localStorage.getItem(SAVED_KEY); var arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
  }
  function writeSaved(arr) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }
  function saveKeyUrl() {
    return location.origin + "/course/" + course.region.slug + "/" + course.theme.slug + (cond.area ? "?area=" + encodeURIComponent(cond.area) + "&radius=" + encodeURIComponent(cond.radius || "2") : "");
  }
  function isSaved() {
    var base = buildUrl(false).split("?")[0];
    var condPart = cond.area ? "area=" + cond.area : "";
    return readSaved().some(function (x) {
      if (!x.url) return false;
      var sameBase = x.url.split("?")[0] === base;
      if (!sameBase) return false;
      if (!cond.area) return x.url.indexOf("area=") < 0;
      return x.url.indexOf(condPart) >= 0;
    });
  }
  function renderSaveButton() {
    var btn = document.getElementById("btn-save");
    if (!btn) return;
    var on = isSaved();
    btn.classList.toggle("is-saved", on);
    btn.querySelector("span").textContent = on ? "저장됨" : "내 코스 저장";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function renderSaved() {
    var sec = document.getElementById("saved-section"), list = document.getElementById("saved-list");
    if (!sec || !list) return;
    var arr = readSaved();
    sec.hidden = arr.length === 0;
    list.innerHTML = arr.map(function (x) {
      return '<li><div><a class="saved-title" href="' + esc(x.url) + '">' + esc(x.title) + '</a><span class="saved-meta">' + (x.stops ? x.stops.length + "곳 · " : "") + esc(x.savedAt || "") + '</span></div><button type="button" class="saved-remove" data-url="' + esc(x.url) + '">빼기</button></li>';
    }).join("");
  }
  var listEl = document.getElementById("saved-list");
  if (listEl) listEl.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest(".saved-remove") : null;
    if (!btn) return;
    var url = btn.getAttribute("data-url");
    writeSaved(readSaved().filter(function (x) { return x.url !== url; }));
    renderSaved(); renderSaveButton();
    toast("내 코스에서 뺐어요");
  });
  var btnSave = document.getElementById("btn-save");
  if (btnSave) btnSave.addEventListener("click", function () {
    var url = buildUrl(true);
    var arr = readSaved();
    var key = cond.area ? url.split("?")[0] + "?area=" + cond.area : url.split("?")[0];
    var existingIdx = -1;
    for (var i = 0; i < arr.length; i++) {
      var u = arr[i].url || "";
      var uBase = u.split("?")[0];
      if (uBase !== url.split("?")[0]) continue;
      if (!cond.area && u.indexOf("area=") < 0) { existingIdx = i; break; }
      if (cond.area && u.indexOf("area=" + cond.area) >= 0) { existingIdx = i; break; }
    }
    if (existingIdx >= 0) {
      arr.splice(existingIdx, 1);
      writeSaved(arr); toast("내 코스에서 뺐어요");
    } else {
      var now = new Date();
      var stamp = now.getFullYear() + "." + String(now.getMonth() + 1).padStart(2, "0") + "." + String(now.getDate()).padStart(2, "0") + " 저장";
      var label = course.region.name + " " + course.theme.name + (cond.areaName ? " · " + cond.areaName : "") + " · " + stops.length + "곳";
      arr.unshift({ url: url, title: label, stops: stops.map(function (s) { return s.name; }), savedAt: stamp });
      writeSaved(arr.slice(0, 30)); toast("내 코스에 저장했어요");
    }
    renderSaved(); renderSaveButton();
  });

  /* ---------- copy & share ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
    } catch (e) { return false; }
  }
  var btnCopy = document.getElementById("btn-copy");
  if (btnCopy) btnCopy.addEventListener("click", function () {
    var url = buildUrl(true);
    copyText(url).then(function (ok) {
      toast(ok ? "코스 URL을 복사했어요" : "복사가 막혀 있어요. 주소창의 URL을 복사해 주세요.");
      setStatus("고유 코스 URL: " + url);
    });
  });
  var btnShare = document.getElementById("btn-share");
  if (btnShare) btnShare.addEventListener("click", function () {
    var url = buildUrl(true);
    var payload = { title: course.region.name + " " + course.theme.name + " 코스 | 코스메이트", text: "AI 6곳이 고른 " + course.region.name + " 주말 코스 — GenRank.com", url: url };
    if (navigator.share) {
      navigator.share(payload).then(function () { toast("코스를 공유했어요"); }).catch(function () { /* user cancelled */ });
    } else {
      copyText(url).then(function (ok) { toast(ok ? "공유 링크를 복사했어요" : "공유가 지원되지 않아요. 주소창의 URL을 복사해 주세요."); });
    }
  });

  initMap();
  renderSaved();
  render();
  window.addEventListener("resize", function () { if (mapReady && map) map.invalidateSize(); });
  if (isCoursePage && course.restored) {
    // order/pick 파라미터로 복원된 상태임을 상태줄에 알림
    setStatus("공유된 주소의 조건과 순서를 그대로 복원했어요. ‘원래 순서로’를 누르면 기본 추천 순서로 돌아갑니다.");
  }
})();
