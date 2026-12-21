// Editorial + design configuration for CourseMate (2차: 자유 조건 빌더 · 동네 반경 · 장소 교체 · 전국 도시).

export const SITE = {
  name: "코스메이트",
  nameEn: "CourseMate",
  tagline: "AI 6곳이 고른 주말 코스, 동네·조건대로 다시 짜는 자유 코스 빌더",
  description:
    "GenRank.com의 AI 6곳 추천 순위에 실제 주말 날씨, 지도 좌표, Haversine 최단 동선을 묶어 서울·부산·제주·대구·인천·대전·강릉·경주·전주·여수·수원의 하루 코스를 자유 조건으로 짜 주는 서비스.",
  baseUrl: "https://coursemate.helpaboutflux.workers.dev",
  accent: "#E11D48",
  accentOrange: "#EA580C",
};

// 시간표: 일정 길이(곳)에 따라 시간대가 달라집니다.
export const TIME_SLOTS = ["10:30", "12:30", "14:30", "16:30", "18:30"];
export const TIMES_BY_COUNT = {
  2: ["11:00", "14:00"],
  3: ["10:30", "13:00", "15:30"],
  5: TIME_SLOTS,
};

export const COUNT_OPTIONS = [
  { count: 2, id: "walk", name: "가벼운 산책", sub: "2곳 · 2~3시간", desc: "가볍게 두 곳만" },
  { count: 3, id: "half", name: "반나절", sub: "3곳 · 반나절", desc: "반나절 알차게 세 곳" },
  { count: 5, id: "full", name: "종일", sub: "5곳 · 하루 종일", desc: "아침부터 저녁까지 다섯 곳" },
];

export const RADIUS_OPTIONS = [
  { id: "2", name: "2km", desc: "도보 반경" },
  { id: "4", name: "4km", desc: "짧은 이동 반경" },
  { id: "all", name: "지역 전체", desc: "동네 제한 없이" },
];

export const THEME_ORDER = ["date", "rain", "alone", "family"];

// 테마별 역할 5개(종일 기준). count=3/2에서는 plans 에 정의한 앞쪽 핵심 역할만 씁니다.
export const THEMES = {
  date: {
    slug: "date",
    name: "주말 데이트",
    short: "데이트",
    icon: "heart",
    desc: "산책하기 좋은 명소에서 시작해 점심, 카페, 전시·볼거리, 저녁까지. 둘이 천천히 걷기 좋은 간격으로 이어요.",
    roles: [
      { role: "landmark", label: "오전 명소", pool: "landmark", indoor: false, dur: 90 },
      { role: "lunch", label: "점심 맛집", pool: "lunch", indoor: true, dur: 75 },
      { role: "cafe", label: "오후 카페", pool: "cafe", indoor: true, dur: 75 },
      { role: "culture", label: "전시 · 볼거리", pool: "culture", indoor: true, dur: 90 },
      { role: "dinner", label: "저녁 맛집", pool: "dinner", indoor: true, dur: 90 },
    ],
    plans: { 5: ["landmark", "lunch", "cafe", "culture", "dinner"], 3: ["landmark", "lunch", "cafe"], 2: ["landmark", "cafe"] },
    allowed: { landmark: [0, 1], lunch: [1, 2], cafe: [1, 2, 3], culture: [2, 3], dinner: [4] },
  },
  rain: {
    slug: "rain",
    name: "비 오는 날 실내",
    short: "비 오는 날",
    icon: "umbrella",
    desc: "비 예보가 있어도 망설이지 않도록. 박물관·미술관·카페·스터디카페처럼 비를 피할 수 있는 곳만 모았어요.",
    roles: [
      { role: "indoor", label: "비 피하는 실내 명소", pool: "culture", indoor: true, dur: 90 },
      { role: "lunch", label: "점심 맛집", pool: "lunch", indoor: true, dur: 75 },
      { role: "cafe", label: "비 오는 창가 카페", pool: "cafe", indoor: true, dur: 75 },
      { role: "quiet", label: "실내에서 머물기", pool: "study", indoor: true, dur: 90 },
      { role: "dinner", label: "저녁 맛집", pool: "dinner", indoor: true, dur: 90 },
    ],
    plans: { 5: ["indoor", "lunch", "cafe", "quiet", "dinner"], 3: ["indoor", "lunch", "cafe"], 2: ["indoor", "cafe"] },
    allowed: { indoor: [0, 1, 2], lunch: [1, 2], cafe: [1, 2, 3], quiet: [2, 3], dinner: [4] },
  },
  alone: {
    slug: "alone",
    name: "혼자 걷기",
    short: "혼자",
    icon: "walk",
    desc: "혼자여도 어색하지 않은 코스. 걷기 좋은 산책길과 카페, 혼밥 맛집, 조용히 머물 곳을 동선 순으로 묶어요.",
    roles: [
      { role: "landmark", label: "혼자 걷기 좋은 산책", pool: "landmark", indoor: false, dur: 90 },
      { role: "cafe", label: "카페 한 잔", pool: "cafe", indoor: true, dur: 60 },
      { role: "lunch", label: "혼밥 맛집", pool: "lunch", indoor: true, dur: 60 },
      { role: "quiet", label: "조용히 머물기", pool: "study", indoor: true, dur: 90 },
      { role: "dinner", label: "저녁 한 끼", pool: "dinner", indoor: true, dur: 75 },
    ],
    plans: { 5: ["landmark", "cafe", "lunch", "quiet", "dinner"], 3: ["landmark", "cafe", "lunch"], 2: ["landmark", "cafe"] },
    allowed: { landmark: [0, 1], cafe: [1, 2], lunch: [1, 2], quiet: [2, 3], dinner: [4] },
  },
  family: {
    slug: "family",
    name: "가족 나들이",
    short: "가족",
    icon: "users",
    desc: "아이와 부모님이 함께 움직이기 편하도록. 가족 명소, 든든한 점심, 카페, 야외 나들이, 저녁까지 여유 있게 짰어요.",
    roles: [
      { role: "family", label: "가족 명소", pool: "family", indoor: false, dur: 100 },
      { role: "lunch", label: "점심 맛집", pool: "lunch", indoor: true, dur: 80 },
      { role: "cafe", label: "오후 카페", pool: "cafe", indoor: true, dur: 70 },
      { role: "camp", label: "오후 야외 나들이", pool: "camp", indoor: false, dur: 100 },
      { role: "dinner", label: "저녁 맛집", pool: "dinner", indoor: true, dur: 90 },
    ],
    plans: { 5: ["family", "lunch", "cafe", "camp", "dinner"], 3: ["family", "lunch", "cafe"], 2: ["family", "cafe"] },
    allowed: { family: [0, 1], lunch: [1, 2], cafe: [1, 2, 3], camp: [2, 3], dinner: [4] },
  },
};

// 카페 2곳 조건에서 두 번째 카페 역할의 이름
export const SECOND_CAFE_LABEL = "카페 한 곳 더";

// 음식·카페 질문 데이터가 없는 유적 도시(경주)용 역할
export const HERITAGE_ROLES = {
  landmark: { role: "landmark", label: "유적 명소", pool: "landmark", indoor: false, dur: 90 },
  culture: { role: "culture", label: "문화 명소", pool: "culture", indoor: true, dur: 90 },
  family: { role: "family", label: "가족 명소", pool: "family", indoor: false, dur: 100 },
  indoor: { role: "indoor", label: "실내 문화 명소", pool: "culture", indoor: true, dur: 90 },
};
export const HERITAGE_PLANS = {
  date: { 5: ["landmark", "culture", "family", "culture", "landmark"], 3: ["landmark", "culture", "family"], 2: ["landmark", "culture"] },
  rain: { 5: ["indoor", "culture", "culture", "culture", "landmark"], 3: ["indoor", "culture", "culture"], 2: ["indoor", "culture"] },
  alone: { 5: ["landmark", "culture", "family", "culture", "landmark"], 3: ["landmark", "culture", "family"], 2: ["landmark", "culture"] },
  family: { 5: ["family", "landmark", "culture", "landmark", "culture"], 3: ["family", "landmark", "culture"], 2: ["family", "landmark"] },
};

// 동네/거점: 지역별 주요 군집 중심좌표 (반경 필터 기준점)
export const REGION_ORDER = ["seoul", "busan", "jeju", "daegu", "incheon", "daejeon", "gangneung", "gyeongju", "jeonju", "yeosu", "suwon"];

export const REGION_META = {
  seoul: {
    name: "서울", short: "서울",
    tagline: "마포·성수·종로·용산·강남·잠실 동네별로",
    blurb: "GenRank의 서울 9개 구(마포·종로·성동·용산·강남·서초·송파·광진·영등포) 카페·맛집 질문과 전국 관광·문화 명소 순위를 반경 30km로 묶어 코스를 짭니다.",
    center: [37.5665, 126.978],
    hubs: [
      { id: "hongdae", name: "홍대·연남", lat: 37.5572, lon: 126.9270 },
      { id: "seongsu", name: "성수·건대", lat: 37.5432, lon: 127.0640 },
      { id: "jongno", name: "종로·북촌", lat: 37.5740, lon: 126.9880 },
      { id: "yongsan", name: "용산·이태원", lat: 37.5310, lon: 126.9750 },
      { id: "gangnam", name: "강남·가로수길", lat: 37.5000, lon: 127.0245 },
      { id: "jamsil", name: "잠실·송파", lat: 37.5080, lon: 127.1030 },
    ],
  },
  busan: {
    name: "부산", short: "부산",
    tagline: "해운대·서면·영도 동네별로",
    blurb: "부산 카페·맛집·스터디카페·캠핑장 지역 질문과 해운대·서면 동네 질문, 전국 해변·명소·문화 순위를 더해 바다 동선으로 묶습니다.",
    center: [35.1796, 129.0756],
    hubs: [
      { id: "haeundae", name: "해운대·마린시티", lat: 35.1815, lon: 129.1745 },
      { id: "seomyeon", name: "서면·전포", lat: 35.1555, lon: 129.0660 },
      { id: "yeongdo", name: "영도·남포", lat: 35.0785, lon: 129.0600 },
    ],
  },
  jeju: {
    name: "제주", short: "제주",
    tagline: "제주시·애월·협재 동네별로",
    blurb: "제주 카페·맛집·스터디카페·캠핑장 지역 질문과 협재·함덕·성산일출봉 같은 제주 명소를 반경 65km 안에서 고릅니다.",
    center: [33.4996, 126.5312],
    hubs: [
      { id: "jejucity", name: "제주시·노형", lat: 33.4990, lon: 126.5230 },
      { id: "aewol", name: "애월·협재", lat: 33.3920, lon: 126.2440 },
    ],
  },
  daegu: {
    name: "대구", short: "대구",
    tagline: "동성로·수성·범어 동네별로",
    blurb: "대구 카페·맛집·스터디카페·캠핑장 질문과 수성구 동네 질문, 대구미술관·수성못 권역 명소를 함께 살펴요.",
    center: [35.8714, 128.6014],
    hubs: [
      { id: "dongseongno", name: "동성로·중앙로", lat: 35.8680, lon: 128.5950 },
      { id: "suseong", name: "수성·범어", lat: 35.8420, lon: 128.6280 },
    ],
  },
  incheon: {
    name: "인천", short: "인천",
    tagline: "송도·개항로·부평 동네별로",
    blurb: "인천 카페·맛집·스터디카페·캠핑장 질문에 송도·부평 동네 질문과 송도 센트럴파크·개항로 명소를 더합니다.",
    center: [37.4563, 126.7052],
    hubs: [
      { id: "songdo", name: "송도", lat: 37.4260, lon: 126.6540 },
      { id: "gaeyang", name: "개항로·신포", lat: 37.4735, lon: 126.6240 },
      { id: "bupyeong", name: "부평", lat: 37.4895, lon: 126.7235 },
    ],
  },
  daejeon: {
    name: "대전", short: "대전",
    tagline: "둔산·소제동 동네별로",
    blurb: "대전 카페·맛집·스터디카페·캠핑장 질문과 둔산 동네 질문, 국립중앙과학관·엑스포과학공원 반경 명소를 묶어요.",
    center: [36.351, 127.385],
    hubs: [
      { id: "dunsan", name: "둔산·탄방", lat: 36.3520, lon: 127.3760 },
      { id: "oldtown", name: "소제동·옛도심", lat: 36.3320, lon: 127.4250 },
    ],
  },
  gangneung: {
    name: "강릉", short: "강릉",
    tagline: "교동 시내·경포·초당·안목",
    blurb: "강릉 카페·맛집·스터디카페·캠핑장 지역 질문과 경포대·안목해변·아르떼뮤지엄 강릉 명소를 반경 42km 안에서 고릅니다.",
    center: [37.7519, 128.8761],
    hubs: [
      { id: "downtown", name: "강릉 시내·교동", lat: 37.7620, lon: 128.8980 },
      { id: "gyeongpo", name: "경포·초당·안목", lat: 37.7900, lon: 128.9100 },
    ],
  },
  gyeongju: {
    name: "경주", short: "경주",
    tagline: "황리단길·대릉원·불국사 유적 코스",
    blurb: "GenRank 관광 명소·문화 명소 순위와 국내 관광 명소 질문에서 경주 반경 38km 안의 유적·문화 명소를 모읍니다. 음식·카페 질문이 없어 명소 중심으로 짭니다.",
    center: [35.8562, 129.2247],
    hubs: [
      { id: "hwangnam", name: "황리단길·대릉원", lat: 35.8360, lon: 129.2100 },
    ],
  },
  jeonju: {
    name: "전주", short: "전주",
    tagline: "한옥마을·객리단길·아중호수",
    blurb: "전주 카페·맛집·스터디카페·캠핑장 지역 질문과 전주 한옥마을·경기전·국립전주박물관 명소를 반경 32km 안에서 고릅니다.",
    center: [35.8242, 127.148],
    hubs: [
      { id: "hanok", name: "한옥마을·객리단길", lat: 35.8150, lon: 127.1500 },
      { id: "north", name: "평화·아중호수", lat: 35.8490, lon: 127.1620 },
    ],
  },
  yeosu: {
    name: "여수", short: "여수",
    tagline: "시내·케이블카·웅천·학동",
    blurb: "여수 카페·맛집·스터디카페·캠핑장 지역 질문과 여수해상케이블카·아르떼뮤지엄 여수·돌산공원 명소를 반경 45km 안에서 고릅니다.",
    center: [34.7604, 127.6622],
    hubs: [
      { id: "downtown", name: "여수 시내·케이블카", lat: 34.7430, lon: 127.7410 },
    ],
  },
  suwon: {
    name: "수원", short: "수원",
    tagline: "화성 행궁·행리단길·인계·광교",
    blurb: "수원 카페·맛집·스터디카페·캠핑장 지역 질문과 수원화성·방화수류정·별마당 도서관(수원) 명소를 반경 28km 안에서 고릅니다.",
    center: [37.2636, 127.0286],
    hubs: [
      { id: "haenggung", name: "화성 행궁·행리단길", lat: 37.2825, lon: 127.0160 },
      { id: "ingye", name: "인계·화서", lat: 37.2715, lon: 127.0150 },
    ],
  },
};

export const CATEGORY_ORDER = [
  "places-travel-attractions",
  "places-cultural",
  "places-travel-parks",
  "places-travel-beaches",
  "places-cafes",
  "places-dining",
  "places-study-cafes",
  "places-campsites",
];

export const CATEGORY_META = {
  "places-travel-attractions": {
    name: "관광 명소",
    blurb: "AI 6곳이 꼽은 국내 관광 명소 순위. 지역별 코스의 오전·오후 명소로 이어집니다.",
    related: ["date", "alone", "family"],
  },
  "places-cultural": {
    name: "박물관 및 문화 명소",
    blurb: "박물관·미술관·궁궐 등 실내 문화 명소 순위. 비 오는 날 코스의 실내 일정에 쓰입니다.",
    related: ["rain", "date"],
  },
  "places-travel-parks": {
    name: "국립공원",
    blurb: "국립공원·자연 명소 순위. 가족 나들이와 걷기 코스에 연결됩니다.",
    related: ["family", "alone"],
  },
  "places-travel-beaches": {
    name: "해변",
    blurb: "국내 해변 순위. 부산·제주·인천·강릉·여수 바다 코스의 야외 일정에 쓰입니다.",
    related: ["date", "family"],
  },
  "places-cafes": {
    name: "카페 및 베이커리",
    blurb: "지역별 '카페 추천해 줘' 질문에 AI 6곳이 답한 카페 순위.",
    related: ["date", "rain", "alone", "family"],
  },
  "places-dining": {
    name: "식당",
    blurb: "지역별 '맛집 추천해 줘' 질문에 AI 6곳이 답한 식당 순위.",
    related: ["date", "rain", "alone", "family"],
  },
  "places-study-cafes": {
    name: "스터디카페 및 독서실",
    blurb: "조용히 머물기 좋은 지역 스터디카페 순위. 비 오는 날·혼자 걷기 코스에 쓰입니다.",
    related: ["rain", "alone"],
  },
  "places-campsites": {
    name: "캠핑장 및 글램핑",
    blurb: "지역 캠핑장·야영장 순위. 가족 나들이 코스의 야외 일정에 쓰입니다.",
    related: ["family"],
  },
};

export const PRECISION_LABEL = {
  exact: "OSM 정확 좌표",
  neighborhood: "OSM 동네 기준",
  city: "시 중심 기준",
};

// 짧은 후보 id (URL 공유용): UUID 앞 8자리 16진수
export const shortId = (id) => String(id || "").replace(/-/g, "").slice(0, 8);

// 역할 코드 (URL order 토큰용)
export const ROLE_CODES = {
  landmark: "lm", lunch: "ln", cafe: "cf", culture: "cu", dinner: "dn", indoor: "in", quiet: "qt", family: "fm", camp: "cp",
};
export const CODE_TO_ROLE = Object.fromEntries(Object.entries(ROLE_CODES).map(([k, v]) => [v, k]));

export function getHub(regionSlug, hubId) {
  const meta = REGION_META[regionSlug];
  if (!meta || !hubId) return null;
  return (meta.hubs || []).find((h) => h.id === hubId) || null;
}
