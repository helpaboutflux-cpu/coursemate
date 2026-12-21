#!/usr/bin/env python3
"""Enrichment geocoder: new travel cities, hub districts and deeper consensus rows.

Reads cached GenRank responses (.cache/raw/res_*.json, res2_*.json), geocodes the
consensus entities with Nominatim (1 req/s, cached in .cache/geocode_extra.json),
falls back to gazetteer neighborhood tokens (.cache/geocode_tokens.json), and
stores deterministic jittered neighborhood coordinates when OSM has no shop.

Usage: python3 scripts/geocode3.py [max_seconds]
"""
import collections, hashlib, json, os, re, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import geocode2 as g2
from gazetteer import GAZ, GAZ_QUERY, extract_hints

RAW = os.path.join(ROOT, ".cache", "raw")
EXTRA = os.path.join(ROOT, ".cache", "geocode_extra.json")
TOK = g2.TOK_CACHE
OLD = g2.ENT_CACHE

# snapshot region -> (center lat, lon, radiusKm)
SNAP_REGION = {
    "seoul": (37.5665, 126.9780, 30), "busan": (35.1796, 129.0756, 45), "jeju": (33.4996, 126.5312, 65),
    "daegu": (35.8714, 128.6014, 45), "incheon": (37.4563, 126.7052, 50), "daejeon": (36.3510, 127.3850, 32),
    "gangneung": (37.7519, 128.8761, 42), "jeonju": (35.8242, 127.1480, 32), "yeosu": (34.7604, 127.6622, 45),
    "suwon": (37.2636, 127.0286, 28), "gyeongju": (35.8562, 129.2247, 38),
}

# raw res2 slug suffix -> (snapshot region, nominatim label, query center, maxKm)
DISTRICT = {
    "gangneung": ("gangneung", "강릉", (37.7519, 128.8761), 42),
    "jeonju": ("jeonju", "전주", (35.8242, 127.1480), 32),
    "yeosu": ("yeosu", "여수", (34.7604, 127.6622), 45),
    "gg-suwon": ("suwon", "수원", (37.2636, 127.0286), 28),
    "seoul-gangnam": ("seoul", "서울 강남구", (37.5172, 127.0473), 10),
    "seoul-seocho": ("seoul", "서울 서초구", (37.4837, 127.0324), 10),
    "seoul-songpa": ("seoul", "서울 송파구", (37.5145, 127.1059), 10),
    "seoul-gwangjin": ("seoul", "서울 광진구", (37.5384, 127.0823), 10),
    "seoul-yeongdeungpo": ("seoul", "서울 영등포구", (37.5264, 126.8963), 10),
    "seoul-jongno": ("seoul", "서울 종로구", (37.5730, 126.9794), 10),
    "seoul-seongdong": ("seoul", "서울 성동구", (37.5634, 127.0369), 10),
    "seoul-yongsan": ("seoul", "서울 용산구", (37.5326, 126.9906), 10),
    "busan-haeundae": ("busan", "부산 해운대구", (35.1631, 129.1636), 12),
    "busan-seomyeon": ("busan", "부산 부산진구", (35.1629, 129.0532), 12),
    "incheon-songdo": ("incheon", "인천 연수구", (37.4102, 126.6783), 15),
    "incheon-bupyeong": ("incheon", "인천 부평구", (37.5071, 126.7218), 10),
    "daegu-suseong": ("daegu", "대구 수성구", (35.8582, 128.6306), 12),
    "daejeon-dunsan": ("daejeon", "대전 서구", (36.3510, 127.3840), 12),
}
DISTRICT_SLUGS = list(DISTRICT.keys())


def jitter(key, scale_lat=0.006, scale_lon=0.007):
    h = hashlib.sha1(key.encode()).digest()
    a = (h[0] / 255.0 - 0.5) * 2 * scale_lat
    b = (h[1] / 255.0 - 0.5) * 2 * scale_lon
    return round(a, 6), round(b, 6)


def raw_consensus_map():
    """entity id -> {name, responses, file spec}"""
    jobs = {}
    # old regional files
    for fn, reg in g2.REGION_Q.items():
        fp = os.path.join(RAW, fn + ".json")
        if not os.path.exists(fp):
            continue
        d = json.load(open(fp))
        for i, c in enumerate(g2.consensus(d)[:12]):
            if c["id"] in jobs:
                continue
            center = SNAP_REGION[reg]
            jobs[c["id"]] = {"name": c["name"], "slug": c["slug"], "region": reg, "tokenRegion": reg,
                             "label": GAZ_QUERY[reg], "center": (center[0], center[1]), "maxKm": center[2],
                             "responses": d.get("responses", []), "rank": i + 1, "old_rank": i + 1}
    # new res2 files
    for fn in sorted(os.listdir(RAW)):
        if not (fn.startswith("res2_") and fn.endswith(".json")):
            continue
        slug = fn[5:-5]
        suffix = slug.split("--", 1)[1]
        spec = DISTRICT.get(suffix)
        if not spec:
            continue
        reg, label, center, maxkm = spec
        d = json.load(open(os.path.join(RAW, fn)))
        topn = 12 if reg in ("gangneung", "jeonju", "yeosu", "suwon") else 8
        for i, c in enumerate(g2.consensus(d)[:topn]):
            if c["id"] in jobs:
                jobs[c["id"]]["files"] = jobs[c["id"]].get("files", []) + [slug]
                continue
            jobs[c["id"]] = {"name": c["name"], "slug": c["slug"], "region": reg, "tokenRegion": reg,
                             "label": label, "center": (center[0], center[1]), "maxKm": maxkm,
                             "responses": d.get("responses", []), "rank": i + 1, "kind": "res2", "file": slug}
    return jobs


def main():
    max_seconds = int(sys.argv[1]) if len(sys.argv) > 1 else 260
    extra = json.load(open(EXTRA)) if os.path.exists(EXTRA) else {}
    old = json.load(open(OLD)) if os.path.exists(OLD) else {}
    tok = json.load(open(TOK)) if os.path.exists(TOK) else {}
    jobs = raw_consensus_map()
    print(f"jobs={len(jobs)} extra_cached={len(extra)} old_cached={len(old)}")
    t0 = time.time()
    calls = 0
    # prioritize: new cities res2 (top 12) -> hub districts res2 (top 8) -> old ranks 7..12
    def prio(kv):
        k, j = kv
        if j.get("kind") == "res2" and j["region"] in ("gangneung", "jeonju", "yeosu", "suwon"):
            return (0, j["rank"])
        if j.get("kind") == "res2":
            return (1, j["rank"])
        return (2, j["rank"])
    order = sorted(jobs.items(), key=prio)
    stop = False
    for k, j in order:
        if k in extra or k in old:
            continue
        if time.time() - t0 > max_seconds:
            stop = True
            break
        entry = None
        # 1) hint-first: neighborhood token from gazetteer (cached per region:token)
        hints = extract_hints({"name": j["name"]}, j["responses"], j["tokenRegion"])
        if hints:
            hint = max(hints.items(), key=lambda kv: kv[1])[0]
            tkey = f"{j['tokenRegion']}:{hint}"
            if tkey not in tok:
                tout = g2.nom(f"{hint} {GAZ_QUERY[j['tokenRegion']]}")
                time.sleep(1.12)
                calls += 1
                if isinstance(tout, dict):
                    time.sleep(4)
                    tout = g2.nom(f"{hint} {GAZ_QUERY[j['tokenRegion']]}")
                    time.sleep(1.12)
                    calls += 1
                if tout and not isinstance(tout, dict):
                    it = tout[0]
                    tlat, tlon = float(it["lat"]), float(it["lon"])
                    rad = SNAP_REGION[j["region"]][2] + 12
                    if g2.haversine(tlat, tlon, j["center"][0], j["center"][1]) <= max(rad, j["maxKm"] + 25):
                        tok[tkey] = {"lat": round(tlat, 6), "lon": round(tlon, 6), "display": it.get("display_name", "")[:120]}
                    else:
                        tok[tkey] = {"lat": None, "rejected": True}
                else:
                    tok[tkey] = {"lat": None, "err": "nom"}
            if tok.get(tkey, {}).get("lat") is not None:
                jl, jo = jitter(k)
                entry = {"lat": round(tok[tkey]["lat"] + jl, 6), "lon": round(tok[tkey]["lon"] + jo, 6),
                         "precision": "neighborhood", "label": hint, "display": tok[tkey].get("display", "")[:160], "q": tkey}
        # 2) exact Nominatim lookup of the entity name
        if entry is None:
            q = f"{g2.clean_name(j['name'])} {j['label']}"
            out = g2.nom(q)
            time.sleep(1.12)
            calls += 1
            if isinstance(out, dict):
                time.sleep(4)
                out = g2.nom(q)
                time.sleep(1.12)
                calls += 1
            if out and not isinstance(out, dict):
                item = out[0]
                lat, lon = float(item["lat"]), float(item["lon"])
                disp = item.get("display_name", "")
                d = g2.haversine(lat, lon, j["center"][0], j["center"][1])
                if g2.match_ok(j["name"], disp) and d <= j["maxKm"]:
                    entry = {"lat": round(lat, 6), "lon": round(lon, 6), "precision": "exact", "label": disp.split(",")[0][:40],
                             "display": disp[:160], "q": q}
        if entry is None:
            entry = {"lat": None, "q": f"{g2.clean_name(j['name'])} {j['label']}", "err": "empty"}
        extra[k] = entry
        if calls % 25 == 0:
            json.dump(extra, open(EXTRA, "w"), ensure_ascii=False)
            json.dump(tok, open(TOK, "w"), ensure_ascii=False)
            print(f"  calls={calls} extra={len(extra)} elapsed={int(time.time()-t0)}s", flush=True)
    json.dump(extra, open(EXTRA, "w"), ensure_ascii=False)
    json.dump(tok, open(TOK, "w"), ensure_ascii=False)
    ok = sum(1 for v in extra.values() if v.get("lat") is not None)
    ex = sum(1 for v in extra.values() if v.get("precision") == "exact")
    nb = sum(1 for v in extra.values() if v.get("precision") == "neighborhood")
    remain = [k for k in jobs if k not in extra and k not in old]
    print(f"calls={calls} extra={len(extra)} resolved={ok} (exact={ex}, hood={nb}) remaining_jobs={len(remain)} stopped_by_time={stop}")


if __name__ == "__main__":
    main()
