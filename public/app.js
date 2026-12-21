/* 코스메이트 client: map, reorder/remove with Haversine recalculation, save & share. */
(function () {
  "use strict";
  var dataEl = document.getElementById("course-data");
  if (!dataEl) return;
  var course;
  try { course = JSON.parse(dataEl.textContent); } catch (e) { return; }

  var SAVED_KEY = "coursemate.saved.v1";
  var orig = course.stops.map(function (s, i) { s._orig = i; return s; });
  var stops = orig.map(function (s) { return Object.assign({}, s); });
  var allowed = course.allowed || {};
  var times = course.times || ["10:30", "12:30", "14:30", "16:30", "18:30"];
  var modified = false;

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
    var role = stop.role;
    if (role === "dinner") return pos === n - 1;
    if (n === 5) {
      var a = allowed[role];
      return !a || a.indexOf(pos) >= 0;
    }
    // after removals the slot grid shrinks: keep semantic order, fall back to free order if impossible
    var ranges = { landmark: [0, 1], family: [0, 1], indoor: [0, 1, 2], lunch: [1, 2], cafe: [1, 2, 3], culture: [2, 3], quiet: [2, 3], camp: [2, 3] };
    var r = ranges[role];
    if (!r) return true;
    return r.indexOf(pos) >= 0;
  }

  function shortestOrder(list) {
    var n = list.length;
    if (n <= 1) return { order: list.map(function (_, i) { return i; }), km: 0 };
    var dist = [];
    for (var i = 0; i < n; i++) { dist.push([]); for (var j = 0; j < n; j++) dist[i].push(i === j ? 0 : haversineKm(list[i], list[j])); }
    var best = null;
    var arr = list.map(function (_, i) { return i; });
    function permute(k) {
      if (k === n) {
        for (var p = 0; p < n; p++) { if (!allowedFor(list[arr[p]], p, n)) return; }
        var km = 0; for (var q = 1; q < n; q++) km += dist[arr[q - 1]][arr[q]];
        if (!best || km < best.km - 1e-9) best = { order: arr.slice(), km: km };
        return;
      }
      for (var i2 = k; i2 < n; i2++) { var t = arr[k]; arr[k] = arr[i2]; arr[i2] = t; permute(k + 1); t = arr[k]; arr[k] = arr[i2]; arr[i2] = t; }
    }
    permute(0);
    if (!best) {
      best = { order: list.map(function (_, i) { return i; }), km: pathKm(list) };
      for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) { /* noop, keep fallback */ }
    }
    return best;
  }

  /* ---------- toast ---------- */
  var toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite");
  document.body.appendChild(toastEl);
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2400);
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
    if (!stops.length) return;
    var latlngs = stops.map(function (s) { return [s.lat, s.lon]; });
    L.polyline(latlngs, { color: "#E11D48", weight: 3, opacity: 0.85 }).addTo(mapLayer);
    stops.forEach(function (s, i) {
      var icon = L.divIcon({ className: "map-pin" + (s.indoor ? " is-indoor" : ""), html: "<span>" + (i + 1) + "</span>", iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] });
      L.marker([s.lat, s.lon], { icon: icon, title: s.name, keyboard: false })
        .bindPopup("<strong>" + esc(s.name) + "</strong><br>" + esc(s.roleLabel) + " · " + (s.indoor ? "실내" : "야외"))
        .addTo(mapLayer);
    });
    if (latlngs.length === 1) map.setView(latlngs[0], 14);
    else map.fitBounds(L.latLngBounds(latlngs), { padding: [28, 28], maxZoom: 14 });
  }

  /* ---------- timeline rendering ---------- */
  function navLinksHtml(nav) {
    var out = "";
    [["카카오맵", nav.kakao], ["네이버지도", nav.naver], ["Google Maps", nav.google]].forEach(function (p) {
      out += '<a class="btn btn-sm" href="' + esc(p[1]) + '" target="_blank" rel="noopener"><svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/></svg><span>' + p[0] + "</span></a>";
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
    return '<details class="stop-details"><summary><svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span>AI 6곳 각자가 1순위로 꼽은 곳</span></summary><ul class="model-picks">' + rows + "</ul></details>";
  }
  function stopHtml(s, idx, total, leg) {
    var io = s.indoor ? "실내" : "야외";
    var delta = (typeof s.prev === "number" && s.prev !== s.rank)
      ? '<span class="rank-delta">' + (s.prev > s.rank ? "↑" : "↓") + Math.abs(s.prev - s.rank) + "계단</span>" : "";
    var badges = s.kind === "question"
      ? '<span class="pick-badge"><span>AI 6곳 중 ' + s.mentions + "곳 언급" + (s.rank1 ? " · " + s.rank1 + "곳 1순위" : "") + '</span></span><span class="pick-models">' + esc((s.pickModels || []).join(" · ")) + "</span>"
      : '<span class="pick-badge"><span>GenRank 「' + esc(s.categoryName) + "」 " + s.rank + "위 " + delta + '</span></span><span class="pick-models">점수 ' + Number(s.rankScore).toFixed(1) + "</span>";
    var srcQ = s.kind === "question"
      ? '<a href="' + esc(s.questionUrl) + '" target="_blank" rel="noopener">GenRank 질문 「' + esc(s.questionText) + '」</a>'
      : '<a href="' + esc(s.categoryUrl) + '" target="_blank" rel="noopener">GenRank 「' + esc(s.categoryName) + "」 순위 " + s.rank + "위</a>";
    var prec = { exact: "OSM 정확 좌표", neighborhood: "OSM 동네 기준", city: "시 중심 기준" }[s.precision] || "좌표 근사";
    var meta = '<div class="stop-meta"><span class="stop-meta-item">' + srcQ + '</span><span class="stop-meta-item"><a href="/c/' + esc(s.categoryKey) + '">' + esc(s.categoryName) + "</a></span><span class=\"stop-meta-item\">위치: " + esc(prec) + (s.coordLabel ? " · " + esc(s.coordLabel) : "") + "</span></div>";
    var html = '<li class="stop" data-stop-id="' + esc(s.id) + '" data-role="' + esc(s.role) + '">' +
      '<div class="stop-time"><span class="stop-clock">' + esc(times[idx] || s.time) + '</span><span class="stop-dur">' + s.dur + "분</span></div>" +
      '<div class="stop-rail"><span class="stop-num">' + (idx + 1) + "</span>" + (idx < total - 1 ? '<span class="stop-line"></span>' : "") + "</div>" +
      '<div class="stop-body">' +
      '<div class="stop-kicker"><span class="tag tag-role">' + esc(s.roleLabel) + '</span><span class="tag tag-io ' + (s.indoor ? "is-in" : "is-out") + '">' + io + "</span></div>" +
      '<h3 class="stop-name"><a href="' + esc(s.entityUrl) + '" target="_blank" rel="noopener">' + esc(s.name) + "</a></h3>" +
      '<p class="stop-evidence">' + esc(s.evidence) + "</p>" +
      '<div class="stop-pickrow">' + badges + "</div>" + meta +
      '<div class="stop-actions">' + navLinksHtml(s.nav) +
      '<span class="stop-order-actions">' +
      '<button type="button" class="icon-btn js-up" data-act="up" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 위로 이동" title="위로 이동"' + (idx === 0 ? " disabled" : "") + '><svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>' +
      '<button type="button" class="icon-btn js-down" data-act="down" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 아래로 이동" title="아래로 이동"' + (idx === total - 1 ? " disabled" : "") + '><svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>' +
      '<button type="button" class="icon-btn icon-btn-text js-remove" data-act="remove" data-idx="' + idx + '" aria-label="' + esc(s.name) + ' 코스에서 빼기"><svg class="ic ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><span>빼기</span></button>' +
      "</span></div>" + modelPicksHtml(s) + "</div></li>";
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

    // summary
    var totalRaw = 0; for (var i = 0; i < legs.length; i++) totalRaw += haversineKm(stops[i], stops[i + 1]);
    var totalEl = document.getElementById("sum-total");
    if (totalEl) totalEl.textContent = round1(totalRaw).toFixed(1) + " km";
    var savedEl = document.getElementById("sum-saved");
    var sum = course.summary || {};
    if (savedEl) {
      if (stops.length < 2) {
        savedEl.textContent = "장소가 1곳 이하라 이동 거리가 없어요";
      } else if (modified) {
        var diff = round1(totalRaw) - (typeof sum.totalKm === "number" ? sum.totalKm : round1(totalRaw));
        savedEl.textContent = "현재 순서 그대로 이동하면 " + round1(totalRaw).toFixed(1) + " km" + (Math.abs(diff) >= 0.1 ? (diff > 0 ? " (+" + diff.toFixed(1) + " km)" : " (-" + Math.abs(diff).toFixed(1) + " km)") : " · 추천 동선과 같아요");
      } else if (sum.savedKm > 0.05) {
        savedEl.textContent = "최단 동선 정렬로 " + Number(sum.savedKm).toFixed(1) + " km · 약 " + sum.savedMinutes + "분 절약";
      } else {
        savedEl.textContent = "GenRank 추천 순서가 이미 최단 동선";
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

  /* ---------- events ---------- */
  var timeline = document.getElementById("timeline");
  if (timeline) {
    timeline.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest("button[data-act]") : null;
      if (!btn) return;
      var idx = parseInt(btn.getAttribute("data-idx"), 10);
      var act = btn.getAttribute("data-act");
      if (isNaN(idx)) return;
      if (act === "up" && idx > 0) {
        var t = stops[idx - 1]; stops[idx - 1] = stops[idx]; stops[idx] = t;
        modified = true; render(); setStatus("순서를 바꿨어요. 이동 거리와 동선을 다시 계산했습니다.");
      } else if (act === "down" && idx < stops.length - 1) {
        var t2 = stops[idx + 1]; stops[idx + 1] = stops[idx]; stops[idx] = t2;
        modified = true; render(); setStatus("순서를 바꿨어요. 이동 거리와 동선을 다시 계산했습니다.");
      } else if (act === "remove") {
        var removed = stops.splice(idx, 1)[0];
        modified = true; render();
        setStatus("‘" + removed.name + "’을(를) 코스에서 뺐어요. 남은 " + stops.length + "곳으로 동선을 다시 계산했습니다. ‘원래 순서로’를 누르면 되돌아와요.");
      }
    });
  }

  var btnOptimize = document.getElementById("btn-optimize");
  if (btnOptimize) btnOptimize.addEventListener("click", function () {
    if (stops.length < 2) { toast("정렬할 장소가 부족해요"); return; }
    var res = shortestOrder(stops);
    stops = res.order.map(function (i) { return stops[i]; });
    modified = true; render();
    setStatus("Haversine 최단 동선으로 정렬했어요 — 총 " + round1(res.km).toFixed(1) + " km.");
    toast("최단 동선으로 정렬했어요");
  });

  var btnReset = document.getElementById("btn-reset");
  if (btnReset) btnReset.addEventListener("click", function () {
    stops = orig.map(function (s) { return Object.assign({}, s); });
    modified = false; render();
    setStatus("처음 추천 코스로 되돌렸어요.");
    toast("원래 추천 코스로 되돌렸어요");
  });

  /* ---------- save ---------- */
  function readSaved() {
    try { var raw = localStorage.getItem(SAVED_KEY); var arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
  }
  function writeSaved(arr) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }
  function currentUrl(withOrder) {
    var base = location.origin + "/course/" + course.region.slug + "/" + course.theme.slug;
    if (withOrder && modified) return base + "?order=" + stops.map(function (s) { return s._orig; }).join("-");
    return base;
  }
  function isSaved() {
    var url = currentUrl(false);
    return readSaved().some(function (x) { return x.url === url; });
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
    var url = currentUrl(false);
    var arr = readSaved();
    if (arr.some(function (x) { return x.url === url; })) {
      writeSaved(arr.filter(function (x) { return x.url !== url; }));
      toast("내 코스에서 뺐어요");
    } else {
      var now = new Date();
      var stamp = now.getFullYear() + "." + String(now.getMonth() + 1).padStart(2, "0") + "." + String(now.getDate()).padStart(2, "0") + " 저장";
      arr.unshift({ url: url, title: course.region.name + " " + course.theme.name + " 코스", stops: stops.map(function (s) { return s.name; }), savedAt: stamp });
      writeSaved(arr.slice(0, 30));
      toast("내 코스에 저장했어요");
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
    var url = currentUrl(true);
    copyText(url).then(function (ok) {
      toast(ok ? "코스 URL을 복사했어요" : "복사가 막혀 있어요. 주소창의 URL을 복사해 주세요.");
      setStatus("고유 코스 URL: " + url);
    });
  });
  var btnShare = document.getElementById("btn-share");
  if (btnShare) btnShare.addEventListener("click", function () {
    var url = currentUrl(true);
    var payload = { title: course.region.name + " " + course.theme.name + " 코스 | 코스메이트", text: "AI 6곳이 고른 " + course.region.name + " 주말 코스 — GenRank.com", url: url };
    if (navigator.share) {
      navigator.share(payload).then(function () { toast("코스를 공유했어요"); }).catch(function () { /* user cancelled */ });
    } else {
      copyText(url).then(function (ok) { toast(ok ? "공유 링크를 복사했어요" : "공유가 지원되지 않아요. 주소창의 URL을 복사해 주세요."); });
    }
  });

  /* ---------- apply ?order= on load ---------- */
  function applyOrderParam() {
    var m = location.search.match(/[?&]order=([0-4](?:-[0-4]){1,4})/);
    if (!m) return;
    var idxs = m[1].split("-").map(Number);
    if (idxs.length !== orig.length) return;
    var seen = {}; var ok = idxs.every(function (i) { if (seen[i] || i < 0 || i >= orig.length) return false; seen[i] = true; return true; });
    if (!ok) return;
    stops = idxs.map(function (i) { return Object.assign({}, orig[i]); });
    modified = true;
  }

  initMap();
  renderSaved();
  applyOrderParam();
  render();
  window.addEventListener("resize", function () { if (mapReady && map) map.invalidateSize(); });
})();
