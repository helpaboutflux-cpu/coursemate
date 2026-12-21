#!/usr/bin/env python3
"""Generate 1200x630 PNG OG cards for home / courses / categories."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = json.load(open(os.path.join(ROOT, "src", "snapshot.json")))
OUT = os.path.join(ROOT, "public", "og")
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
BG = (250, 249, 246)
INK = (24, 24, 27)
SOFT = (63, 63, 70)
MUTED = (113, 113, 122)
CORAL = (225, 29, 72)
LINE = (231, 229, 228)

THEMES = {
    "date": ("주말 데이트", "산책 명소 → 점심 → 카페 → 전시 → 저녁, 둘이 걷기 좋은 간격으로"),
    "rain": ("비 오는 날 실내", "박물관·미술관·카페·스터디카페까지, 비를 피하는 곳만 모은 코스"),
    "alone": ("혼자 걷기", "산책길 → 카페 → 혼밥 → 조용히 머물 곳 → 저녁, 혼자여도 어색하지 않게"),
    "family": ("가족 나들이", "가족 명소 → 점심 → 카페 → 야외 나들이 → 저녁, 아이와 부모님이 함께"),
}
REGION_NAMES = {"seoul": "서울", "busan": "부산", "jeju": "제주", "daegu": "대구", "incheon": "인천", "daejeon": "대전", "gangneung": "강릉", "gyeongju": "경주", "jeonju": "전주", "yeosu": "여수", "suwon": "수원"}


def font(size):
    return ImageFont.truetype(FONT, size)


def wrap(draw, text, fnt, max_w):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur); cur = ""; continue
        if draw.textlength(cur + ch, font=fnt) > max_w and cur:
            # prefer space break
            if " " in cur and ch != " ":
                idx = cur.rfind(" ")
                lines.append(cur[:idx]); cur = cur[idx + 1:] + ch
            else:
                lines.append(cur); cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines


def card(path, kicker, title, sub, chip=None):
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 1200, 14], fill=CORAL)
    # faint editorial frame line
    d.line([(72, 560), (1128, 560)], fill=LINE, width=2)
    d.text((72, 54), kicker, font=font(28), fill=CORAL)
    # title (max 2-3 lines)
    f_title = font(78 if len(title) <= 20 else 64)
    lines = wrap(d, title, f_title, 1040)
    y = 118
    for ln in lines[:3]:
        d.text((72, y), ln, font=f_title, fill=INK, stroke_width=1, stroke_fill=INK)
        y += int(f_title.size * 1.22)
    # subtitle
    f_sub = font(32)
    sub_lines = wrap(d, sub, f_sub, 1000)
    y += 10
    for ln in sub_lines[:3]:
        d.text((72, y), ln, font=f_sub, fill=SOFT)
        y += 46
    if chip:
        f_chip = font(26)
        w = int(d.textlength(chip, font=f_chip)) + 36
        d.rounded_rectangle([72, 486, 72 + w, 534], radius=24, fill=(255, 241, 242))
        d.text((90, 496), chip, font=f_chip, fill=(190, 18, 60))
    # route glyph
    d.ellipse([832, 462, 858, 488], fill=INK)
    d.ellipse([1014, 462, 1040, 488], fill=INK)
    d.line([(858, 472), (900, 468), (940, 486), (980, 474), (1014, 476)], fill=CORAL, width=7, joint="curve")
    d.text((1128, 582), "코스메이트 · CourseMate", font=font(26), fill=INK, anchor="ra")
    d.text((72, 582), "GenRank.com · Open-Meteo · OpenStreetMap", font=font(22), fill=MUTED)
    img.save(path, "PNG", optimize=True)


def main():
    meta = SNAP["meta"]
    kicker_home = f"GenRank.com · {meta['week_label']} · {meta['week_start']} 에디션"
    card(os.path.join(OUT, "home.png"), kicker_home, "AI 6곳이 고른 주말 코스,\n동네·조건대로 다시 짜는 자유 코스.",
         "서울·부산·제주·대구·인천·대전·강릉·경주·전주·여수·수원, 동네·조건대로 다시 짜는 자유 코스",
         "출처: GenRank.com")
    for slug, name in REGION_NAMES.items():
        for t, (tname, tdesc) in THEMES.items():
            card(os.path.join(OUT, f"{slug}-{t}.png"), kicker_home, f"{name} {tname} 코스", tdesc, "AI 6곳 추천 × 주말 날씨 × 최단 동선")
    for key, cat in SNAP["categories"].items():
        items = SNAP["rankings"][key]["items"][:3]
        top = " · ".join(it["name"] for it in items)
        card(os.path.join(OUT, f"c-{key}.png"), kicker_home, f"{cat['name']} AI 추천 순위", f"1위 {top}", "GenRank.com 카테고리 순위")
    print("generated", len(os.listdir(OUT)), "PNG cards in", OUT)


if __name__ == "__main__":
    main()
