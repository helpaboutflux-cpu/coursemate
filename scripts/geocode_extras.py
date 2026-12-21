#!/usr/bin/env python3
"""Targeted geocoding for region-relevant ranking entities found beyond page 1."""
import json, os, re, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import geocode2 as g2

RAW = os.path.join(ROOT, ".cache", "raw")
FILES = ["rk_attractions_p2", "rk_attractions_p3", "rk_attr_p4", "rk_attr_p5", "rk_attr_p6", "rk_attr_p7", "rk_cultural_p2", "rk_cultural_p3"]
KW = ["대구", "동촌", "수성못", "아르떼수성", "83타워", "부산", "해운대", "광안", "태종대", "감천", "송도", "인천", "개항", "월미", "을왕리", "영종", "제주", "서귀포", "성산", "협재", "함덕", "한라", "오름", "올레", "대전", "유성", "오월드", "한밭", "대청", "엑스포", "한빛탑"]


def city_for(name):
    if name.startswith("부산") or "송도해수욕장" in name or "청사포" in name or "달맞이고개" in name:
        return "busan"
    if name.startswith("대구") or name in ("수성못", "아르떼수성랜드", "83타워 대구"):
        return "daegu"
    if name.startswith("대전") or name in ("엑스포과학공원", "한빛탑"):
        return "daejeon"
    if name.startswith("인천") or name in ("송도 한옥마을", "송도해상케이블카", "개항장"):
        return "incheon"
    if name.startswith("제주") or name in ("협재", "함덕", "한라산 국립공원"):
        return "jeju"
    if "대구" in name: return "daegu"
    if "부산" in name: return "busan"
    if "인천" in name: return "incheon"
    if "대전" in name: return "daejeon"
    if "제주" in name: return "jeju"
    return None


def main():
    cache = json.load(open(g2.ENT_CACHE)) if os.path.exists(g2.ENT_CACHE) else {}
    todo = {}
    for fn in FILES:
        d = json.load(open(os.path.join(RAW, fn + ".json")))
        for r in d["rankings"]:
            if not any(k in r["name"] for k in KW):
                continue
            if r["id"] in cache: continue
            city = city_for(r["name"])
            if not city: continue
            cn = g2.clean_name(r["name"]).replace("대구 ", "").replace("부산 ", "").replace("인천 ", "").replace("제주 ", "").replace("대전 ", "")
            todo[r["id"]] = {"name": r["name"], "q": f"{cn} {g2.REGION_CENTERS[city][2]}", "region": city}
    print("todo", len(todo))
    n = 0
    for k, j in todo.items():
        out = g2.nom(j["q"])
        time.sleep(1.05)
        n += 1
        if not out or isinstance(out, dict):
            cache[k] = {"lat": None, "q": j["q"], "err": "empty"}
            continue
        item = out[0]
        lat, lon = float(item["lat"]), float(item["lon"])
        clat, clon, _ = g2.REGION_CENTERS[j["region"]]
        maxkm = 80 if j["region"] == "jeju" else 60
        ok = g2.haversine(lat, lon, clat, clon) <= maxkm and g2.match_ok(j["name"], item.get("display_name", ""))
        cache[k] = {"lat": round(lat, 6) if ok else None, "lon": round(lon, 6) if ok else None, "q": j["q"],
                    "display": item.get("display_name", "")[:160], **({} if ok else {"rejected": True})}
        print("OK " if ok else "NO ", j["name"], "=>", item.get("display_name", "")[:70])
    json.dump(cache, open(g2.ENT_CACHE, "w"), ensure_ascii=False)
    print("done", n)


if __name__ == "__main__":
    main()
