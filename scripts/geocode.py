#!/usr/bin/env python3
"""Geocode GenRank entities with Nominatim (OSM), cached in .cache/geocode.json.

Usage:
  python3 scripts/geocode.py collect        # print how many entities need geocoding
  python3 scripts/geocode.py run [N]        # geocode up to N missing entities (1.1s apart)
"""
import json, os, re, sys, time, urllib.parse, urllib.request, collections, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, ".cache", "raw")
CACHE = os.path.join(ROOT, ".cache", "geocode.json")
UA = "CourseMate/1.0 (https://coursemate.helpaboutflux.workers.dev; helpaboutflux@gmail.com)"

REGION_CENTERS = {
    "seoul": (37.5665, 126.9780, "서울"),
    "busan": (35.1796, 129.0756, "부산"),
    "jeju": (33.4996, 126.5312, "제주"),
    "daegu": (35.8714, 128.6014, "대구"),
    "incheon": (37.4563, 126.7052, "인천"),
    "daejeon": (36.3510, 127.3850, "대전"),
}

# question file -> region slug
REGION_Q = {
    "res_cafes_busan": "busan", "res_dining_busan": "busan", "res_study_busan": "busan", "res_camp_busan": "busan",
    "res_cafes_jeju": "jeju", "res_dining_jeju": "jeju", "res_study_jeju": "jeju", "res_camp_jeju": "jeju",
    "res_cafes_daegu": "daegu", "res_dining_daegu": "daegu", "res_study_daegu": "daegu", "res_camp_daegu": "daegu",
    "res_cafes_incheon": "incheon", "res_dining_incheon": "incheon", "res_study_incheon": "incheon", "res_camp_incheon": "incheon",
    "res_cafes_daejeon": "daejeon", "res_dining_daejeon": "daejeon", "res_study_daejeon": "daejeon", "res_camp_daejeon": "daejeon",
    "res_cafes_seoul_mapo": "seoul", "res_dining_seoul_mapo": "seoul",
    "res_cafes_seoul_jongno": "seoul", "res_dining_seoul_jongno": "seoul",
    "res_cafes_seoul_seongdong": "seoul", "res_dining_seoul_seongdong": "seoul",
    "res_cafes_seoul_yongsan": "seoul", "res_dining_seoul_yongsan": "seoul",
}
NATIONAL_Q = ["res_attr_rain", "res_attr_date", "res_attr_best", "res_attr_family", "res_museum"]
RANKINGS = ["rk_attractions100", "rk_cultural100", "rk_parks", "rk_beaches"]


def consensus(d):
    stats = collections.OrderedDict()
    for r in d.get("responses", []):
        seen = set()
        for e in r.get("entities", []):
            k = e["id"]
            if k not in stats:
                stats[k] = {"id": e["id"], "slug": e["slug"], "name": e["name"], "mentions": 0, "rank1": 0, "ranks": []}
            s = stats[k]
            if k not in seen:
                s["mentions"] += 1
                seen.add(k)
            if e["rank"] == 1:
                s["rank1"] += 1
            s["ranks"].append(e["rank"])
    out = []
    for s in stats.values():
        mr = sum(s["ranks"]) / len(s["ranks"]) if s["ranks"] else 99
        s["mean_rank"] = round(mr, 2)
        s["score"] = round(s["mentions"] * 10 + s["rank1"] * 15 - mr, 2)
        out.append(s)
    out.sort(key=lambda x: (-x["score"], x["mean_rank"]))
    return out


def clean_name(name):
    n = re.sub(r"\s*\([^)]*\)\s*", " ", name).strip()
    return n or name.strip()


def haversine(lat1, lon1, lat2, lon2):
    import math
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1); dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def build_jobs():
    jobs = {}

    def add(key, queries, region=None):
        if key in jobs:
            return
        jobs[key] = {"queries": queries, "region": region}

    for fn, reg in REGION_Q.items():
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        cons = consensus(d)
        rname = REGION_CENTERS[reg][2]
        for c in cons[:5]:
            cn = clean_name(c["name"])
            key = c["id"]
            add(key, [f"{cn}, {rname}, 대한민국", f"{c['name']}, {rname}, 대한민국", f"{cn}, 대한민국"], region=reg)
    for fn in NATIONAL_Q:
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        cons = consensus(d)
        for c in cons[:10]:
            cn = clean_name(c["name"])
            add(c["id"], [f"{cn}, 대한민국", f"{c['name']}, 대한민국"], region=None)
    for fn in RANKINGS:
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        for r in d["rankings"][:100]:
            cn = clean_name(r["name"])
            add(r["id"], [f"{cn}, 대한민국", f"{r['name']}, 대한민국"], region=None)
    return jobs


def nominatim(q):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({
        "format": "jsonv2", "q": q, "limit": 3, "countrycodes": "kr", "accept-language": "ko",
    })
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read().decode())
    except Exception as e:
        return {"__error__": str(e)}


def run(limit):
    jobs = build_jobs()
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    todo = [(k, v) for k, v in jobs.items() if k not in cache]
    print(f"jobs={len(jobs)} cached={len(cache)} todo={len(todo)}")
    n = 0
    for key, job in todo:
        if n >= limit:
            break
        res = None
        for q in job["queries"]:
            out = nominatim(q)
            time.sleep(1.15)
            if isinstance(out, dict):
                print("ERR", out)
                continue
            if not out:
                continue
            # pick best valid
            for item in out:
                lat, lon = float(item["lat"]), float(item["lon"])
                if job["region"]:
                    clat, clon, _ = REGION_CENTERS[job["region"]]
                    maxkm = 80 if job["region"] == "jeju" else (30 if job["region"] == "seoul" else 60)
                    if haversine(lat, lon, clat, clon) > maxkm:
                        continue
                res = {"lat": round(lat, 6), "lon": round(lon, 6), "display_name": item.get("display_name", "")[:180], "q": q}
                break
            if res:
                break
        cache[key] = res
        n += 1
        if n % 15 == 0:
            print(f"  ... {n} done")
            json.dump(cache, open(CACHE, "w"), ensure_ascii=False)
    json.dump(cache, open(CACHE, "w"), ensure_ascii=False)
    ok = sum(1 for k, v in cache.items() if v)
    print(f"saved: processed={n} total_cached={len(cache)} resolved={ok}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "collect"
    if cmd == "collect":
        jobs = build_jobs()
        print("jobs", len(jobs))
    elif cmd == "run":
        run(int(sys.argv[2]) if len(sys.argv) > 2 else 60)
