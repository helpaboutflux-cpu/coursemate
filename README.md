# 코스메이트 (CourseMate)

> AI 6곳이 고른 주말 코스, 동네·조건대로 다시 짜는 자유 코스 빌더.

**라이브 배포 URL**: https://coursemate.helpaboutflux.workers.dev
**저장소**: https://github.com/helpaboutflux-cpu/coursemate

GenRank.com 개발 트랙 공모전 출품작. GenRank.com API v2의 **AI 6곳 추천 순위·질문별 원문 응답**에 **Open-Meteo 실제 주말 날씨**, **OpenStreetMap 좌표**, **Haversine 최단 동선**을 묶고, **출발 동네·반경 / 일정 길이 / 조건 토글 / 꼭 갈 곳 고정 / 장소 개별 교체 / URL 공유**까지 AI 호출 없이 규칙 기반으로 조합하는 SSR 웹 서비스입니다.

2차 고도화에서 **고정 24개 코스(6개 도시 × 4테마)**에서 **11개 도시 × 4테마 × 자유 조건 조합**으로 넓혔습니다.

---

## 1. 누가, 언제 쓰나

- **타깃 사용자**: 주말이나 여행 전날 밤, 특별한 계획 없이 “이번 주말 어디 가지?”를 고민하는 사람. “성수 근처에서 반나절 데이트”, “강릉 가는데 비 오면 실내만”처럼 **동네와 조건이 정해진** 순간에 여는 서비스입니다.
- **이용 순간**: 코스메이트 첫 화면에서 실제 데이터로 짠 예시 코스를 바로 보고 → 출발 동네(서울이면 홍대·연남, 성수·건대, 종로·북촌, 용산·이태원, 강남·가로수길, 잠실·송파)와 반경(2km·4km·지역 전체)을 고르고 → 일정 길이(가벼운 산책 2곳 / 반나절 3곳 / 종일 5곳)와 조건(실내만 / 걷기 최소 / 카페 2곳 이상)을 더하고 → 마음에 안 드는 장소만 **다른 곳으로 바꾸기**로 갈아끼우고 → 꼭 갈 곳은 핀으로 고정 → 거리·시간·지도·동선 요약이 즉시 다시 계산되고 → URL 복사·공유·내 코스 저장·길찾기까지 한 번에 끝냅니다.

## 2. 핵심 기능 (2차)

| 기능 | 설명 |
|---|---|
| 전국 11개 도시 | 서울·부산·제주·대구·인천·대전 + **강릉·경주·전주·여수·수원**. 11개 도시 × 4개 테마 = 44개 기본 SSR 코스 `/course/{region}/{theme}` |
| 자유 조건 빌더 | **출발 동네**(지역별 데이터 군집에서 나온 거점 칩 26개 + 동네 검색 필터), **반경**(거점 기준 2km·4km·지역 전체), **일정 길이**(2곳·3곳·5곳), **조건 토글**(실내만 / 걷기 최소 / 카페 2곳 이상) |
| 꼭 갈 곳 고정(핀) | 장소 카드의 핀 버튼으로 1곳을 고정. 다른 조건(동네·반경·길이·토글)으로 다시 짜도 핀한 장소는 역할을 맞춰 꼭 포함합니다. |
| 장소 개별 교체 | 타임라인 카드의 **[다른 곳으로 바꾸기]** → 현재 지역·반경·조건에 맞는 GenRank 상위 후보 5곳(거리·반경 안/밖·근거 배지)을 인라인으로 보여 주고, 고르는 즉시 교체 + 이동 거리·소요 시간·지도 마커·폴리라인·동선 요약 재계산 |
| 동선 편집 | 위로/아래로 이동, 빼기, **최단 동선으로 정렬**(Haversine), 원래 순서로, 모든 변경 즉시 재계산 |
| 고유 URL 공유 | 조건과 편집 상태가 주소에 그대로 담겨 새로고침·URL 복사·공유 시 복원: `area`, `radius`, `count`, `indoor`, `walk`, `cafe`, `pick`, `order`(`<shortId>_<roleCode>` 토큰을 `-`로 연결). 1차의 `?order=1-0-2-4-3`도 호환 |
| 데이터의 새 쓰임 | 질문별 합의 순위(언급·1순위·평균 순위) + 전국 카테고리 순위의 지역 반경·행정구역 필터 + 실제 주말 날씨 + 실내/야외 비중 + Haversine 최단 동선 절약 km + 출발 동네 반경 안/밖 요약을 “이 데이터에서 발견한 사실”로 표시 |
| GenRank 연결 | 모든 카드·항목에 `https://www.genrank.com/ko-kr/q/...`, `/ko-kr/c/...`, `/ko-kr/e/...` 원문 링크. 상단·데이터 옆에 `출처: GenRank.com · 2026-52 주 · 2026-12-20 에디션` 표기 |
| SEO | `/`, `/course/{region}/{theme}`, `/c/{category}`, `/r/{region}`, `/about` 모두 Cloudflare Worker **SSR 완전 HTML**(`noindex` 없음) + 동적 `title`·`description`·`canonical`·`og:image`(1200×630 PNG OG 카드 53장 + `/og.svg`) + `robots.txt` + `sitemap.xml`(65 URL) + JSON-LD |
| 안정성 | 429/503/네트워크 오류 시 직전 정상 응답(스냅샷)으로 폴백하고 “캐시 데이터로 표시 중” 안내. `?sim=error`로 오류 상태 UI 재현. 반경·조건·핀을 만족하는 후보가 부족하면 규칙적으로 단계 완화하고 그 이유를 화면에 표시 |
| 디자인 | 따뜻한 화이트(`#FAF9F6`/`#FFFFFF`), 먹색(`#18181B`), 단색 코랄(`#E11D48`), Pretendard, 선형 SVG 아이콘만 사용(**이모지 0건**). 모바일 퍼스트 → 960px 이상 좌측 타임라인 + 우측 지도 2단 |

### 자유 조건이 동작하는 방식 (모두 결정론적 규칙 · AI 호출 없음)

1. **동네/반경**: 거점 중심에서 2km·4km 안의 후보를 먼저 씁니다. `city`(시 중심 지터) 좌표는 반경 계산에서 제외합니다. 그 역할의 반경 안 후보가 없으면 가까운 순으로 채우고 “반경 밖 N곳”을 표시합니다. 그래도 구성이 안 되면 지역 전체로 넓히고 안내 배너를 띄웁니다.
2. **일정 길이**: 테마별 역할 5개 중 2·3·5곳 계획을 씁니다. 각 역할의 허용 시간대(예: 점심·카페는 첫 자리 불가, 저녁은 마지막)를 지키는 모든 순열 중 Haversine 최단 동선을 고릅니다.
3. **조건 토글**
   - `indoor=1`: 모든 역할을 `실내` 후보로 필터(부족하면 야외를 섞고 안내).
   - `walk=1`: 1.6km 넘는 구간에 가중 벌점을 주어 도보 반경 위주로 고릅니다.
   - `cafe=2`: 마지막 비식사 역할을 두 번째 `카페` 역할로 바꿔 카페 2곳 이상을 보장합니다.
4. **핀(`pick`)**: 고정한 장소를 현재 역할 구성에 맞는 슬롯에 고정합니다. 그 역할이 없는 조건이면 장소 성격에 맞는 역할 하나를 교체해 포함하고, 실내·반경 조건과 어긋나면 예외 포함과 이유를 표시합니다.
5. **장소 교체**: 후보 목록은 현재 반경·조건에 맞는 주 풀 후보를 앞세우고, 부족하면 같은 조건의 지역 전체 후보로 5개를 채웁니다. 교체 후에는 클라이언트에서 즉시 거리·레그·지도·요약을 다시 계산하고 `order` 토큰을 갱신합니다.
6. **유적 도시(경주)**: GenRank에 경주 지역 음식·카페 질문이 없어 관광·문화 명소 순위와 전국 질문만으로 **명소 중심 역할**(유적 명소·문화 명소·가족 명소)을 씁니다.

## 3. 사용한 GenRank API v2 경로

Base: `https://www.genrank.com/api/v2` · 인증: `Authorization: Bearer <GENRANK_API_KEY>` (서버 Worker에서만 사용)

| 경로 | 쓰임 |
|---|---|
| `GET /regions?language=ko` | 지역 목록·측정 카테고리 확인 — 신규 도시(강릉·전주·여수·수원)와 서울/부산/인천/대구/대전 구 단위 동네 질문 발굴 |
| `GET /categories?language=ko` | 카테고리 트리·리더·질문 수 확인 |
| `GET /runs?language=ko` | 주차별 측정 완료 상태 — 새 주 측정 완료 여부 확인(주간 갱신 트리거) |
| `GET /categories/{key}/questions?language=ko` | 지역·카테고리별 질문 슬러그와 공개 게이트 확인 |
| `GET /questions/{slug}/results?language=ko` | 질문별 **AI 6곳 원문 응답·언급 엔티티·인용 출처·4주 셀** (도시·동네 질문 포함) |
| `GET /categories/{key}/rankings?language=ko&limit=100&offset=...` | 관광 명소·박물관/문화 명소·국립공원·해변·카페·식당·스터디카페·캠핑장 전국 순위 |

### 스냅샷에 담긴 데이터 (2026-52 주 · 2026-12-20 에디션, 방법론 v7.2)

- **질문 85개**
  - 기존 6개 도시 지역 질문 28개(부산·제주·대구·인천·대전의 카페/맛집/스터디카페/캠핑장, 서울 4개 구 카페/맛집) + 전국 질문 5개
  - **신규 도시 질문 16개**: 강릉·전주·여수·수원의 카페/맛집/스터디카페/캠핑장
  - **동네(구) 질문 36개**: 서울 강남·서초·송파·광진(건대)·영등포·종로·성동·용산, 부산 해운대·부산진(서면), 인천 연수(송도)·부평, 대구 수성, 대전 서구(둔산)의 카페/맛집/스터디카페(+송도·수성 캠핑)
- **카테고리 순위 8개**: `places-travel-attractions`(667위까지) · `places-cultural`(300위까지) · `places-travel-parks` · `places-travel-beaches` · `places-cafes` · `places-dining` · `places-study-cafes` · `places-campsites`
- **좌표 1,098곳** (OSM 정확 206 · 동네 기준 669 · 시 중심 223): Nominatim 지오코딩 + 응답 본문의 동네 언급(가제티어) 기반 동네 좌표(결정적 지터)
- **AI 6곳 패널**: Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing

### 데이터를 “새롭게 쓰는” 방법

1. **합의 순위**: 6개 모델 응답에서 엔티티별 `언급 모델 수`, `1순위 모델 수`, `평균 순위`를 모아 점수화합니다. 각 장소 카드에 `AI 6곳 중 N곳 언급 · M곳 1순위`와 **모델별 1순위 표**를 함께 보여 줍니다.
2. **지역·행정구역 필터**: 전국 카테고리 순위 엔티티를 지오코딩한 뒤 도시 중심 반경(서울 30km·부산 45km·제주 65km·대구 45km·인천 50km·대전 32km·강릉 42km·경주 38km·전주 32km·여수 45km·수원 28km)과 행정구역(예: 강릉시·수원시)으로 걸러 그 도시 후보로 씁니다.
3. **동네 거점**: 데이터가 모여 있는 좌표 군집을 거점으로 정의했습니다(서울 6, 부산 3, 인천 3, 대구 2, 대전 2, 제주 2, 강릉 2, 전주 2, 수원 2, 경주 1, 여수 1 = 26개).
4. **날씨 맞춤**: Open-Meteo(무료)에서 이번 주말 토·일 예보를 가져와 강수확률·기온·날씨 코드를 표시하고, 비 오는 날 테마는 **실내 후보만**으로 짭니다. 다른 테마는 실내/야외 비중을 날씨와 함께 보여 줍니다.
5. **Haversine 최단 동선**: 역할마다 후보를 놓고, 시간 제약을 지키는 모든 순열을 계산해 최단 경로를 고릅니다. GenRank 추천 순서와 비교해 **몇 km·몇 분을 절약했는지** 표시합니다.
6. **좌표**: Nominatim(OSM) 결과를 빌드 시 캐시해 번들에 넣습니다. OSM에 없는 작은 가게는 AI 응답 본문에서 동네(예: 성수, 안목, 한옥마을)를 추출해 동네 중심 좌표 + 결정적 지터를 쓰고, 정밀도를 화면에 `OSM 정확 좌표 / OSM 동네 기준 / 시 중심 기준`으로 명시합니다.

## 4. 로컬 실행

### 요구 사항
- Node.js 20+, npm (개발 환경에 따라 PATH에 node가 없으면 node가 설치된 경로를 PATH에 추가)
- Python 3.10+ (스냅샷·OG 카드 재생성, E2E 시에만)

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
# 1) 1차: GenRank API v2 응답을 .cache/raw 에 저장 → geocode → snapshot.json → OG PNG
python3 scripts/probe.py regions=/regions?language=ko categories=/categories?language=ko runs=/runs?language=ko
python3 scripts/geocode2.py tokens && python3 scripts/geocode2.py entities 100
# 2) 2차: 신규 도시·동네 질문 51개 추가 수집 → 지오코딩 보강 → 스냅샷·OG 재빌드
python3 scripts/fetch_extra.py        # .cache/raw/res2_*.json (키는 환경변수 GENRANK_API_KEY)
python3 scripts/geocode3.py 250       # .cache/geocode_extra.json + geocode_tokens.json (여러 번 나눠 실행)
python3 scripts/build_snapshot.py
python3 scripts/make_og.py
```

## 5. 프로젝트 구조

```
src/
  worker.js            Cloudflare Worker 라우터 (SSR + SEO + API + 캐시)
  snapshot.json        GenRank API v2 응답 정리본 (질문 85, 순위표 8, 좌표 1,098)
  lib/config.js        지역·동네 거점·테마·일정 길이·카테고리·역할 코드 설정
  lib/course.js        합의 순위·지역/동네 반경·조건 빌더·Haversine 최단 동선·핀·교체 후보·URL 옵션 파싱·인사이트
  lib/geo.js           Haversine, 순열 최단 경로, 이동 시간 추정
  lib/weather.js       Open-Meteo 주말 예보 + Cache API(3h)
  lib/genrank.js       GenRank API v2 호출·요약·주간 갱신·Cache API
  lib/render.js        SSR HTML 템플릿 (홈·코스·빌더·카테고리·지역·소개·404·sitemap·robots·OG)
  lib/icons.js         선형 SVG 아이콘 세트 (이모지 없음)
public/
  styles.css           에디토리얼 클린 톤 + 자유 조건 빌더/교체 패널 + 모바일 퍼스트 + 데스크톱 2단
  app.js               Leaflet 지도(거점 반경 원 포함), 동네 검색, 장소 교체, 핀, 순서/빼기/정렬, URL 동기화, 저장·복사·공유
  vendor/leaflet/      Leaflet 1.9.4 (자체 호스팅)
  vendor/fonts/        Pretendard Variable woff2 (자체 호스팅)
  og/                  1200×630 PNG OG 카드 53장 (홈 1 + 코스 44 + 카테고리 8)
  favicon.svg
scripts/               probe.py, geocode2.py, geocode_extras.py, fetch_extra.py, geocode3.py, build_snapshot.py, make_og.py, e2e.py
wrangler.toml          Worker + Static Assets 설정
```

## 6. 캐시·주차 갱신·한도 설계

- GenRank API 키 한도(분당 30회, 기간 쿼터) 때문에 **런타임에 매 요청 API를 부르지 않습니다.** 질문 85개 응답과 8개 카테고리 순위를 `src/snapshot.json`으로 정리해 번들하고(약 3.5MB, gzip 약 870KB), 요청 시에는 이 스냅샷으로 즉시 SSR합니다.
- **Cache API** 키:
  - `weather/v2/{region}/{KST date}` — TTL 3시간
  - `runs/ko/v1` — `/runs?language=ko` 최신 완료 주차, TTL 1시간
  - `q/ko/{slug}/v2` — 새 주차 질문 응답 요약, TTL 7일
  - `ranking/ko/{key}/v1` — 새 주차 카테고리 순위, TTL 7일
- **새 주차 갱신**: 페이지 요청 시 `/runs` 캐시가 스냅샷 주차보다 새 완료 주차를 보고하면, 그 지역 질문(동네 질문 포함)을 다시 불러와 `consensus`를 재계산, 결과를 캐시에 저장하고 새 주차 메타로 렌더링합니다. 실패한 질문이 있으면 직전 주차 값을 유지하며 화면에 안내합니다.
- **오류 폴백**: GenRank API가 429/503/네트워크 오류면 스냅샷 데이터를 쓰고 “캐시 데이터로 표시 중” 배너를 띄웁니다. `?sim=error`로 이 상태를 언제든 확인할 수 있습니다.
- **조건 변경 비용**: 동네·반경·길이·토글 변경은 같은 스냅샷으로 서버가 즉시 다시 조합(SSR, 수십 ms)하고, 교체·순서·빼기·핀은 브라우저에서 즉시 계산합니다.

## 7. 디자인 원칙 (감점 요소 회피)

- 따뜻한 화이트 `#FAF9F6` / `#FFFFFF`, 먹색 본문 `#18181B`, 단색 코랄 `#E11D48`(그라데이션·보라/파랑 없음)
- Pretendard Variable 자체 호스팅, 선형 SVG 아이콘만 사용 — HTML/CSS/JS 전체에 **이모지 0건**
- 색 띠를 두른 카드, 비슷한 숫자 상자 격자, 빛나는 유리 상자 없이 **타임라인·구분선·여백** 중심의 매거진 레이아웃
- 빈 검색창 대신 첫 화면에 실제 데이터 예시 코스 + 자유 조건 빌더 + 지도 + 날씨 + 출처를 바로 표시
- 모바일 360px에서 가로 스크롤·겹침·잘림 없음, 터치 영역 38~40px 이상, 960px 이상에서 좌측 타임테이블 + 우측 sticky 지도

## 8. 검증 (Playwright E2E — 123/123 통과)

`scripts/e2e.py`로 라이브 URL을 모바일(390×844, 360×780)과 데스크톱(1280×800)에서 검증했습니다. 결과: **123/123 PASS**, 콘솔 에러 0건, 페이지 에러 0건, 360·390·1280 가로 오버플로 0건.

`downloads/coursemate-preview/` 스크린샷:
- `01-home-mobile.png` / `01b-home-mobile-full.png` — 홈 첫 화면·전체 (모바일)
- `02-course-detail-mobile.png` / `02b-course-timeline-mobile.png` — 동네 반경 코스 타임라인 (모바일)
- `03-desktop-map.png` — 데스크톱 좌측 타임테이블 + 우측 지도·반경 원 2단 (1280×800)
- `04-desktop-home.png` — 데스크톱 홈
- `05-error-fallback.png` — 429/503 오류 시 “캐시 데이터로 표시 중” 폴백 UI
- `06-desktop-category.png` — 카테고리 순위 페이지 `/c/places-cafes`
- `08-hub-builder-mobile.png` — 자유 조건 빌더(출발 동네·검색·반경·길이·조건 토글)
- `09-swap-panel-mobile.png` — 장소 개별 교체 후보 패널
- `10-pinned-mobile.png` — 꼭 갈 곳 핀 고정 상태
- `11-gangneung-mobile.png` / `12-gyeongju-mobile.png` — 신규 도시(강릉·경주 명소 중심)
- `13-desktop-swap-panel.png` — 데스크톱 교체 패널
- `14-desktop-gangneung.png` / `15-desktop-gyeongju.png` — 신규 도시 데스크톱
- `17-360-jongno.png` — 360px 좁은 화면(동네 2km·반나절·실내만)
- `e2e-results.json` — 123개 검증 항목 결과

검증 항목 요약:
- **SSR**: 홈(빌더 패널 포함) + 11개 도시 date 코스 + 8개 추가 테마 + 카테고리/지역/소개/robots/sitemap(65 URL)/OG PNG(신규 도시)/OG SVG/오류 폴백(`?sim=error`)/404/`/api/health`(v2, 11개 도시, 26개 거점, 85개 질문) + `/api/course/...` 조건 옵션 + 이모지 0
- **자유 조건(SSR)**: 동네 2km 코스(성수·건대 5/5 반경 안), 5개 거점 2km 코스, 반나절 3곳·가벼운 산책 2곳, 실내만 100%, 카페 2곳 이상, 걷기 최소, `order` 교체·재정렬 복원, `pick` 고정(길이 변경에도 유지), 1차 `order=1-0-2-4-3` 호환, 잘못된 `order` 안전 처리
- **브라우저(모바일)**: 동네 검색 필터·빈 결과 안내, 동네 칩 클릭 → SSR 재구성, 반경 4km, 길이 3/2/5 전환, 실내만·카페 2곳·걷기 최소 토글, 조건 초기화, 교체 패널(후보 5곳·배지·거리) → 교체 → 총 이동 거리 재계산 → URL `order` 갱신 → 새로고침 복원, 핀 고정 → 조건 칩 링크에 `pick` 유지 → 길이 변경 후에도 핀 유지 → 핀 장소 교체 차단, 아래로 이동·최단 정렬·빼기(4곳)·원래 순서 복원, URL 복사(클립보드), 내 코스 저장/해제(localStorage), 공유, 강릉/경주 전환, 390·360 오버플로 0, 콘솔 에러 0
- **브라우저(데스크톱)**: 2단 레이아웃(좌측 타임라인·우측 sticky 지도), Leaflet 마커 5·거점 반경 원·폴리라인, OSM 타일 요청, 교체 패널, 오류 폴백 배너, 카테고리 페이지, 오버플로 0, 콘솔 에러 0

## 9. 출처와 한계

- **출처**: [GenRank.com](https://www.genrank.com/ko-kr) · 2026-52 주 · 2026-12-20 에디션 · 방법론 v7.2. GenRank.com 순위는 주간 측정 시점의 AI 응답 집계이며 실제 방문 후기가 아닙니다.
- 날씨: [Open-Meteo](https://open-meteo.com/) (무료, API 키 없음)
- 좌표·지도 타일: © OpenStreetMap contributors, Nominatim. 거리는 직선거리(Haversine)에 도로 굴곡 계수 1.28을 곱한 추정치입니다.
- 작은 가게는 OSM에 좌표가 없어 동네·시 중심 기준 좌표로 표시될 수 있습니다. **시 중심 기준 좌표는 동네 반경 필터에서 제외**합니다.
- 경주는 GenRank에 지역 음식·카페 질문이 없어 관광·문화 명소 순위만으로 명소 중심 코스를 짭니다.
- 영업시간·휴무·입장료는 방문 전에 한 번 더 확인하세요.
