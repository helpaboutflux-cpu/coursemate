#!/usr/bin/env python3
"""Build src/snapshot.json from cached GenRank API v2 responses + geocode caches."""
import json, os, re, sys, hashlib, collections, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, ".cache", "raw")
OUT = os.path.join(ROOT, "src", "snapshot.json")
EXTRA_CACHE = os.path.join(ROOT, ".cache", "geocode_extra.json")
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import geocode2 as g2
from gazetteer import GAZ

REGION_INFO = {
    "seoul": {"name": "서울", "fullName": "서울특별시", "center": [37.5665, 126.9780], "radiusKm": 30, "districts": ["마포", "성동", "종로", "용산"]},
    "busan": {"name": "부산", "fullName": "부산광역시", "center": [35.1796, 129.0756], "radiusKm": 45},
    "jeju": {"name": "제주", "fullName": "제주특별자치도", "center": [33.4996, 126.5312], "radiusKm": 65},
    "daegu": {"name": "대구", "fullName": "대구광역시", "center": [35.8714, 128.6014], "radiusKm": 45},
    "incheon": {"name": "인천", "fullName": "인천광역시", "center": [37.4563, 126.7052], "radiusKm": 50},
    "daejeon": {"name": "대전", "fullName": "대전광역시", "center": [36.3510, 127.3850], "radiusKm": 32},
    "gangneung": {"name": "강릉", "fullName": "강원특별자치도 강릉시", "center": [37.7519, 128.8761], "radiusKm": 42},
    "gyeongju": {"name": "경주", "fullName": "경상북도 경주시", "center": [35.8562, 129.2247], "radiusKm": 38},
    "jeonju": {"name": "전주", "fullName": "전북특별자치도 전주시", "center": [35.8242, 127.1480], "radiusKm": 32},
    "yeosu": {"name": "여수", "fullName": "전라남도 여수시", "center": [34.7604, 127.6622], "radiusKm": 45},
    "suwon": {"name": "수원", "fullName": "경기도 수원시", "center": [37.2636, 127.0286], "radiusKm": 28},
}

REGION_QUESTIONS = {
    "seoul": {
        "cafe": ["places-cafes--seoul-mapo", "places-cafes--seoul-jongno", "places-cafes--seoul-seongdong", "places-cafes--seoul-yongsan",
                 "places-cafes--seoul-gangnam", "places-cafes--seoul-seocho", "places-cafes--seoul-songpa", "places-cafes--seoul-gwangjin", "places-cafes--seoul-yeongdeungpo"],
        "dining": ["places-dining--seoul-mapo", "places-dining--seoul-jongno", "places-dining--seoul-seongdong", "places-dining--seoul-yongsan",
                   "places-dining--seoul-gangnam", "places-dining--seoul-seocho", "places-dining--seoul-songpa", "places-dining--seoul-gwangjin", "places-dining--seoul-yeongdeungpo"],
        "study": ["places-study-cafes--seoul-jongno", "places-study-cafes--seoul-seongdong", "places-study-cafes--seoul-yongsan", "places-study-cafes--seoul-gangnam",
                  "places-study-cafes--seoul-songpa", "places-study-cafes--seoul-gwangjin", "places-study-cafes--seoul-yeongdeungpo"],
        "camp": [],
        "districts": {"places-cafes--seoul-mapo": "마포", "places-cafes--seoul-jongno": "종로", "places-cafes--seoul-seongdong": "성동", "places-cafes--seoul-yongsan": "용산",
                      "places-dining--seoul-mapo": "마포", "places-dining--seoul-jongno": "종로", "places-dining--seoul-seongdong": "성동", "places-dining--seoul-yongsan": "용산",
                      "places-cafes--seoul-gangnam": "강남", "places-cafes--seoul-seocho": "서초", "places-cafes--seoul-songpa": "송파", "places-cafes--seoul-gwangjin": "건대", "places-cafes--seoul-yeongdeungpo": "영등포",
                      "places-dining--seoul-gangnam": "강남", "places-dining--seoul-seocho": "서초", "places-dining--seoul-songpa": "송파", "places-dining--seoul-gwangjin": "건대", "places-dining--seoul-yeongdeungpo": "영등포",
                      "places-study-cafes--seoul-jongno": "종로", "places-study-cafes--seoul-seongdong": "성수", "places-study-cafes--seoul-yongsan": "용산", "places-study-cafes--seoul-gangnam": "강남",
                      "places-study-cafes--seoul-songpa": "송파", "places-study-cafes--seoul-gwangjin": "건대", "places-study-cafes--seoul-yeongdeungpo": "영등포"},
    },
    "busan": {
        "cafe": ["places-cafes--busan", "places-cafes--busan-haeundae", "places-cafes--busan-seomyeon"],
        "dining": ["places-dining--busan", "places-dining--busan-haeundae", "places-dining--busan-seomyeon"],
        "study": ["places-study-cafes--busan", "places-study-cafes--busan-haeundae", "places-study-cafes--busan-seomyeon"],
        "camp": ["places-campsites--busan"],
        "districts": {"places-cafes--busan-haeundae": "해운대", "places-cafes--busan-seomyeon": "서면",
                      "places-dining--busan-haeundae": "해운대", "places-dining--busan-seomyeon": "서면",
                      "places-study-cafes--busan-haeundae": "해운대", "places-study-cafes--busan-seomyeon": "서면"},
    },
    "jeju": {"cafe": ["places-cafes--jeju"], "dining": ["places-dining--jeju"], "study": ["places-study-cafes--jeju"], "camp": ["places-campsites--jeju"]},
    "daegu": {
        "cafe": ["places-cafes--daegu", "places-cafes--daegu-suseong"],
        "dining": ["places-dining--daegu", "places-dining--daegu-suseong"],
        "study": ["places-study-cafes--daegu", "places-study-cafes--daegu-suseong"],
        "camp": ["places-campsites--daegu", "places-campsites--daegu-suseong"],
        "districts": {"places-cafes--daegu-suseong": "수성", "places-dining--daegu-suseong": "수성", "places-study-cafes--daegu-suseong": "수성", "places-campsites--daegu-suseong": "수성"},
    },
    "incheon": {
        "cafe": ["places-cafes--incheon", "places-cafes--incheon-songdo", "places-cafes--incheon-bupyeong"],
        "dining": ["places-dining--incheon", "places-dining--incheon-songdo", "places-dining--incheon-bupyeong"],
        "study": ["places-study-cafes--incheon", "places-study-cafes--incheon-songdo", "places-study-cafes--incheon-bupyeong"],
        "camp": ["places-campsites--incheon", "places-campsites--incheon-songdo"],
        "districts": {"places-cafes--incheon-songdo": "송도", "places-cafes--incheon-bupyeong": "부평",
                      "places-dining--incheon-songdo": "송도", "places-dining--incheon-bupyeong": "부평",
                      "places-study-cafes--incheon-songdo": "송도", "places-study-cafes--incheon-bupyeong": "부평",
                      "places-campsites--incheon-songdo": "송도"},
    },
    "daejeon": {
        "cafe": ["places-cafes--daejeon", "places-cafes--daejeon-dunsan"],
        "dining": ["places-dining--daejeon", "places-dining--daejeon-dunsan"],
        "study": ["places-study-cafes--daejeon"],
        "camp": ["places-campsites--daejeon"],
        "districts": {"places-cafes--daejeon-dunsan": "둔산", "places-dining--daejeon-dunsan": "둔산"},
    },
    "gangneung": {"cafe": ["places-cafes--gangneung"], "dining": ["places-dining--gangneung"], "study": ["places-study-cafes--gangneung"], "camp": ["places-campsites--gangneung"]},
    "gyeongju": {"cafe": [], "dining": [], "study": [], "camp": []},
    "jeonju": {"cafe": ["places-cafes--jeonju"], "dining": ["places-dining--jeonju"], "study": ["places-study-cafes--jeonju"], "camp": ["places-campsites--jeonju"]},
    "yeosu": {"cafe": ["places-cafes--yeosu"], "dining": ["places-dining--yeosu"], "study": ["places-study-cafes--yeosu"], "camp": ["places-campsites--yeosu"]},
    "suwon": {"cafe": ["places-cafes--gg-suwon"], "dining": ["places-dining--gg-suwon"], "study": ["places-study-cafes--gg-suwon"], "camp": ["places-campsites--gg-suwon"]},
}

# raw res2_* question file suffix -> snapshot region
RES2_REGION = {
    "gangneung": "gangneung", "jeonju": "jeonju", "yeosu": "yeosu", "gg-suwon": "suwon",
    "seoul-gangnam": "seoul", "seoul-seocho": "seoul", "seoul-songpa": "seoul", "seoul-gwangjin": "seoul", "seoul-yeongdeungpo": "seoul",
    "seoul-jongno": "seoul", "seoul-seongdong": "seoul", "seoul-yongsan": "seoul",
    "busan-haeundae": "busan", "busan-seomyeon": "busan",
    "incheon-songdo": "incheon", "incheon-bupyeong": "incheon",
    "daegu-suseong": "daegu", "daejeon-dunsan": "daejeon",
}

CATEGORY_INFO = {
    "places-travel-attractions": {"name": "관광 명소", "blurb": "AI 6곳이 꼽은 국내 관광 명소 순위. 지역별 코스의 오전·오후 명소로 이어집니다.", "rankingFile": "rk_attractions100", "question": "travel-attractions-best-general"},
    "places-cultural": {"name": "박물관 및 문화 명소", "blurb": "박물관·미술관·궁궐 등 실내 문화 명소 순위. 비 오는 날 코스의 실내 일정에 쓰입니다.", "rankingFile": "rk_cultural100", "question": "cultural-best-general-9"},
    "places-travel-parks": {"name": "국립공원", "blurb": "국립공원·자연 명소 순위. 가족 나들이와 걷기 코스에 연결됩니다.", "rankingFile": "rk_parks", "question": "travel-attractions-best-general"},
    "places-travel-beaches": {"name": "해변", "blurb": "국내 해변 순위. 부산·제주·인천 바다 코스의 야외 일정에 쓰입니다.", "rankingFile": "rk_beaches", "question": "travel-attractions-best-general"},
    "places-cafes": {"name": "카페 및 베이커리", "blurb": "지역별 '카페 추천해 줘' 질문에 AI 6곳이 답한 카페 순위.", "rankingFile": "rk_cafes", "question": "places-cafes--busan"},
    "places-dining": {"name": "식당", "blurb": "지역별 '맛집 추천해 줘' 질문에 AI 6곳이 답한 식당 순위.", "rankingFile": "rk_dining", "question": "places-dining--busan"},
    "places-study-cafes": {"name": "스터디카페 및 독서실", "blurb": "조용히 머물기 좋은 지역 스터디카페 순위. 비 오는 날·혼자 걷기 코스에 쓰입니다.", "rankingFile": "rk_study", "question": "places-study-cafes--busan"},
    "places-campsites": {"name": "캠핑장 및 글램핑", "blurb": "지역 캠핑장·야영장 순위. 가족 나들이 코스의 야외 일정에 쓰입니다.", "rankingFile": "rk_campsites", "question": "places-campsites--busan"},
}

QUESTION_FILES = {
    "places-cafes--busan": ("res_cafes_busan", "busan"), "places-dining--busan": ("res_dining_busan", "busan"),
    "places-study-cafes--busan": ("res_study_busan", "busan"), "places-campsites--busan": ("res_camp_busan", "busan"),
    "places-cafes--jeju": ("res_cafes_jeju", "jeju"), "places-dining--jeju": ("res_dining_jeju", "jeju"),
    "places-study-cafes--jeju": ("res_study_jeju", "jeju"), "places-campsites--jeju": ("res_camp_jeju", "jeju"),
    "places-cafes--daegu": ("res_cafes_daegu", "daegu"), "places-dining--daegu": ("res_dining_daegu", "daegu"),
    "places-study-cafes--daegu": ("res_study_daegu", "daegu"), "places-campsites--daegu": ("res_camp_daegu", "daegu"),
    "places-cafes--incheon": ("res_cafes_incheon", "incheon"), "places-dining--incheon": ("res_dining_incheon", "incheon"),
    "places-study-cafes--incheon": ("res_study_incheon", "incheon"), "places-campsites--incheon": ("res_camp_incheon", "incheon"),
    "places-cafes--daejeon": ("res_cafes_daejeon", "daejeon"), "places-dining--daejeon": ("res_dining_daejeon", "daejeon"),
    "places-study-cafes--daejeon": ("res_study_daejeon", "daejeon"), "places-campsites--daejeon": ("res_camp_daejeon", "daejeon"),
    "places-cafes--seoul-mapo": ("res_cafes_seoul_mapo", "seoul"), "places-dining--seoul-mapo": ("res_dining_seoul_mapo", "seoul"),
    "places-cafes--seoul-jongno": ("res_cafes_seoul_jongno", "seoul"), "places-dining--seoul-jongno": ("res_dining_seoul_jongno", "seoul"),
    "places-cafes--seoul-seongdong": ("res_cafes_seoul_seongdong", "seoul"), "places-dining--seoul-seongdong": ("res_dining_seoul_seongdong", "seoul"),
    "places-cafes--seoul-yongsan": ("res_cafes_seoul_yongsan", "seoul"), "places-dining--seoul-yongsan": ("res_dining_seoul_yongsan", "seoul"),
    "travel-attractions-best-general": ("res_attr_best", None), "travel-attractions-best-general-4": ("res_attr_date", None),
    "travel-attractions-best-general-2": ("res_attr_rain", None), "attractions-families-ko": ("res_attr_family", None),
    "cultural-best-general-9": ("res_museum", None),
}

for _fn in sorted(os.listdir(RAW)):
    if _fn.startswith("res2_") and _fn.endswith(".json"):
        _slug = _fn[5:-5]
        _suffix = _slug.split("--", 1)[1]
        if _suffix in RES2_REGION:
            QUESTION_FILES[_slug] = (_fn[:-5], RES2_REGION[_suffix])

CATEGORY_NAME = {
    "places-cafes": "카페 및 베이커리", "places-dining": "식당", "places-study-cafes": "스터디카페 및 독서실", "places-campsites": "캠핑장 및 글램핑",
    "places-travel-attractions": "관광 명소", "places-cultural": "박물관 및 문화 명소", "places-travel-parks": "국립공원", "places-travel-beaches": "해변",
}


def clean_name(name):
    n = re.sub(r"\s*\([^)]*\)\s*", " ", name).strip()
    return n or name.strip()


def jitter(key, scale_lat=0.006, scale_lon=0.007):
    h = hashlib.sha1(key.encode()).digest()
    a = (h[0] / 255.0 - 0.5) * 2 * scale_lat
    b = (h[1] / 255.0 - 0.5) * 2 * scale_lon
    return round(a, 6), round(b, 6)


def summarize_question(slug, raw, region):
    q = raw["question"]
    models = [{"id": m["model_id"], "name": m["name"], "provider": m["provider"], "weight": m["weight"]} for m in raw.get("models", [])]
    mname = {m["id"]: m["name"] for m in models}
    stats = collections.OrderedDict()
    responses = []
    domain_counts = collections.Counter()
    for r in raw.get("responses", []):
        ents = r.get("entities", [])
        for e in ents:
            k = e["id"]
            if k not in stats:
                stats[k] = {"id": e["id"], "slug": e["slug"], "name": e["name"], "mentions": 0, "rank1": 0, "ranks": [], "pickModels": [], "rank1Models": []}
            st = stats[k]
            if e["rank"] == 1 and r["model_id"] not in st["rank1Models"]:
                st["rank1"] += 1
                st["rank1Models"].append(mname.get(r["model_id"], r["model_id"]))
        for e in ents:
            st = stats[e["id"]]
            if mname.get(r["model_id"]) not in st["pickModels"]:
                st["mentions"] += 1
                st["pickModels"].append(mname.get(r["model_id"]))
                st["ranks"].append(e["rank"])
        cits = []
        for c in r.get("citations", [])[:6]:
            cits.append({"url": c.get("url"), "domain": c.get("domain"), "title": c.get("title")})
            if c.get("domain"):
                domain_counts[c["domain"]] += 1
        responses.append({
            "modelId": r["model_id"], "modelName": mname.get(r["model_id"], r["model_id"]), "status": r.get("status"),
            "text": (r.get("response_text") or "")[:1400],
            "entities": [{"id": e["id"], "slug": e["slug"], "name": e["name"], "rank": e["rank"]} for e in ents[:12]],
            "citations": cits,
        })
    consensus = []
    for st in stats.values():
        mr = sum(st["ranks"]) / len(st["ranks"]) if st["ranks"] else 99
        consensus.append({
            "id": st["id"], "slug": st["slug"], "name": st["name"], "mentions": st["mentions"], "rank1": st["rank1"],
            "meanRank": round(mr, 2), "score": round(st["mentions"] * 10 + st["rank1"] * 15 - mr, 2),
            "pickModels": st["pickModels"], "rank1Models": st["rank1Models"], "bestRank": min(st["ranks"]) if st["ranks"] else None,
        })
    consensus.sort(key=lambda x: (-x["score"], x["meanRank"]))
    model_picks = []
    for r in raw.get("responses", []):
        top = next((e for e in r.get("entities", []) if e["rank"] == 1), None)
        model_picks.append({"modelId": r["model_id"], "modelName": mname.get(r["model_id"], r["model_id"]), "status": r.get("status"),
                            "top": {"id": top["id"], "slug": top["slug"], "name": top["name"]} if top else None})
    return {
        "slug": slug, "text": q["text"], "week_start": raw.get("week_start"), "region": region,
        "categoryKey": (q.get("categories") or [None])[0], "categoryName": CATEGORY_NAME.get((q.get("categories") or [None])[0], ""),
        "models": models, "responses": responses, "consensus": consensus, "modelPicks": model_picks,
        "stats": {"uniqueEntities": len(raw.get("entities", [])), "okModels": sum(1 for r in raw.get("responses", []) if r.get("status") == "ok"),
                  "citedDomains": [{"domain": d, "count": c} for d, c in domain_counts.most_common(6)]},
    }


def main():
    ent_cache = json.load(open(g2.ENT_CACHE)) if os.path.exists(g2.ENT_CACHE) else {}
    extra_cache = json.load(open(EXTRA_CACHE)) if os.path.exists(EXTRA_CACHE) else {}
    tok_cache = json.load(open(g2.TOK_CACHE)) if os.path.exists(g2.TOK_CACHE) else {}
    jobs = g2.build_jobs()
    questions = {}
    coords = {}
    for slug, (fn, region) in QUESTION_FILES.items():
        raw = json.load(open(os.path.join(RAW, fn + ".json")))
        questions[slug] = summarize_question(slug, raw, region)
        # coordinates for top consensus entities
        for c in questions[slug]["consensus"][:12]:
            if c["id"] in coords:
                continue
            ec = ent_cache.get(c["id"])
            xc = extra_cache.get(c["id"])
            if ec and ec.get("lat") is not None:
                disp = ec.get("display") or ""
                coords[c["id"]] = {"lat": ec["lat"], "lon": ec["lon"], "precision": "exact", "label": disp.split(",")[0], "display": disp}
            elif xc and xc.get("lat") is not None:
                coords[c["id"]] = {"lat": xc["lat"], "lon": xc["lon"], "precision": xc.get("precision", "exact"), "label": xc.get("label", ""), "display": xc.get("display", "")}
            elif region:
                job = jobs.get(c["id"]) or {}
                hint = job.get("hint")
                tc = tok_cache.get(f"{region}:{hint}") if hint else None
                if tc and tc.get("lat") is not None:
                    jla, jlo = jitter(c["id"])
                    coords[c["id"]] = {"lat": round(tc["lat"] + jla, 6), "lon": round(tc["lon"] + jlo, 6), "precision": "neighborhood", "label": hint}
                else:
                    clat, clon = REGION_INFO[region]["center"]
                    jla, jlo = jitter(c["id"], 0.02, 0.024)
                    coords[c["id"]] = {"lat": round(clat + jla, 6), "lon": round(clon + jlo, 6), "precision": "city", "label": REGION_INFO[region]["name"]}

    RANKING_FILES = {
        "places-travel-attractions": ["rk_attractions100", "rk_attractions_p2", "rk_attractions_p3", "rk_attr_p4", "rk_attr_p5", "rk_attr_p6", "rk_attr_p7"],
        "places-cultural": ["rk_cultural100", "rk_cultural_p2", "rk_cultural_p3"],
        "places-travel-parks": ["rk_parks"],
        "places-travel-beaches": ["rk_beaches"],
        "places-cafes": ["rk_cafes"], "places-dining": ["rk_dining"],
        "places-study-cafes": ["rk_study"], "places-campsites": ["rk_campsites"],
    }
    CITY_LEVEL = {"서울", "부산", "제주", "대구", "인천", "대전", "경주", "전주", "강릉", "속초", "평창", "여수", "수원시", "전라남도 여수시", "강원도", "경기도", "인천 (소야도)"}
    BAD_NAMES = {"만리장성", "자이언", "자유의 여신상", "양동마을", "성수동"}
    rankings = {}
    for key, files in RANKING_FILES.items():
        info = CATEGORY_INFO[key]
        items = []
        seen = set()
        week = None
        total = None
        for fn in files:
            d = json.load(open(os.path.join(RAW, fn + ".json")))
            week = week or d.get("week_start")
            total = total if total is not None else d.get("total")
            for r in d["rankings"]:
                if r["id"] in seen:
                    continue
                seen.add(r["id"])
                items.append({"id": r["id"], "slug": r["slug"], "name": r["name"], "rank": r["rank"], "score": r["score"], "prev": r.get("previous_rank")})
                if r["id"] not in coords:
                    ec = ent_cache.get(r["id"])
                    xc = extra_cache.get(r["id"])
                    if ec and ec.get("lat") is not None:
                        disp = ec.get("display") or ""
                        coords[r["id"]] = {"lat": ec["lat"], "lon": ec["lon"], "precision": "exact", "label": disp.split(",")[0], "display": disp}
                    elif xc and xc.get("lat") is not None:
                        coords[r["id"]] = {"lat": xc["lat"], "lon": xc["lon"], "precision": xc.get("precision", "exact"), "label": xc.get("label", ""), "display": xc.get("display", "")}
        items.sort(key=lambda x: x["rank"])
        rankings[key] = {"key": key, "name": info["name"], "week_start": week, "total": total, "items": items}
    # drop city-level / false-positive coordinates (only exact geocodes; keep neighborhood/city fallbacks)
    all_names = {}
    for q in questions.values():
        for c in q["consensus"]:
            all_names[c["id"]] = c["name"]
    for rk in rankings.values():
        for it in rk["items"]:
            all_names[it["id"]] = it["name"]
    for k in list(coords.keys()):
        cd = coords[k]
        disp = cd.get("display", "")
        lbl = cd.get("label", "")
        nm = all_names.get(k, "")
        if nm in CITY_LEVEL or nm in BAD_NAMES or (cd.get("precision") == "exact" and (lbl in CITY_LEVEL or lbl in BAD_NAMES or "성형외과" in disp or ("지하상가" in disp and nm == "대구"))):
            del coords[k]

    runs = json.load(open(os.path.join(RAW, "runs.json")))
    kruns = [r for r in runs["runs"] if r.get("language") == "ko" and r.get("status") == "completed"]
    kruns.sort(key=lambda r: r["week_start"], reverse=True)
    week_start = kruns[0]["week_start"]
    prev_week = kruns[1]["week_start"] if len(kruns) > 1 else None
    wd = datetime.date.fromisoformat(week_start) + datetime.timedelta(days=6)
    iso = wd.isocalendar()
    meta = {
        "api_version": runs["meta"].get("api_version", "v2"),
        "methodology_version": runs["meta"].get("methodology_version", "7.2"),
        "week_start": week_start, "prev_week_start": prev_week,
        "week_label": f"{iso[0]}-{iso[1]:02d} 주", "edition_label": f"{iso[0]}-{iso[1]:02d} 주 · {week_start} 에디션",
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "source": "GenRank.com",
        "models": questions["places-cafes--busan"]["models"],
    }
    regions = {}
    for slug, info in REGION_INFO.items():
        regions[slug] = {"slug": slug, "name": info["name"], "fullName": info["fullName"], "center": info["center"], "radiusKm": info["radiusKm"], "questions": REGION_QUESTIONS[slug],
                         "districts": info.get("districts", REGION_QUESTIONS[slug].get("districts", {}))}
    categories = {k: {"key": k, "name": v["name"], "blurb": v["blurb"], "question": v["question"]} for k, v in CATEGORY_INFO.items()}
    snap = {"meta": meta, "regions": regions, "categories": categories, "questions": questions, "rankings": rankings, "coords": coords}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(snap, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
    print("wrote", OUT, os.path.getsize(OUT), "bytes")
    print("questions", len(questions), "rankings", {k: len(v["items"]) for k, v in rankings.items()}, "coords", len(coords),
          "exact", sum(1 for v in coords.values() if v["precision"] == "exact"),
          "hood", sum(1 for v in coords.values() if v["precision"] == "neighborhood"),
          "city", sum(1 for v in coords.values() if v["precision"] == "city"))


if __name__ == "__main__":
    main()
