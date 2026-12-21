#!/usr/bin/env python3
"""Geocode GenRank entities + neighborhood gazetteer via Nominatim (cached)."""
import json, os, re, sys, time, urllib.parse, urllib.request, collections, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, ".cache", "raw")
ENT_CACHE = os.path.join(ROOT, ".cache", "geocode_entities.json")
TOK_CACHE = os.path.join(ROOT, ".cache", "geocode_tokens.json")
UA = "CourseMate/1.0 (https://coursemate.helpaboutflux.workers.dev; helpaboutflux@gmail.com)"

sys.path.insert(0, os.path.join(ROOT, "scripts"))
from gazetteer import GAZ, GAZ_QUERY, extract_hints

REGION_CENTERS = {
    "seoul": (37.5665, 126.9780, "서울"),
    "busan": (35.1796, 129.0756, "부산"),
    "jeju": (33.4996, 126.5312, "제주"),
    "daegu": (35.8714, 128.6014, "대구"),
    "incheon": (37.4563, 126.7052, "인천"),
    "daejeon": (36.3510, 127.3850, "대전"),
}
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
RANKINGS = {"rk_attractions100": 80, "rk_cultural100": 80, "rk_parks": 30, "rk_beaches": 30}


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


def norm(s):
    return re.sub(r"[\s\-_·,()]", "", s).lower()


def haversine(lat1, lon1, lat2, lon2):
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1); dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def build_jobs():
    jobs = {}
    for fn, reg in REGION_Q.items():
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        cons = consensus(d)
        for c in cons[:6]:
            if c["id"] in jobs:
                continue
            hints = extract_hints(c, d.get("responses", []), reg)
            hint = max(hints.items(), key=lambda kv: kv[1])[0] if hints else None
            cn = clean_name(c["name"])
            q = f"{cn} {REGION_CENTERS[reg][2]}"
            jobs[c["id"]] = {"name": c["name"], "slug": c["slug"], "region": reg, "hint": hint, "hints": hints, "queries": [q], "kind": "regional"}
    for fn in NATIONAL_Q:
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        for c in consensus(d)[:8]:
            if c["id"] in jobs:
                continue
            jobs[c["id"]] = {"name": c["name"], "slug": c["slug"], "region": None, "hint": None, "hints": {}, "queries": [f"{clean_name(c['name'])} 대한민국"], "kind": "national"}
    for fn, n in RANKINGS.items():
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        for r in d["rankings"][:n]:
            if r["id"] in jobs:
                continue
            jobs[r["id"]] = {"name": r["name"], "slug": r["slug"], "region": None, "hint": None, "hints": {}, "queries": [f"{clean_name(r['name'])} 대한민국"], "kind": "ranking"}
    return jobs


def nom(q):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({
        "format": "jsonv2", "q": q, "limit": 1, "countrycodes": "kr", "accept-language": "ko"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode())
    except Exception as e:
        return {"err": str(e)}


def match_ok(name, disp):
    core = norm(clean_name(name))
    dn = norm(disp)
    if core in dn:
        return True
    # allow first word match (>=2 chars)
    first = norm(clean_name(name).split(" ")[0])
    return len(first) >= 2 and first in dn


def run_entities(limit, minutes=4.5):
    jobs = build_jobs()
    cache = json.load(open(ENT_CACHE)) if os.path.exists(ENT_CACHE) else {}
    t0 = time.time()
    done = 0
    for k, j in jobs.items():
        if k in cache:
            continue
        if done >= limit or time.time() - t0 > minutes * 60:
            break
        out = nom(j["queries"][0])
        time.sleep(1.05)
        done += 1
        if isinstance(out, dict) or not out:
            cache[k] = {"lat": None, "q": j["queries"][0], "err": str(out)[:120] if isinstance(out, dict) else "empty"}
            continue
        item = out[0]
        lat, lon = float(item["lat"]), float(item["lon"])
        ok = match_ok(j["name"], item.get("display_name", ""))
        if j["region"]:
            clat, clon, _ = REGION_CENTERS[j["region"]]
            maxkm = 80 if j["region"] == "jeju" else (30 if j["region"] == "seoul" else 60)
            if haversine(lat, lon, clat, clon) > maxkm:
                ok = False
        if ok:
            cache[k] = {"lat": round(lat, 6), "lon": round(lon, 6), "display": item.get("display_name", "")[:160], "q": j["queries"][0]}
        else:
            cache[k] = {"lat": None, "display": item.get("display_name", "")[:160], "q": j["queries"][0], "rejected": True}
        if done % 20 == 0:
            print(f"  entities {done} ...", flush=True)
            json.dump(cache, open(ENT_CACHE, "w"), ensure_ascii=False)
    json.dump(cache, open(ENT_CACHE, "w"), ensure_ascii=False)
    ok = sum(1 for k, v in cache.items() if v.get("lat") is not None)
    print(f"entities: jobs={len(jobs)} cached={len(cache)} resolved={ok} pending={len(jobs)-len(cache)} processed_now={done}")


def needed_tokens():
    jobs = build_jobs()
    toks = collections.defaultdict(set)
    for k, j in jobs.items():
        if j.get("hint") and j["region"]:
            toks[j["region"]].add(j["hint"])
    return toks


def run_tokens(limit=999):
    toks = needed_tokens()
    cache = json.load(open(TOK_CACHE)) if os.path.exists(TOK_CACHE) else {}
    done = 0
    for reg, ts in toks.items():
        for t in sorted(ts):
            key = f"{reg}:{t}"
            if key in cache:
                continue
            if done >= limit:
                break
            out = nom(f"{t} {GAZ_QUERY[reg]}")
            time.sleep(1.05)
            done += 1
            if isinstance(out, dict) or not out:
                cache[key] = {"lat": None}
                continue
            item = out[0]
            lat, lon = float(item["lat"]), float(item["lon"])
            clat, clon, _ = REGION_CENTERS[reg]
            if haversine(lat, lon, clat, clon) > 90:
                cache[key] = {"lat": None}
            else:
                cache[key] = {"lat": round(lat, 6), "lon": round(lon, 6), "display": item.get("display_name", "")[:120]}
    json.dump(cache, open(TOK_CACHE, "w"), ensure_ascii=False)
    ok = sum(1 for v in cache.values() if v.get("lat") is not None)
    print(f"tokens: needed={sum(len(v) for v in toks.values())} cached={len(cache)} resolved={ok} processed_now={done}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "tokens":
        run_tokens(int(sys.argv[2]) if len(sys.argv) > 2 else 999)
    elif cmd == "entities":
        run_entities(int(sys.argv[2]) if len(sys.argv) > 2 else 60, float(sys.argv[3]) if len(sys.argv) > 3 else 4.5)
    elif cmd == "stats":
        jobs = build_jobs()
        cache = json.load(open(ENT_CACHE)) if os.path.exists(ENT_CACHE) else {}
        ok = sum(1 for v in cache.values() if v.get("lat") is not None)
        print("jobs", len(jobs), "cached", len(cache), "resolved", ok)
        toks = needed_tokens()
        print("needed tokens", {k: len(v) for k, v in toks.items()})
