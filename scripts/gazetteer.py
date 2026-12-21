#!/usr/bin/env python3
"""Neighborhood gazetteer + hint extraction for Korean place names.

Tokens are matched in the AI response text around an entity mention to guess the
neighborhood, used for (1) sharper Nominatim queries and (2) neighborhood-level
fallback coordinates when OSM has no record of a small shop.
"""
import json, os, re

# token -> Nominatim query suffix
GAZ = {
    "seoul": ["연남", "망원", "합정", "공덕", "상수", "홍대", "서교", "마포", "성수", "서울숲", "왕십리", "익선", "인사동", "종로", "광화문", "삼청", "북촌", "서촌", "용산", "한남", "이태원", "경리단", "남영", "효창", "청파", "후암", "삼각지", "신용산", "강남", "서초", "송파", "잠실", "영등포", "여의도", "선유도", "문래", "당산", "신사", "압구정", "청담"],
    "busan": ["광안리", "해운대", "미포", "기장", "송정", "전포", "서면", "부전", "영도", "민락", "수영", "사상", "동래", "남포", "자갈치", "태종대", "감천", "온천장", "부산역", "초량", "대연", "망미", "화명", "삼락", "대저", "광복", "구서", "장전", "연산", "재송", "센텀", "청사포"],
    "jeju": ["제주시", "신제주", "연동", "노형", "애월", "협재", "한림", "함덕", "김녕", "성산", "서귀포", "중문", "표선", "구좌", "조천", "외도", "삼화", "아라", "이도", "용담", "탑동", "사라봉", "화순", "안덕", "대정", "월정", "세화", "하도", "우도", "교래", "봉개"],
    "daegu": ["동성로", "중앙로", "범어", "수성", "달서", "상인", "칠성", "동인", "남산", "들안길", "죽전", "두류", "반월달", "반월당", "교동", "산격", "경대", "계명", "화원", "금호강", "다사", "이곡", "월성", "만촌", "시지"],
    "incheon": ["송도", "신포", "개항로", "부평", "청라", "논현", "강화", "을왕리", "아메리칸타운", "차이나타운", "월미도", "영종도", "운서", "계산", "구월", "만수", "간석", "삼산", "작전", "연수", "동춘", "원인재", "소래"],
    "daejeon": ["둔산", "탄방", "소제동", "은행동", "으능정이", "유성", "봉명", "송촌", "성북동", "대청호", "중앙로", "대흥", "선화", "용문", "태평", "오정", "관저", "도안", "월평", "갈마", "유성온천", "구암", "신탄진", "판암"],
}

# query suffix used for Nominatim lookup of neighborhood tokens
GAZ_QUERY = {
    "seoul": "서울", "busan": "부산", "jeju": "제주", "daegu": "대구", "incheon": "인천", "daejeon": "대전",
}


def name_tokens(name):
    """Core name fragments to look for in response text."""
    n = re.sub(r"\s*\([^)]*\)\s*", " ", name).strip()
    parts = [p for p in re.split(r"\s+", n) if len(p) >= 1]
    out = {n.replace(" ", "")}
    if parts:
        out.add(parts[0])
        if len(parts) > 1:
            out.add(" ".join(parts[:2]))
            out.add(parts[0][:3])
    return [t for t in out if len(t) >= 2]


def extract_hints(consensus_item, responses, region):
    """Scan response texts around mentions of the entity for gazetteer tokens."""
    if not region or region not in GAZ:
        return {}
    tokens = GAZ[region]
    frags = name_tokens(consensus_item["name"])
    counts = {}
    for r in responses:
        text = r.get("response_text") or ""
        if not text:
            continue
        pos = -1
        for f in frags:
            p = text.find(f)
            if p >= 0 and (pos < 0 or p < pos):
                pos = p
        if pos < 0:
            # maybe entity mentioned later in the entity list only
            continue
        window = text[max(0, pos - 70): pos + 110]
        for t in tokens:
            if t in window:
                counts[t] = counts.get(t, 0) + 1
    # also tokens embedded in the entity name itself (e.g. "모모스커피 영도")
    for t in tokens:
        if t in consensus_item["name"]:
            counts[t] = counts.get(t, 0) + 2
    return counts
