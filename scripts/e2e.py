#!/usr/bin/env python3
"""CourseMate live E2E verification (Playwright + SSR checks)."""
import json, os, re, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = "https://coursemate.helpaboutflux.workers.dev"
OUT = "/workspace/downloads/coursemate-preview"
os.makedirs(OUT, exist_ok=True)
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""))

def http_get(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "CourseMate-E2E"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode("utf-8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), dict(e.headers)

def ssr_checks():
    st, html, hdr = http_get("/")
    check("SSR home 200", st == 200 and len(html) > 40000, f"{len(html)} chars")
    m = re.search(r"<title>(.*?)</title>", html); check("home title", m and "코스메이트" in m.group(1), m.group(1) if m else "")
    m = re.search(r'<meta name="description" content="(.*?)"', html); check("home description", m and len(m.group(1)) > 40, (m.group(1)[:60] if m else ""))
    check("home og:image", 'property="og:image" content="https://coursemate.helpaboutflux.workers.dev/og/home.png"' in html)
    check("home canonical", '<link rel="canonical" href="https://coursemate.helpaboutflux.workers.dev/">' in html)
    check("home no noindex", "noindex" not in html)
    check("SSR contains stops in HTML", "N서울타워" in html and "프릳츠 도화점" in html and "오죽이네" in html)
    check("SSR contains source edition", "출처: " in html and "2026-52 주" in html and "2026-12-20 에디션" in html)
    check("SSR contains weather", "이번 주말 날씨" in html and "강수확률" in html)
    check("SSR genrank links", html.count("https://www.genrank.com/ko-kr/") >= 8, html.count("https://www.genrank.com/ko-kr/"))
    # course SSR
    for path, must in [("/course/busan/rain", ["부산 비 오는 날 실내 코스", "비 피하는 실내 명소", "출처: GenRank.com"]),
                       ("/course/jeju/date", ["제주 주말 데이트 코스", "한라산"]),
                       ("/course/seoul/date", ["서울 주말 데이트 코스"])]:
        st, h, _ = http_get(path)
        ok = st == 200 and all(x in h for x in must) and "noindex" not in h and len(h) > 40000
        check(f"SSR {path}", ok, f"HTTP {st}, {len(h)} chars")
        if path == "/course/busan/rain":
            check("SSR rain 100% indoor", "실내 5곳 · 야외 0곳" in h or "실내 5곳" in h)
    # meta unique
    st, h, _ = http_get("/course/jeju/date")
    check("course og:image dynamic", 'og:image" content="https://coursemate.helpaboutflux.workers.dev/og/jeju-date.png"' in h)
    check("course canonical", 'rel="canonical" href="https://coursemate.helpaboutflux.workers.dev/course/jeju/date"' in h)
    st, h, _ = http_get("/c/places-cafes")
    check("SSR category /c/places-cafes", st == 200 and "카페 및 베이커리 AI 추천 순위" in h and "genrank.com/ko-kr/e/" in h and "noindex" not in h, f"{len(h)} chars")
    st, h, _ = http_get("/r/seoul")
    check("SSR region /r/seoul", st == 200 and "서울 주말 코스" in h and "/course/seoul/rain" in h, f"{len(h)} chars")
    st, h, _ = http_get("/about")
    check("SSR about", st == 200 and "GenRank API v2" in h)
    st, h, _ = http_get("/robots.txt")
    check("robots.txt", st == 200 and "Sitemap: https://coursemate.helpaboutflux.workers.dev/sitemap.xml" in h and "Allow: /" in h, h.strip().replace("\n", " | "))
    st, h, _ = http_get("/sitemap.xml")
    locs = re.findall(r"<loc>(.*?)</loc>", h)
    check("sitemap.xml", st == 200 and len(locs) >= 35 and "https://coursemate.helpaboutflux.workers.dev/course/seoul/date" in locs, f"{len(locs)} locs")
    st, h, hdr = http_get("/og/seoul-date.png")
    check("OG PNG", st == 200 and hdr.get("Content-Type", "").startswith("image/png"), f"{len(h)} chars")
    st, h, hdr = http_get("/og.svg?title=%EC%84%9C%EC%9A%B8&sub=test")
    check("OG dynamic SVG", st == 200 and "<svg" in h and "image/svg+xml" in hdr.get("Content-Type", ""))
    st, h, _ = http_get("/course/seoul/date?sim=error")
    check("error fallback route", st == 200 and "캐시 데이터로 표시 중" in h and "429" in h)
    st, h, _ = http_get("/api/health")
    check("api health", st == 200 and json.loads(h).get("ok") is True, h[:120])

def goto(page, path, wait=1200):
    page.goto(BASE + path, wait_until="load", timeout=45000)
    page.evaluate("() => document.fonts.ready")
    page.wait_for_timeout(wait)

def wait_nav(page):
    page.wait_for_load_state("load", timeout=30000)
    page.wait_for_timeout(400)
    page.evaluate("() => document.fonts.ready")
    page.wait_for_timeout(700)

def overflow_report(page):
    return page.evaluate("""() => {
      const vw = window.innerWidth;
      const doc = document.documentElement;
      const bad = [];
      const els = document.querySelectorAll('body *');
      for (const el of els) {
        if (el.closest('.chips') || el.closest('svg') || el.closest('.leaflet-container') || el.closest('.skip-link') || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed' || cs.position === 'absolute') continue;
        let clipped = false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const pcs = getComputedStyle(p);
          if (pcs.overflowX === 'hidden' || pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') { clipped = true; break; }
        }
        if (clipped) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 1.5 || r.left < -1.5) {
          bad.push((el.className && String(el.className).slice(0,40) || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right) + '/' + vw);
          if (bad.length > 12) break;
        }
      }
      return { vw, scrollW: doc.scrollWidth, bodyScrollW: document.body.scrollWidth, bad };
    }""")

CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"

def launch(p):
    if os.path.exists(CHROME):
        return p.chromium.launch(executable_path=CHROME, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"], env=ENV)
    return p.chromium.launch(headless=True)

def run():
    ssr_checks()
    with sync_playwright() as p:
        browser = launch(p)
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR",
                                  permissions=["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        console_errors, page_errors, failed = [], [], []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("requestfailed", lambda r: failed.append(r.url + " " + (r.failure or "")))

        # 1) home mobile
        goto(page, "/", 3000)
        check("mobile title", "코스메이트" in page.title(), page.title()[:80])
        check("mobile header + source bar", page.locator(".source-bar").inner_text().find("출처: GenRank.com") >= 0)
        check("mobile 5 stops", page.locator("#timeline li.stop").count() == 5, page.locator("#timeline li.stop").count())
        map_ok = page.evaluate("() => !!document.querySelector('#map .leaflet-container, #map.leaflet-container') && document.querySelectorAll('#map .map-pin').length")
        check("mobile map markers", map_ok == 5, map_ok)
        tiles = page.evaluate("() => performance.getEntriesByType('resource').filter(r => r.name.includes('tile.openstreetmap.org')).length")
        check("map tiles requested", tiles >= 1, tiles)
        page.screenshot(path=os.path.join(OUT, "01-home-mobile.png"), full_page=False)
        page.screenshot(path=os.path.join(OUT, "01b-home-mobile-full.png"), full_page=True)
        page.evaluate("() => window.scrollTo(0, 0)")
        ov = overflow_report(page)
        check("mobile 390 overflow home", ov["scrollW"] <= ov["vw"] + 1 and not ov["bad"], ov)

        # 360 overflow check
        page.set_viewport_size({"width": 360, "height": 800})
        goto(page, "/", 1500)
        ov360 = overflow_report(page)
        check("mobile 360 overflow home", ov360["scrollW"] <= ov360["vw"] + 1 and not ov360["bad"], ov360)
        page.set_viewport_size({"width": 390, "height": 844})

        # 2) region / theme switch via chips
        goto(page, "/", 1200)
        page.locator(".chips a.chip", has_text="부산").first.click()
        page.wait_for_url("**/course/busan/date", timeout=15000); wait_nav(page)
        check("switch region → /course/busan/date", "부산 주말 데이트 코스" in page.locator("h1").inner_text(), page.locator("h1").inner_text())
        page.locator(".chip-theme", has_text="비 오는 날 실내").click()
        page.wait_for_url("**/course/busan/rain", timeout=15000); wait_nav(page)
        h1 = page.locator("h1").inner_text()
        io_tags = page.locator(".tag-io").all_inner_texts()
        check("switch theme → /course/busan/rain", "부산 비 오는 날 실내 코스" in h1 and io_tags and all(t.strip() == "실내" for t in io_tags), f"{h1} | {io_tags}")
        page.wait_for_timeout(2500)
        page.screenshot(path=os.path.join(OUT, "02-course-detail-mobile.png"), full_page=False)

        # 3) reorder / remove / optimize / reset
        goto(page, "/course/seoul/date", 2500)
        before_total = page.locator("#sum-total").inner_text()
        first_name = page.locator("#timeline li.stop .stop-name").first.inner_text()
        page.locator("#timeline li.stop button[data-act='down']").first.click()
        page.wait_for_timeout(300)
        second_name = page.locator("#timeline li.stop .stop-name").first.inner_text()
        check("reorder down swaps stops", second_name != first_name, f"{first_name} → {second_name}")
        after_total = page.locator("#sum-total").inner_text()
        page.locator("#timeline li.stop button[data-act='remove']").nth(2).click()
        page.wait_for_timeout(300)
        check("remove stop → 4 stops", page.locator("#timeline li.stop").count() == 4, page.locator("#timeline li.stop").count())
        removed_total = page.locator("#sum-total").inner_text()
        check("route recalculated after edit", removed_total != before_total, f"{before_total} → {after_total} → {removed_total}")
        page.locator("#btn-optimize").click(); page.wait_for_timeout(300)
        check("optimize button works", "정렬" in page.locator("#toolbar-status").inner_text())
        page.locator("#btn-reset").click(); page.wait_for_timeout(300)
        check("reset restores 5 stops", page.locator("#timeline li.stop").count() == 5 and page.locator("#sum-total").inner_text() == before_total, page.locator("#sum-total").inner_text())

        # 4) save / copy / share
        page.locator("#btn-save").click(); page.wait_for_timeout(250)
        saved = page.evaluate("() => JSON.parse(localStorage.getItem('coursemate.saved.v1') || '[]')")
        check("save to localStorage", len(saved) == 1 and "서울 주말 데이트" in saved[0]["title"], saved[:1])
        check("saved section visible", page.locator("#saved-section").is_visible() and page.locator("#saved-list li").count() == 1)
        page.reload(wait_until="load"); page.wait_for_timeout(1200)
        check("saved persists after reload", page.locator("#saved-list li").count() == 1 and page.locator("#btn-save").get_attribute("aria-pressed") == "true")
        page.locator("#btn-copy").click(); page.wait_for_timeout(400)
        clip = page.evaluate("() => navigator.clipboard.readText()")
        check("copy URL to clipboard", clip.startswith(BASE + "/course/seoul/date"), clip)
        check("toast shown", "복사" in page.locator(".toast").inner_text(), page.locator(".toast").inner_text())
        page.locator("#btn-share").click(); page.wait_for_timeout(400)
        check("share fallback toast", "복사" in page.locator(".toast").inner_text() or "공유" in page.locator(".toast").inner_text(), page.locator(".toast").inner_text())
        # remove saved
        page.locator("#saved-list .saved-remove").click(); page.wait_for_timeout(200)
        check("saved remove works", page.locator("#saved-list li").count() == 0)

        # 5) order URL param
        goto(page, "/course/seoul/date?order=1-0-2-4-3", 2000)
        n1 = page.locator("#timeline li.stop .stop-name").first.inner_text()
        check("?order= applied", "오죽이네" in n1, n1)

        # 6) error fallback UI
        goto(page, "/course/seoul/date?sim=error", 1800)
        notice = page.locator(".notice-warn").first.inner_text() if page.locator(".notice-warn").count() else ""
        check("error fallback notice visible", "캐시 데이터로 표시 중" in notice and "429" in notice, notice[:100])
        page.screenshot(path=os.path.join(OUT, "05-error-fallback.png"), full_page=False)

        # 7) category / region / about on mobile overflow
        for path in ["/c/places-cafes", "/r/seoul", "/about", "/course/jeju/date"]:
            goto(page, path, 1200)
            ov = overflow_report(page)
            check(f"mobile 390 overflow {path}", ov["scrollW"] <= ov["vw"] + 1 and not ov["bad"], ov)
        goto(page, "/c/places-cafes", 1200)
        check("category rows", page.locator(".rank-row").count() >= 20, page.locator(".rank-row").count())

        # 8) desktop 1280x800 (fresh browser to keep memory clean)
        browser.close()
        browser = launch(p)
        dctx = browser.new_context(viewport={"width": 1280, "height": 800}, locale="ko-KR")
        dpage = dctx.new_page()
        dconsole, dpgerr = [], []
        dpage.on("console", lambda m: dconsole.append(m.text) if m.type == "error" else None)
        dpage.on("pageerror", lambda e: dpgerr.append(str(e)))
        goto(dpage, "/course/seoul/date", 3200)
        grid = dpage.evaluate("""() => {
          const m = document.querySelector('.col-main').getBoundingClientRect();
          const a = document.querySelector('.map-panel').getBoundingClientRect();
          const map = document.querySelector('#map').getBoundingClientRect();
          return { mainRight: Math.round(m.right), asideLeft: Math.round(a.left), asideW: Math.round(a.width), mapH: Math.round(map.height), mapTop: Math.round(map.top), vw: innerWidth };
        }""")
        check("desktop 2-column layout (table left, map right)", grid["asideLeft"] >= grid["mainRight"] and grid["asideW"] >= 360 and grid["mapH"] >= 250, grid)
        markers = dpage.evaluate("() => document.querySelectorAll('#map .map-pin').length")
        check("desktop map markers 5", markers == 5, markers)
        dpage.screenshot(path=os.path.join(OUT, "03-desktop-map.png"), full_page=False)
        dov = overflow_report(dpage)
        check("desktop 1280 overflow", dov["scrollW"] <= dov["vw"] + 1 and not dov["bad"], dov)
        goto(dpage, "/", 2500)
        dpage.screenshot(path=os.path.join(OUT, "04-desktop-home.png"), full_page=False)
        goto(dpage, "/c/places-cafes", 1200)
        dpage.screenshot(path=os.path.join(OUT, "06-desktop-category.png"), full_page=False)

        # console errors across mobile & desktop
        check("mobile console errors == 0", len(console_errors) == 0, console_errors[:5])
        check("mobile page errors == 0", len(page_errors) == 0, page_errors[:5])
        check("desktop console errors == 0", len(dconsole) == 0, dconsole[:5])
        check("desktop page errors == 0", len(dpgerr) == 0, dpgerr[:5])
        if failed:
            print("failed requests:", failed[:8])
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nSUMMARY: {passed}/{len(results)} passed")
    failed_list = [r for r in results if not r[1]]
    if failed_list:
        print("FAILED:")
        for n, _, d in failed_list:
            print(" -", n, "|", d)
    json.dump([{"name": n, "ok": ok, "detail": d} for n, ok, d in results], open(os.path.join(OUT, "e2e-results.json"), "w"), ensure_ascii=False, indent=2)
    return 0 if passed == len(results) else 1

if __name__ == "__main__":
    sys.exit(run())
