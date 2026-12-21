# 코스메이트 (CourseMate)

> AI 6곳이 고른 주말 코스, 날씨와 동선까지 한 장으로.

**라이브 배포 URL**: https://coursemate.helpaboutflux.workers.dev
**저장소**: https://github.com/helpaboutflux-cpu/coursemate

GenRank.com 개발 트랙 공모전 출품작. GenRank.com API v2의 **AI 6곳 추천 순위·질문별 원문 응답**에 **Open-Meteo 실제 주말 날씨**, **OpenStreetMap 좌표**, **Haversine 최단 동선 정렬**을 결합해 “이번 주말 서울/부산/제주 어디 가지?”를 바로 하루 타임테이블·지도·길찾기·공유까지 끝내는 SSR 웹 서비스입니다.

---

## 1. 누가, 언제 쓰나

- **타깃 사용자**: 주말이나 여행 전날 밤, 특별한 계획 없이 “이번 주말 서울(또는 부산·제주·대구·인천·대전) 어디 가지?”를 고민하는 사람. 친구·연인·가족과 카톡으로 “어디 가고 뭐 먹지?”를 주고받는 사람.
- **이용 순간**: 금요일 밤 또는 토요일 아침. 검색 결과와 블로그를 10개씩 열어 보는 대신, 코스메이트 첫 화면에서 실제 데이터로 짜인 예시 코스(서울·주말 데이트)를 바로 보고 → 지역·테마만 바꿔 내 주말 코스를 확인 → 마음에 안 드는 곳은 빼고 순서를 바꾼 뒤 → 카카오맵·네이버지도로 길찾기, URL 복사·공유·내 코스 저장까지 한 번에 끝냅니다.

## 2. 핵심 기능

| 기능 | 설명 |
|---|---|
| 첫 화면 즉시 코스 | `/` 접속 즉시 실제 GenRank API 응답으로 만든 서울·주말 데이트 코스(시간표 + 지도 + 날씨 + 근거 출처)가 바로 열립니다. 빈 입력창만 있는 화면이 아닙니다. |
| 지역 × 테마 재구성 | 6개 지역(서울·부산·제주·대구·인천·대전) × 4개 테마(주말 데이트·비 오는 날 실내·혼자 걷기·가족 나들이) = 24개 SSR 코스 `/course/{region}/{theme}` |
| 데이터의 새 쓰임 | 질문별 **합의 순위**(몇 곳이 언급·1순위·평균 순위) + 전국 카테고리 순위의 **지역 반경 필터** + **실제 주말 날씨**(강수확률·최고/최저) + **실내/야외 비중** + **Haversine 최단 동선 절약 km**을 “이 데이터에서 발견한 사실”로 표시 |
| 동선 편집 | 각 장소 **위로/아래로 이동**, **코스에서 빼기**, **최단 동선으로 정렬**, **원래 순서로** — 바꿀 때마다 이동 거리·시간대·지도 폴리라인·실내 비중이 즉시 재계산됩니다. |
| 이어서 할 행동 | 장소별 **카카오맵·네이버지도·Google Maps 길찾기**, **내 코스 저장**(localStorage), **고유 코스 URL 복사**(순서 변경 시 `?order=` 포함), **공유**(Web Share API / 클립보드) |
| GenRank 연결 | 모든 카드·항목에 `https://www.genrank.com/ko-kr/q/...`, `/ko-kr/c/...`, `/ko-kr/e/...` 원문 링크. 상단·데이터 옆에 `출처: GenRank.com · 2026-52 주 · 2026-12-20 에디션` 표기 |
| SEO | `/`, `/course/{region}/{theme}`, `/c/{category}`, `/r/{region}`, `/about` 모두 Cloudflare Worker **SSR 완전 HTML**(`noindex` 없음) + 동적 `title`·`description`·`canonical`·`og:image`(Worker/Assets 가 서빙하는 1200×630 PNG OG 카드 33장 + `/og.svg` 동적 SVG) + `robots.txt` + `sitemap.xml` + JSON-LD |
| 캐시 & 주간 갱신 | 번들 `snapshot.json`(API 응답 정리) + **Cloudflare Cache API**(날씨 3h, `/runs` 주차 확인 1h, 새 주차 질문 응답 7d). `/runs?language=ko` 가 완료된 새 주차를 알리면 질문을 다시 불러와 합의 순위를 즉시 재계산해 갱신 |
| 안정성 | 429/503/네트워크 오류 시 직전 정상 응답(스냅샷)으로 폴백하고 “캐시 데이터로 표시 중” 안내. 빈 결과·날씨 실패·지도 로드 실패에도 명확한 안내 UI. `?sim=error` 로 오류 상태 UI를 재현·확인할 수 있습니다. |
| 디자인 | 따뜻한 화이트(`#FAF9F6`/`#FFFFFF`), 먹색(`#18181B`), 단색 코랄(`#E11D48`) 포인트, Pretendard, 선형 SVG 아이콘만 사용(**이모지 0건**). 보라/파랑 그라데이션, 색 띠 카드, 숫자 격자, 유리 상자 없음. 모바일 퍼스트(360~480px) → 960px 이상 좌측 타임테이블 + 우측 Leaflet 지도 2단 |

## 3. 사용한 GenRank API v2 경로

Base: `https://www.genrank.com/api/v2` · 인증: `Authorization: Bearer <GENRANK_API_KEY>` (서버 Worker에서만 사용)

| 경로 | 쓰임 |
|---|---|
| `GET /regions?language=ko` | 지역 목록·레벨, (카테고리 leaf, 지역) 측정·공개 여부 |
| `GET /categories?language=ko` | 카테고리 트리·리더·질문 수 확인 |
| `GET /runs?language=ko` | 주차별 측정 완료 상태 — 새 주 측정 완료 여부 확인(주간 갱신 트리거) |
| `GET /categories/{key}/questions?language=ko&region_id=...` | 지역·카테고리별 질문 슬러그와 publish gate 확인 |
| `GET /questions/{slug}/results?language=ko` | 질문별 **AI 6곳 원문 응답·언급 엔티티·인용 출처·4주 셀** (지역 질문은 `region_id` 또는 지역 슬러그) |
| `GET /categories/{key}/rankings?language=ko&limit=100&offset=...` | 관광 명소·박물관/문화 명소·국립공원·해변·카페·식당·스터디카페·캠핑장 전국 순위 |

### 실제로 쓴 질문·카테고리 (2026-52 주 · 2026-12-20 에디션, 방법론 v7.2)

- **지역 질문(28개)**: 부산·제주·대구·인천·대전의 `카페/맛집/스터디카페/캠핑장 추천해 줘` + 서울 4개 구(마포·종로·성동·용산)의 `카페/맛집 추천해 줘`
- **전국 질문(5개)**: `국내 관광 명소 추천해 줘` · `데이트하기 좋은 명소 추천해 줘` · `비 오는 날 가기 좋은 실내 명소 추천해 줘` · `가족이 가기 좋은 명소는?` · `요즘 가볼 만한 미술관 추천해 줘`
- **카테고리 순위(8개)**: `places-travel-attractions`(667위까지) · `places-cultural`(300위까지) · `places-travel-parks` · `places-travel-beaches` · `places-cafes` · `places-dining` · `places-study-cafes` · `places-campsites`
- **AI 6곳 패널**: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing

### 데이터를 “새롭게 쓰는” 방법

1. **합의 순위**: 6개 모델 응답에서 엔티티별 `언급 모델 수`, `1순위 모델 수`, `평균 순위`를 모아 점수화합니다. 각 장소 카드에 `AI 6곳 중 N곳 언급 · M곳 1순위`와 **모델별 1순위 표**를 함께 보여 줍니다.
2. **지역 반경 필터**: 전국 카테고리 순위 엔티티를 OpenStreetMap 좌표로 지오코딩한 뒤 지역 중심 반경(서울 30km·부산 45km·제주 65km·대구 40km·인천 40km·대전 32km)과 행정구역으로 걸러 그 지역 후보로 씁니다.
3. **날씨 맞춤**: Open-Meteo(무료)에서 이번 주말 토·일 예보를 가져와 강수확률·기온·날씨 코드를 표시하고, 비 오는 날 테마는 **실내 후보만**으로 코스를 짭니다. 다른 테마는 실내/야외 비중을 날씨와 함께 보여 줍니다.
4. **Haversine 최단 동선**: 역할(오전 명소→점심→카페→전시/실내/야외→저녁)마다 후보 3곳을 놓고, 의미 있는 시간 제약을 지키는 모든 순열을 계산해 최단 경로를 고릅니다. GenRank 추천 순서와 비교해 **몇 km·몇 분을 절약했는지** 표시합니다.
5. **좌표**: Nominatim(OSM) 지오코딩 결과를 빌드 시 캐시해 번들에 넣습니다. OSM에 없는 작은 가게는 AI 응답 본문에서 동네(예: 광안리, 성수, 연남)를 추출해 동네 중심 좌표 + 결정적 지터를 쓰고, 좌표 정밀도를 화면에 `OSM 정확 좌표 / OSM 동네 기준 / 시 중심 기준`으로 명시합니다.

## 4. 로컬 실행

### 요구 사항
- Node.js 20+, npm
- Python 3.10+ (스냅샷·OG 카드 재생성 시에만)

```bash
git clone https://github.com/helpaboutflux-cpu/coursemate.git
cd coursemate
npm install

# 로컬 개발: .dev.vars.example 를 .dev.vars 로 복사하고 본인의 GenRank API 키를 넣습니다.
cp .dev.vars.example .dev.vars   # GENRANK_API_KEY=... (커밋 금지, .gitignore 포함)
npm run dev                      # wrangler dev → http://localhost:8787

# 배포: Cloudflare API 토큰 환경변수 + 시크릿 주입
export CLOUDFLARE_API_TOKEN=...
npx wrangler secret put GENRANK_API_KEY   # 키 값을 붙여넣기 (저장소·로그에 남기지 않음)
npm run deploy
```

로컬에 키가 없어도 `src/snapshot.json` 번들 데이터로 모든 화면이 렌더링됩니다(날씨는 Open-Meteo로 실시간).

### 스냅샷·OG 카드 재생성 (선택)
```bash
# GenRank API v2 응답을 .cache/raw 에 저장 → geocode → snapshot.json → OG PNG
python3 scripts/probe.py regions=/regions?language=ko categories=/categories?language=ko runs=/runs?language=ko
python3 scripts/geocode2.py tokens && python3 scripts/geocode2.py entities 100
python3 scripts/build_snapshot.py
python3 scripts/make_og.py
```

## 5. 프로젝트 구조

```
src/
  worker.js            Cloudflare Worker 라우터 (SSR + SEO + API + 캐시)
  snapshot.json        GenRank API v2 응답 정리본 (33 질문, 8 순위표, 좌표 462개)
  lib/config.js        지역·테마·카테고리 메타데이터
  lib/course.js        합의 순위·지역 필터·조합 탐색·Haversine 최단 동선·인사이트
  lib/geo.js           Haversine, 순열 최단 경로, 이동 시간 추정
  lib/weather.js       Open-Meteo 주말 예보 + Cache API(3h)
  lib/genrank.js       GenRank API v2 호출·요약·주간 갱신·Cache API
  lib/render.js        SSR HTML 템플릿 (홈·코스·카테고리·지역·소개·404·sitemap·robots·OG)
  lib/icons.js         선형 SVG 아이콘 세트 (이모지 없음)
public/
  styles.css           에디토리얼 클린 톤 + 모바일 퍼스트 + 데스크톱 2단
  app.js               Leaflet 지도, 순서 변경/빼기 재계산, 저장·복사·공유
  vendor/leaflet/      Leaflet 1.9.4 (자체 호스팅)
  vendor/fonts/        Pretendard Variable woff2 (자체 호스팅)
  og/                  1200×630 PNG OG 카드 33장
  favicon.svg
scripts/               probe.py, geocode2.py, build_snapshot.py, make_og.py, geocode_extras.py
wrangler.toml          Worker + Static Assets 설정
```

## 6. 캐시·주차 갱신·한도 설계

- GenRank API 키 한도는 분당 10회·하루 100회·월 1,000회입니다. 그래서 **런타임에 매 요청 API를 부르지 않습니다.**
- 33개 질문 응답과 8개 카테고리 순위를 `src/snapshot.json`으로 정리해 번들하고(출력 1.5MB, gzip 약 450KB), 요청 시에는 이 스냅샷으로 즉시 SSR합니다.
- **Cache API** 키:
  - `weather/v2/{region}/{KST date}` — TTL 3시간
  - `runs/ko/v1` — `/runs?language=ko` 최신 완료 주차, TTL 1시간
  - `q/ko/{slug}/v2` — 새 주차 질문 응답 요약, TTL 7일
  - `ranking/ko/{key}/v1` — 새 주차 카테고리 순위, TTL 7일
- **새 주차 갱신**: 페이지 요청 시 `/runs` 캐시가 스냅샷 주차보다 새 완료 주차를 보고하면, 그 코스에 필요한 질문(최대 8~13개)을 다시 불러와 `consensus`를 재계산, 결과를 캐시에 저장하고 새 주차 메타(`week_label`, `edition_label`)로 렌더링합니다. 실패한 질문이 있으면 직전 주차 값을 유지하며 화면에 안내합니다.
- **오류 폴백**: GenRank API가 429/503/네트워크 오류면 스냅샷 데이터를 쓰고 “캐시 데이터로 표시 중” 배너를 띄웁니다. `?sim=error` 로 이 상태를 언제든 확인할 수 있습니다.

## 7. 디자인 원칙 (감점 요소 회피)

- 따뜻한 화이트 `#FAF9F6` / `#FFFFFF`, 먹색 본문 `#18181B`, 단색 코랄 `#E11D48`(과한 그라데이션·보라/파랑 없음)
- Pretendard Variable 자체 호스팅, 선형 SVG 아이콘만 사용 — HTML/CSS/JS 전체에 **이모지 0건**
- 색 띠를 두른 카드, 비슷한 숫자 상자 격자, 빛나는 유리 상자 없이 **타임라인·구분선·여백** 중심의 매거진 레이아웃
- 빈 검색창 대신 첫 화면에 실제 데이터 예시 코스 + 지도 + 날씨 + 출처를 바로 표시
- 모바일 360px에서 가로 스크롤·겹침·잘림 없음, 터치 영역 40px 이상, 960px 이상에서 좌측 타임테이블 + 우측 sticky 지도

## 8. 검증 (Playwright E2E — 60/60 통과)

`scripts/e2e.py` 로 라이브 URL을 모바일(390×844)과 데스크톱(1280×800)에서 검증했습니다. 결과: **60/60 PASS**, 콘솔 에러 0건, 페이지 에러 0건, 360·390·1280 가로 오버플로 0건.

`downloads/coursemate-preview/` 스크린샷:
- `01-home-mobile.png` — 홈 첫 화면 (390×844, 예시 코스·날씨·지도 즉시 표시)
- `01b-home-mobile-full.png` — 홈 전체 페이지 (모바일)
- `02-course-detail-mobile.png` — 코스 타임라인 편집 화면 (390×844)
- `02b-course-timeline-mobile.png` — 타임라인 중간 구간 (모바일)
- `03-desktop-map.png` — 데스크톱 좌측 타임테이블 + 우측 지도 2단 (1280×800)
- `03b-desktop-timeline.png` — 데스크톱 타임라인 스크롤
- `04-desktop-home.png` — 데스크톱 홈
- `05-error-fallback.png` — 429/503 오류 시 “캐시 데이터로 표시 중” 폴백 UI
- `06-desktop-category.png` — 카테고리 순위 페이지 `/c/places-cafes`
- `e2e-results.json` — 60개 검증 항목 결과

검증 항목:
- SSR: 홈 72,698자 / 코스 73,000~78,000자 / 카테고리 38,264자 / 지역 19,066자 완전 HTML, `noindex` 없음, `title`·`description`·`canonical`·동적 `og:image`(PNG)·JSON-LD, `/robots.txt`, `/sitemap.xml` 40개 URL
- 기능: 지역 칩(부산) 전환 → `/course/busan/date`, 테마 칩(비 오는 날 실내) 전환 → 5곳 모두 실내, 아래로 이동 시 순서 스왑, 3번째 장소 빼기(5→4곳) 후 이동 거리 10.3→5.6km 재계산, 최단 정렬·원래 순서 복원, localStorage 저장·새로고침 유지·빼기, 클립보드 URL 복사(`?order=` 포함), Web Share 폴백, `?order=1-0-2-4-3` 적용
- 오류 UI: `/course/seoul/date?sim=error` 에서 429/503 폴백 배너 표시
- 레이아웃: 데스크톱에서 좌측 타임테이블(right 750px) + 우측 지도(aside 400px), Leaflet 마커 5개, OSM 타일 요청 확인, 360/390/1280 오버플로 0

## 9. 출처와 한계

- **출처**: [GenRank.com](https://www.genrank.com/ko-kr) · 2026-52 주 · 2026-12-20 에디션 · 방법론 v7.2. GenRank.com 순위는 주간 측정 시점의 AI 응답 집계이며 실제 방문 후기가 아닙니다.
- 날씨: [Open-Meteo](https://open-meteo.com/) (무료, API 키 없음)
- 좌표·지도 타일: © OpenStreetMap contributors, Nominatim. 거리는 직선거리(Haversine)에 도로 굴곡 계수 1.28을 곱한 추정치입니다.
- 영업시간·휴무·입장료는 방문 전에 확인해야 합니다. 작은 가게는 OSM에 좌표가 없어 동네·시 중심 기준으로 표시됩니다.
