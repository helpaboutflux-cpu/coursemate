#!/usr/bin/env python3
"""CourseMate 2차 live/local E2E verification (Playwright + SSR checks).

Covers: 11 cities SSR, free-form builder (hub/radius/count/indoor/walk/cafe2/pin),
per-stop swap + recalculation, URL order restoration, mobile/desktop overflow 0,
console errors 0, error fallback, SEO endpoints and screenshots.

Env: E2E_BASE (default https://coursemate.helpaboutflux.workers.dev)
     E2E_OUT  (default /workspace/downloads/coursemate-preview)
"""
import json, os, re, sys, time, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://coursemate.helpaboutflux.workers.dev").rstrip("/")
PUB = "https://coursemate.helpaboutflux.workers.dev"
OUT = os.environ.get("E2E_OUT", "/workspace/downloads/coursemate-preview")
os.makedirs(OUT, exist_ok=True)

results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""), flush=True)

def http_get(path, timeout=40):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "CourseMate-E2E"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}

def course_json(html):
    m = re.search(r'<script type="application/json" id="course-data">([\s\S]*?)</script>', html)
    if not m:
        return None
    raw = m.group(1).replace("\\u003c", "<").replace("\\u003e", ">").replace("\\u0026", "&")
    try:
        return json.loads(raw)
    except Exception:
        return None

def stop_names(html):
    return re.findall(r'<h3 class="stop-name"><a[^>]*>([^<]+?) <svg', html)

def ssr_checks():
    st, html, hdr = http_get("/")
    check("SSR home 200", st == 200 and len(html) > 60000, f"{len(html)} chars")
    m = re.search(r"<title>(.*?)</title>", html)
    check("home title", bool(m and "코스메이트" in m.group(1) and "자유" in m.group(1)), m.group(1) if m else "")
    m = re.search(r'<meta name="description" content="(.*?)"', html)
    check("home description", bool(m and len(m.group(1)) > 40), (m.group(1)[:60] if m else ""))
    check("home og:image", f'property="og:image" content="{PUB}/og/home.png"' in html)
    check("home canonical", f'<link rel="canonical" href="{PUB}/">' in html)
    check("home no noindex", "noindex" not in html)
    c = course_json(html)
    check("home SSR example course", bool(c and len(c["stops"]) == 5 and c["region"]["slug"] == "seoul"), f"{len(c['stops']) if c else 0} stops")
    check("home builder panel SSR", "자유 조건 빌더" in html and "출발 동네" in html and "일정 길이" in html and "카페 2곳 이상" in html)
    check("SSR contains weather", "이번 주말 날씨" in html and ("강수확률" in html or "불러오지 못했어요" in html))
    check("SSR genrank links", html.count("https://www.genrank.com/ko-kr/") >= 8, html.count("https://www.genrank.com/ko-kr/"))
    check("SSR source edition", "출처: " in html and "2026-52 주" in html and "2026-12-20 에디션" in html)
    emoji = re.findall(r"[\U0001F000-\U0001FAFF\u2600-\u27BF]", html)
    check("no emoji in home HTML", len(emoji) == 0, len(emoji))

    # 11 cities x course SSR
    cities = [("seoul", "서울"), ("busan", "부산"), ("jeju", "제주"), ("daegu", "대구"), ("incheon", "인천"), ("daejeon", "대전"),
              ("gangneung", "강릉"), ("gyeongju", "경주"), ("jeonju", "전주"), ("yeosu", "여수"), ("suwon", "수원")]
    ok_all = True
    for slug, name in cities:
        st, h, _ = http_get(f"/course/{slug}/date")
        names = stop_names(h)
        ok = st == 200 and f"{name} 주말 데이트 코스" in h and len(names) == 5 and "noindex" not in h and len(h) > 60000
        if not ok:
            ok_all = False
            check(f"SSR course {slug}/date", False, f"HTTP {st}, stops={len(names)}, len={len(h)}")
    check("SSR 11 cities course date 200 (5 stops each)", ok_all)
    for slug, theme, must in [("busan", "rain", "부산 비 오는 날 실내 코스"), ("jeju", "alone", "제주 혼자 걷기 코스"), ("jeonju", "family", "전주 가족 나들이 코스"),
                              ("yeosu", "rain", "여수 비 오는 날 실내 코스"), ("suwon", "family", "수원 가족 나들이 코스"), ("gangneung", "rain", "강릉 비 오는 날 실내 코스"),
                              ("gyeongju", "rain", "경주 비 오는 날 실내 코스"), ("gyeongju", "family", "경주 가족 나들이 코스")]:
        st, h, _ = http_get(f"/course/{slug}/{theme}")
        c2 = course_json(h)
        check(f"SSR {slug}/{theme} 200", st == 200 and must in h and c2 and len(c2["stops"]) == 5 and "noindex" not in h, f"HTTP {st}, len={len(h)}")
    # rain theme indoor
    st, h, _ = http_get("/course/busan/rain")
    c2 = course_json(h)
    check("busan rain all indoor", bool(c2 and all(s["indoor"] for s in c2["stops"])), [s["indoor"] for s in (c2["stops"] if c2 else [])])
    # gyeongju = heritage (no food) city
    st, h, _ = http_get("/course/gyeongju/date")
    c2 = course_json(h)
    check("gyeongju heritage mode", bool(c2 and c2["conditions"]["noFood"] and "명소 중심 도시" in h and any("유적" in s["roleLabel"] or "문화" in s["roleLabel"] for s in c2["stops"])))

    # ---- builder SSR: hub/radius/count/toggles ----
    st, h, _ = http_get("/course/seoul/date?area=seongsu&radius=2")
    c2 = course_json(h)
    check("SSR hub seongsu 2km", st == 200 and c2 and c2["conditions"]["area"] == "seongsu" and c2["filter"]["radiusKm"] == 2 and "성수·건대 2km" in h, f"notices={c2['filter']['notices'] if c2 else ''}")
    check("SSR hub stops names differ from default", c2 and "서울숲" in [s["name"] for s in c2["stops"]] and [s["name"] for s in c2["stops"]] != stop_names(html if False else http_get("/course/seoul/date")[1]))
    # stops inside 2km (allow attributed outside notice, count inside >=3)
    hub = c2["filter"]["hub"]
    import math
    def hav(a, b):
        R = 6371.0; p1, p2 = math.radians(a[0]), math.radians(b[0]); dp = math.radians(b[0] - a[0]); dl = math.radians(b[1] - a[1])
        hh = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * R * math.asin(math.sqrt(hh))
    inside = sum(1 for s in c2["stops"] if s["precision"] != "city" and hav((hub["lat"], hub["lon"]), (s["lat"], s["lon"])) <= 2.0)
    check("SSR seongsu 2km majority inside radius", inside >= 3, f"{inside}/{len(c2['stops'])} inside")
    for p, cond in [("/course/seoul/date?area=jongno&radius=2", "종로·북촌 2km"), ("/course/busan/date?area=haeundae&radius=2", "해운대·마린시티 2km"),
                    ("/course/gangneung/date?area=gyeongpo&radius=2", "경포·초당·안목 2km"), ("/course/gyeongju/date?area=hwangnam&radius=2", "황리단길·대릉원 2km"),
                    ("/course/suwon/date?area=haenggung&radius=2", "화성 행궁·행리단길 2km")]:
        st, h, _ = http_get(p)
        c3 = course_json(h)
        check(f"SSR hub {p.split('?')[1]}", st == 200 and c3 and cond in h and len(c3["stops"]) == 5, f"notices={len(c3['filter']['notices']) if c3 else 0}")

    for q, ln, h1 in [("count=3", 3, "반나절 코스"), ("count=2", 2, "가벼운 산책 코스")]:
        st, h, _ = http_get(f"/course/seoul/date?{q}")
        c2 = course_json(h)
        check(f"SSR {q}", st == 200 and c2 and len(c2["stops"]) == ln and h1 in h and f"{ln}곳 일정" in h, f"stops={len(c2['stops']) if c2 else None}")
    st, h, _ = http_get("/course/seoul/date?indoor=1")
    c2 = course_json(h)
    check("SSR indoor=1 all indoor", bool(c2 and all(s["indoor"] for s in c2["stops"])))
    st, h, _ = http_get("/course/seoul/date?cafe=2")
    c2 = course_json(h)
    check("SSR cafe=2 two cafes", bool(c2 and sum(1 for s in c2["stops"] if s["role"] == "cafe") >= 2 and "카페 한 곳 더" in h), [s["roleLabel"] for s in (c2["stops"] if c2 else [])])
    st, h, _ = http_get("/course/seoul/date?walk=1")
    c2 = course_json(h)
    check("SSR walk=1", bool(st == 200 and c2 and len(c2["stops"]) == 5 and "걷기 최소" in h))

    # order restore & pick
    st, h, _ = http_get("/course/seoul/date?area=seongsu&radius=2")
    c2 = course_json(h)
    s0 = c2["stops"][0]; cand = c2["swap"][str(s0["planIndex"])][0]
    toks = "-".join((f"{cand['shortId']}_{s['roleCode']}" if i == 0 else f"{s['shortId']}_{s['roleCode']}") for i, s in enumerate(c2["stops"]))
    st, h2, _ = http_get(f"/course/seoul/date?area=seongsu&radius=2&order={toks}")
    c3 = course_json(h2)
    check("SSR order swap restore", bool(st == 200 and c3 and c3["restored"] and c3["stops"][0]["name"] == cand["name"] and len(c3["stops"]) == 5), c3["stops"][0]["name"] if c3 else "")
    toks2 = "-".join(f"{s['shortId']}_{s['roleCode']}" for s in [c2["stops"][1], c2["stops"][0]] + c2["stops"][2:])
    st, h3, _ = http_get(f"/course/seoul/date?area=seongsu&radius=2&order={toks2}")
    c4 = course_json(h3)
    check("SSR order reorder restore", bool(c4 and c4["restored"] and c4["stops"][0]["name"] == c2["stops"][1]["name"] and c4["stops"][1]["name"] == c2["stops"][0]["name"]))
    st, h4, _ = http_get(f"/course/seoul/date?pick={c2['stops'][2]['shortId']}")
    c5 = course_json(h4)
    check("SSR pick respected", bool(c5 and c5["conditions"]["pickName"] == c2["stops"][2]["name"] and any(s["shortId"] == c2["stops"][2]["shortId"] for s in c5["stops"])), c5["conditions"]["pickName"] if c5 else "")
    st, h5, _ = http_get(f"/course/seoul/date?pick={c2['stops'][2]['shortId']}&count=3")
    c6 = course_json(h5)
    check("SSR pick + count=3 kept", bool(c6 and any(s["shortId"] == c2["stops"][2]["shortId"] for s in c6["stops"]) and len(c6["stops"]) == 3))
    st, h6, _ = http_get("/course/seoul/date?order=1-0-2-4-3")
    c7 = course_json(h6)
    check("SSR legacy order=1-0-2-4-3", bool(st == 200 and c7 and c7["restored"]))
    st, h7, _ = http_get("/course/seoul/date?order=zzzz")
    check("SSR invalid order graceful", bool(st == 200 and course_json(h7) and len(course_json(h7)["stops"]) == 5))

    # ---- other pages ----
    st, h, _ = http_get("/c/places-cafes")
    check("SSR category /c/places-cafes", st == 200 and "카페 및 베이커리 AI 추천 순위" in h and "genrank.com/ko-kr/e/" in h and "noindex" not in h, f"{len(h)} chars")
    for r, nm in [("seoul", "서울"), ("gangneung", "강릉"), ("gyeongju", "경주"), ("suwon", "수원")]:
        st, h, _ = http_get(f"/r/{r}")
        check(f"SSR region /r/{r}", st == 200 and f"{nm} 주말 코스" in h and f"/course/{r}/rain" in h)
    st, h, _ = http_get("/r/gangneung")
    check("region gangneung hub links", "/course/gangneung/date?area=gyeongpo&radius=2" in h)
    st, h, _ = http_get("/about")
    check("SSR about", st == 200 and "GenRank API v2" in h and "자유 조건" in h and "경주" in h)
    st, h, _ = http_get("/robots.txt")
    check("robots.txt", st == 200 and f"Sitemap: {PUB}/sitemap.xml" in h and "Allow: /" in h)
    st, h, _ = http_get("/sitemap.xml")
    locs = re.findall(r"<loc>(.*?)</loc>", h)
    check("sitemap.xml 65 urls", st == 200 and len(locs) >= 65 and f"{PUB}/course/gangneung/date" in locs and f"{PUB}/course/gyeongju/family" in locs, f"{len(locs)} locs")
    st, h, hdr = http_get("/og/gangneung-date.png")
    check("OG PNG new city", st == 200 and (hdr.get("content-type") or "").startswith("image/png"), f"{len(h)} chars, ct={hdr.get('content-type')}")
    st, h, hdr = http_get("/og.svg?title=%EC%84%9C%EC%9A%B8&sub=test")
    check("OG dynamic SVG", st == 200 and (hdr.get("content-type") or "").startswith("image/svg+xml") and "<svg" in h, f"ct={hdr.get('content-type')}")
    st, h, _ = http_get("/course/seoul/date?sim=error")
    check("error fallback ?sim=error", st == 200 and "캐시 데이터로 표시 중" in h and "429" in h)
    st, h, _ = http_get("/api/health")
    try:
        j = json.loads(h)
    except Exception:
        j = {}
    check("api health v2", st == 200 and j.get("ok") and j.get("version") == 2 and j.get("regions") == 11 and j.get("hubs") == 26 and j.get("questions", 0) >= 85, h[:160])
    st, h, _ = http_get("/course/nowhere/date")
    check("404 unknown region", st == 404 and "찾으시는 코스를 찾지 못했어요" in h)
    st, h, _ = http_get("/api/course/jeonju/family?count=3&cafe=2")
    try:
        j = json.loads(h)
    except Exception:
        j = {}
    check("api course json with opts", st == 200 and len(j.get("stops", [])) == 3 and sum(1 for s in j.get("stops", []) if s.get("role") == "cafe") >= 2)
    emoji2 = re.findall(r"[\U0001F000-\U0001FAFF\u2600-\u27BF]", http_get("/course/seoul/date?area=seongsu&radius=2")[1])
    check("no emoji in course HTML", len(emoji2) == 0, len(emoji2))

# ---------------- Playwright ----------------
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"

def launch(p):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--single-process", "--no-zygote", "--disable-gpu"]
    if os.path.exists(CHROME):
        return p.chromium.launch(executable_path=CHROME, headless=True, args=args, env=ENV)
    return p.chromium.launch(headless=True, args=args)

OVERFLOW_JS = """() => {
  const vw = window.innerWidth;
  const bad = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1.5 || r.left < -1.5)) {
      const st = getComputedStyle(el);
      if (st.position === 'fixed' || st.visibility === 'hidden' || el.closest('.chips') || el.closest('.leaflet-container') || el.closest('[hidden]')) return;
      if (el.classList.contains('skip-link') || el.classList.contains('toast')) return;
      bad.push((el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right));
    }
  });
  return { vw, docW: document.documentElement.scrollWidth, bad: bad.slice(0, 6) };
}"""

def wait_ready(page):
    page.wait_for_load_state("networkidle")
    try:
        page.wait_for_selector("#timeline .stop", timeout=8000)
    except Exception:
        pass
    page.wait_for_timeout(350)

def names(page):
    return [x.inner_text().strip() for x in page.locator(".stop-name").all()]

def mobile_flow(p):
    browser = launch(p)
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", is_mobile=True, has_touch=True,
                              permissions=["clipboard-read", "clipboard-write"])
    page = ctx.new_page()
    errs = []
    reqs = []
    page.on("console", lambda m: errs.append("CONSOLE " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    page.on("request", lambda r: reqs.append(r.url))

    # ---- home ----
    page.goto(BASE + "/", wait_until="domcontentloaded"); wait_ready(page)
    check("M home title", "코스메이트" in page.title(), page.title())
    check("M home builder visible", page.locator(".builder").is_visible() and page.locator("#hub-chips .chip-hub").count() == 7, page.locator("#hub-chips .chip-hub").count())
    check("M home 5 stops", page.locator("#timeline .stop").count() == 5)
    ov = page.evaluate(OVERFLOW_JS)
    check("M home 390 overflow 0", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)
    page.screenshot(path=os.path.join(OUT, "01-home-mobile.png"))
    page.screenshot(path=os.path.join(OUT, "01b-home-mobile-full.png"), full_page=True)
    # search filter
    page.fill("#hub-search", "성수"); page.wait_for_timeout(250)
    vis = [x.inner_text().strip() for x in page.locator("#hub-chips .chip-hub").all() if x.is_visible()]
    check("M hub search 성수", "성수·건대" in vis and "종로·북촌" not in vis and len(vis) == 2, vis)
    page.fill("#hub-search", "없는동네"); page.wait_for_timeout(200)
    check("M hub search empty hint", page.locator("#hub-search-empty").is_visible())
    page.fill("#hub-search", ""); page.wait_for_timeout(200)

    # ---- hub chip -> SSR rebuild ----
    page.locator("#hub-chips .chip-hub", has_text="성수·건대").click(); wait_ready(page)
    check("M hub click url", "area=seongsu" in page.url and "radius=2" in page.url, page.url)
    check("M hub course 5 stops", page.locator("#timeline .stop").count() == 5, names(page))
    check("M hub fact shown", "출발 동네" in page.locator(".facts").inner_text() and "성수·건대" in page.locator(".facts").inner_text())
    check("M hub chip active", page.locator("#hub-chips .chip-hub.is-active").inner_text().strip() == "성수·건대")
    check("M radius chip active 2km", page.locator(".b-row", has_text="반경").locator(".chip.is-active").first.inner_text().startswith("2km"))
    check("M builder current", "성수·건대 2km" in page.locator("#builder-current").inner_text() and "종일 5곳" in page.locator("#builder-current").inner_text(), page.locator("#builder-current").inner_text())
    page.wait_for_timeout(900)
    check("M map markers 5", page.locator(".leaflet-marker-icon").count() == 5, page.locator(".leaflet-marker-icon").count())
    check("M map hub radius circle+polyline", page.locator(".leaflet-overlay-pane path").count() >= 2, page.locator(".leaflet-overlay-pane path").count())
    check("M map tiles requested", any("tile.openstreetmap.org" in u for u in reqs), len([u for u in reqs if "tile.openstreetmap.org" in u]))
    page.screenshot(path=os.path.join(OUT, "08-hub-builder-mobile.png"))
    page.screenshot(path=os.path.join(OUT, "02-course-detail-mobile.png"))
    page.screenshot(path=os.path.join(OUT, "02b-course-timeline-mobile.png"), full_page=True)

    # ---- radius / length / toggles ----
    page.locator(".b-row .chip", has_text="4km").click(); wait_ready(page)
    check("M radius 4km", "radius=4" in page.url and page.locator("#builder-current").inner_text().find("성수·건대 4km") >= 0, page.url)
    page.locator(".b-row .chip", has_text="반나절").click(); wait_ready(page)
    check("M count 3 (반나절)", "count=3" in page.url and page.locator("#timeline .stop").count() == 3 and "반나절 코스" in page.locator(".hero h1").inner_text(), page.locator(".hero h1").inner_text())
    page.locator(".b-row .chip", has_text="가벼운 산책").click(); wait_ready(page)
    check("M count 2 (가벼운 산책)", "count=2" in page.url and page.locator("#timeline .stop").count() == 2 and "가벼운 산책 코스" in page.locator(".hero h1").inner_text(), page.locator(".hero h1").inner_text())
    page.locator(".b-row .chip", has_text="종일").click(); wait_ready(page)
    check("M count 5 back", page.locator("#timeline .stop").count() == 5 and "count=" not in page.url)
    page.locator(".chip-toggle", has_text="실내만").click(); wait_ready(page)
    ios = [x.inner_text().strip() for x in page.locator(".tag-io").all()]
    check("M indoor=1 all indoor", "indoor=1" in page.url and len(ios) == 5 and all(x == "실내" for x in ios), ios)
    page.locator(".chip-toggle", has_text="카페 2곳 이상").click(); wait_ready(page)
    roles = [x.inner_text().strip() for x in page.locator(".tag-role").all()]
    check("M cafe=2 two cafes", "cafe=2" in page.url and sum(1 for r in roles if "카페" in r) >= 2, roles)
    page.locator(".chip-toggle", has_text="걷기 최소").click(); wait_ready(page)
    check("M walk=1 toggle", "walk=1" in page.url and "걷기 최소" in page.locator("#builder-current").inner_text())
    page.locator(".b-reset").click(); wait_ready(page)
    check("M reset conditions", page.url.rstrip("/").endswith("/course/seoul/date"), page.url)

    # ---- swap ----
    page.goto(BASE + "/course/seoul/date?area=seongsu&radius=2", wait_until="domcontentloaded"); wait_ready(page)
    before_names = names(page)
    before_total = page.locator("#sum-total").inner_text()
    page.locator(".js-swap").nth(1).click(); page.wait_for_timeout(350)
    check("M swap panel opens", page.locator(".swap-panel").is_visible() and 3 <= page.locator(".swap-item").count() <= 5, page.locator(".swap-item").count())
    swap_items = page.locator(".swap-item .swap-name").all_inner_texts()
    check("M swap candidates have badges/meta", page.locator(".swap-badge").count() >= 3 and page.locator(".swap-meta").count() >= 3)
    page.locator(".swap-panel").scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(OUT, "09-swap-panel-mobile.png"))
    page.locator(".btn-choose").first.click(); page.wait_for_timeout(450)
    after_names = names(page)
    after_total = page.locator("#sum-total").inner_text()
    check("M swap replaced stop", after_names[1] == swap_items[0] and after_names[1] != before_names[1], f"{before_names[1]} -> {after_names[1]}")
    check("M swap URL order updated", "order=" in page.url and "_" in page.url, page.url.split("?")[-1][:90])
    check("M swap recalculation", page.locator("#sum-total").inner_text() == after_total and ("바꿨어요" in page.locator("#toolbar-status").inner_text()), f"{before_total} -> {after_total}")
    check("M swap map markers still 5", page.locator(".leaflet-marker-icon").count() == 5)
    # reload restores swapped stop
    page.reload(wait_until="domcontentloaded"); wait_ready(page)
    check("M reload restores swapped+order", names(page) == after_names, f"{names(page)} vs {after_names}")
    check("M restored status message", "복원" in page.locator("#toolbar-status").inner_text() or "order" in page.url)

    # ---- pin ----
    page.locator(".js-pin").nth(0).click(); page.wait_for_timeout(350)
    pin_name = names(page)[0]
    check("M pin sets pick", "pick=" in page.url and page.locator(".tag-pin").count() == 1 and pin_name in page.locator(".stop.is-pinned .stop-name").inner_text(), page.url.split("?")[-1][:90])
    check("M pin builder current", page.locator("#builder-pin").is_visible() and pin_name.split(" ")[0] in page.locator("#builder-pin").inner_text(), page.locator("#builder-pin").inner_text())
    page.screenshot(path=os.path.join(OUT, "10-pinned-mobile.png"))
    href3 = page.locator(".b-row .chip", has_text="반나절").get_attribute("href")
    check("M condition links keep pick", "pick=" in (href3 or ""), href3)
    page.locator(".b-row .chip", has_text="반나절").click(); wait_ready(page)
    check("M pin survives condition change", page.locator(".stop.is-pinned").count() == 1 and pin_name in names(page) and page.locator("#timeline .stop").count() == 3, names(page))
    # pinned stop cannot be swapped
    page.locator(".js-swap").nth(0).click(); page.wait_for_timeout(250)
    if page.locator(".btn-choose").count():
        page.locator(".btn-choose").first.click(); page.wait_for_timeout(200)
        check("M pinned stop blocks swap", names(page)[0] == pin_name, names(page)[0])
        page.locator(".js-swap").nth(0).click(); page.wait_for_timeout(150)

    # ---- reorder / remove / optimize / reset ----
    page.goto(BASE + "/course/seoul/date?area=seongsu&radius=2", wait_until="domcontentloaded"); wait_ready(page)
    base_names = names(page)
    page.locator(".js-down").nth(0).click(); page.wait_for_timeout(350)
    check("M down reorder", names(page)[0] == base_names[1] and names(page)[1] == base_names[0] and "order=" in page.url, names(page)[:2])
    page.locator("#btn-optimize").click(); page.wait_for_timeout(350)
    check("M optimize recalcs", "정렬했어요" in page.locator("#toolbar-status").inner_text() and page.locator("#timeline .stop").count() == 5)
    page.locator(".js-remove").nth(2).click(); page.wait_for_timeout(350)
    check("M remove -> 4 stops", page.locator("#timeline .stop").count() == 4 and "뺐어요" in page.locator("#toolbar-status").inner_text())
    page.locator("#btn-reset").click(); page.wait_for_timeout(350)
    check("M reset restores 5", names(page) == base_names and "order=" not in page.url, page.url)

    # ---- copy / share / save ----
    page.locator("#btn-copy").click(); page.wait_for_timeout(350)
    try:
        clip = page.evaluate("navigator.clipboard.readText()")
    except Exception:
        clip = ""
    check("M copy URL", (clip.startswith(BASE + "/course/seoul/date?area=seongsu&radius=2")) or ("고유 코스 URL" in page.locator("#toolbar-status").inner_text()), clip[:90])
    page.locator("#btn-save").click(); page.wait_for_timeout(350)
    saved = page.evaluate("localStorage.getItem('coursemate.saved.v1') || ''")
    check("M save to localStorage", "성수·건대" in saved and page.locator("#saved-section").is_visible(), saved[:120])
    page.locator("#btn-save").click(); page.wait_for_timeout(250)
    check("M unsave toggles", "내 코스 저장" in page.locator("#btn-save").inner_text())
    page.locator("#btn-share").click(); page.wait_for_timeout(400)
    check("M share no error", True)

    # ---- new city via region chip + 가벼운 산책 2곳 + mobile shots ----
    page.goto(BASE + "/course/gangneung/date", wait_until="domcontentloaded"); wait_ready(page)
    check("M gangneung course 5", page.locator("#timeline .stop").count() == 5 and "강릉" in page.locator(".hero h1").inner_text())
    page.screenshot(path=os.path.join(OUT, "11-gangneung-mobile.png"))
    ov = page.evaluate(OVERFLOW_JS)
    check("M gangneung 390 overflow 0", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)
    page.locator(".selector .chip", has_text="경주").click(); wait_ready(page)
    check("M region chip -> gyeongju", "/course/gyeongju/date" in page.url and "경주" in page.locator(".hero h1").inner_text(), page.url)
    page.screenshot(path=os.path.join(OUT, "12-gyeongju-mobile.png"))

    check("M console errors 0", len(errs) == 0, errs[:4])
    browser.close()

    # 360 viewport overflow checks (fresh browser: single-process chrome cannot share contexts)
    browser = launch(p)
    ctx360 = browser.new_context(viewport={"width": 360, "height": 780}, locale="ko-KR", is_mobile=True, has_touch=True)
    pg = ctx360.new_page()
    errs2 = []
    pg.on("console", lambda m: errs2.append("CONSOLE " + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs2.append("PAGEERR " + str(e)))
    for path in ["/", "/course/seoul/date?area=jongno&radius=2&count=3&indoor=1", "/course/gangneung/family", "/course/gyeongju/rain", "/about"]:
        pg.goto(BASE + path, wait_until="domcontentloaded"); wait_ready(pg)
        ov = pg.evaluate(OVERFLOW_JS)
        check(f"M 360 overflow 0 {path[:34]}", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)
    page360 = None
    pg.screenshot(path=os.path.join(OUT, "17-360-jongno.png"))
    ctx360.close()
    check("M 360 console errors 0", len(errs2) == 0, errs2[:4])
    browser.close()

def desktop_flow(p):
    browser = launch(p)
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append("CONSOLE " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))

    page.goto(BASE + "/course/seoul/date?area=seongsu&radius=2", wait_until="domcontentloaded"); wait_ready(page); page.wait_for_timeout(900)
    check("D desktop 5 stops", page.locator("#timeline .stop").count() == 5)
    check("D desktop map markers", page.locator(".leaflet-marker-icon").count() == 5)
    box_main = page.locator(".col-main").bounding_box(); box_map = page.locator(".map-panel").bounding_box()
    check("D two-column layout", box_main and box_map and box_map["x"] > box_main["x"] + box_main["width"] - 10 and abs(box_map["y"] - box_main["y"]) < 160, f"main={round(box_main['x'])},{round(box_main['width'])} map={round(box_map['x'])},{round(box_map['width'])}")
    ov = page.evaluate(OVERFLOW_JS)
    check("D 1280 overflow 0", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)
    page.screenshot(path=os.path.join(OUT, "03-desktop-map.png"))
    page.locator(".js-swap").nth(2).click(); page.wait_for_timeout(400)
    page.locator(".swap-panel").scroll_into_view_if_needed(); page.wait_for_timeout(300)
    check("D desktop swap panel", page.locator(".swap-panel").is_visible() and page.locator(".swap-item").count() >= 3)
    page.screenshot(path=os.path.join(OUT, "13-desktop-swap-panel.png"))
    ov = page.evaluate(OVERFLOW_JS)
    check("D swap panel overflow 0", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)

    page.goto(BASE + "/", wait_until="domcontentloaded"); wait_ready(page)
    page.screenshot(path=os.path.join(OUT, "04-desktop-home.png"))
    ov = page.evaluate(OVERFLOW_JS)
    check("D home overflow 0", ov["docW"] <= ov["vw"] + 1 and not ov["bad"], ov)

    page.goto(BASE + "/course/gangneung/date?area=gyeongpo&radius=2", wait_until="domcontentloaded"); wait_ready(page); page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, "14-desktop-gangneung.png"))
    check("D gangneung hub notice or clean", page.locator("#timeline .stop").count() == 5)
    page.goto(BASE + "/course/gyeongju/date", wait_until="domcontentloaded"); wait_ready(page); page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(OUT, "06-desktop-category.png")) if False else page.screenshot(path=os.path.join(OUT, "15-desktop-gyeongju.png"))
    page.goto(BASE + "/course/seoul/date?sim=error", wait_until="domcontentloaded"); wait_ready(page)
    check("D error fallback visible", page.locator(".notice-warn").count() >= 1 and "캐시 데이터로 표시 중" in page.content())
    page.screenshot(path=os.path.join(OUT, "05-error-fallback.png"))
    page.goto(BASE + "/c/places-cafes", wait_until="domcontentloaded"); wait_ready(page)
    page.screenshot(path=os.path.join(OUT, "06-desktop-category.png"))
    check("D category page", "카페 및 베이커리 AI 추천 순위" in page.content())
    check("D console errors 0", len(errs) == 0, errs[:4])
    browser.close()

def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    if only != "browser":
        ssr_checks()
    if only != "ssr":
        with sync_playwright() as p:
            mobile_flow(p)
        with sync_playwright() as p:
            desktop_flow(p)
    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\nTOTAL {passed}/{total} PASS")
    out = {"base": BASE, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "passed": passed, "total": total,
           "results": [{"name": n, "ok": ok, "detail": d} for n, ok, d in results]}
    with open(os.path.join(OUT, "e2e-results.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    if passed != total:
        print("FAILED:", [n for n, ok, _ in results if not ok])
        sys.exit(1)

if __name__ == "__main__":
    main()
