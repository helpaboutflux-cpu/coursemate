#!/usr/bin/env python3
"""Fetch extra GenRank API v2 question results (new travel cities + hub districts).

Calls /questions/{slug}/results?language=ko with the GENRANK_API_KEY env var
(injected by vault in shell), caches each response in .cache/raw/res2_<slug>.json.
Respects 30/min rate limit and Retry-After on 429.
"""
import json, os, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, ".cache", "raw")
UA = "CourseMate/1.0 (https://coursemate.helpaboutflux.workers.dev; helpaboutflux@gmail.com)"

NEW_CITIES = ["gangneung", "jeonju", "yeosu", "gg-suwon"]
CITY_CATS = ["places-cafes", "places-dining", "places-study-cafes", "places-campsites"]

DISTRICTS = {
    "seoul-gangnam": ["places-cafes", "places-dining", "places-study-cafes"],
    "seoul-seocho": ["places-cafes", "places-dining"],
    "seoul-songpa": ["places-cafes", "places-dining", "places-study-cafes"],
    "seoul-gwangjin": ["places-cafes", "places-dining", "places-study-cafes"],
    "seoul-yeongdeungpo": ["places-cafes", "places-dining", "places-study-cafes"],
    "seoul-jongno": ["places-study-cafes"],
    "seoul-seongdong": ["places-study-cafes"],
    "seoul-yongsan": ["places-study-cafes"],
    "busan-haeundae": ["places-cafes", "places-dining", "places-study-cafes"],
    "busan-seomyeon": ["places-cafes", "places-dining", "places-study-cafes"],
    "incheon-songdo": ["places-cafes", "places-dining", "places-study-cafes", "places-campsites"],
    "incheon-bupyeong": ["places-cafes", "places-dining", "places-study-cafes"],
    "daegu-suseong": ["places-cafes", "places-dining", "places-study-cafes", "places-campsites"],
    "daejeon-dunsan": ["places-cafes", "places-dining"],
}


def targets():
    out = []
    for c in NEW_CITIES:
        for cat in CITY_CATS:
            out.append(f"{cat}--{c}")
    for reg, cats in DISTRICTS.items():
        for cat in cats:
            out.append(f"{cat}--{reg}")
    return out


def get(slug, key):
    url = f"https://www.genrank.com/api/v2/questions/{slug}/results?language=ko"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}", "Accept": "application/json", "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode()), dict(r.headers)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(body), dict(e.headers)
        except Exception:
            return e.code, body, dict(e.headers)
    except Exception as e:
        return 0, str(e), {}


def main():
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        print("GENRANK_API_KEY missing")
        sys.exit(1)
    max_calls = int(sys.argv[1]) if len(sys.argv) > 1 else 999
    os.makedirs(RAW, exist_ok=True)
    calls = 0
    done = 0
    for slug in targets():
        fp = os.path.join(RAW, f"res2_{slug}.json")
        if os.path.exists(fp):
            continue
        if calls >= max_calls:
            break
        while True:
            status, data, hdr = get(slug, key)
            calls += 1
            if status == 429:
                wait = 8
                try:
                    wait = int(float(hdr.get("Retry-After", "8"))) + 1
                except Exception:
                    pass
                print(f"  429 {slug}, wait {wait}s", flush=True)
                time.sleep(min(wait, 20))
                continue
            break
        time.sleep(2.2)
        if status == 200 and isinstance(data, dict) and "question" in data:
            with open(fp, "w") as f:
                json.dump(data, f, ensure_ascii=False)
            q = data["question"]
            print(f"OK {slug} | {q.get('text')} | resp={len(data.get('responses', []))} ents={len(data.get('entities', []))}", flush=True)
            done += 1
        else:
            print(f"FAIL {slug} status={status} body={str(data)[:140]}", flush=True)
    pending = [s for s in targets() if not os.path.exists(os.path.join(RAW, f"res2_{s}.json"))]
    print(f"fetched_now={done} calls={calls} pending={len(pending)}")
    if pending:
        print("pending sample:", pending[:12])


if __name__ == "__main__":
    main()
