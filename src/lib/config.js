// Editorial + design configuration for CourseMate.

export const SITE = {
  name: "코스메이트",
  nameEn: "CourseMate",
  tagline: "AI 6곳이 고른 주말 코스, 날씨와 동선까지 한 장으로",
  description:
    "GenRank.com의 AI 6곳 추천 순위에 실제 주말 날씨, 지도 좌표, Haversine 최단 동선을 묶어 서울·부산·제주·대구·인천·대전 하루 코스를 짜 주는 서비스.",
  baseUrl: "https://coursemate.helpaboutflux.workers.dev",
  accent: "#E11D48",
  accentOrange: "#EA580C",
};

export const TIME_SLOTS = ["10:30", "12:30", "14:30", "16:30", "18:30"];

export const THEME_ORDER = ["date", "rain", "alone", "family"];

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
    allowed: { family: [0, 1], lunch: [1, 2], cafe: [1, 2, 3], camp: [2, 3], dinner: [4] },
  },
};

export const REGION_ORDER = ["seoul", "busan", "jeju", "daegu", "incheon", "daejeon"];

export const REGION_META = {
  seoul: {
    name: "서울",
    short: "서울",
    tagline: "마포·종로·성동·용산 4개 구를 한 동선으로",
    blurb:
      "GenRank의 서울 4개 구(마포·종로·성동·용산) 지역 질문과 전국 관광 명소·문화 명소 순위를 반경 30km로 묶어 코스를 짭니다.",
    center: [37.5665, 126.978],
  },
  busan: {
    name: "부산",
    short: "부산",
    tagline: "바다와 골목을 하루에",
    blurb: "부산 카페·맛집·스터디카페·캠핑장 지역 질문에 전국 해변·명소·문화 순위를 더해 바다 동선으로 묶습니다.",
    center: [35.1796, 129.0756],
  },
  jeju: {
    name: "제주",
    short: "제주",
    tagline: "바다와 오름 사이 하루",
    blurb: "제주 카페·맛집·스터디카페·캠핑장 지역 질문과 협재·함덕·성산일출봉 같은 제주 명소를 반경 65km 안에서 고릅니다.",
    center: [33.4996, 126.5312],
  },
  daegu: {
    name: "대구",
    short: "대구",
    tagline: "도심 골목과 미술관 사이",
    blurb: "대구 카페·맛집·스터디카페·캠핑장 질문에 대구미술관·금호강 권역 명소를 함께 살펴요.",
    center: [35.8714, 128.6014],
  },
  incheon: {
    name: "인천",
    short: "인천",
    tagline: "송도·개항로·바다까지",
    blurb: "인천 카페·맛집·스터디카페·캠핑장 질문에 송도 센트럴파크·을왕리 같은 해변과 문화 명소를 더합니다.",
    center: [37.4563, 126.7052],
  },
  daejeon: {
    name: "대전",
    short: "대전",
    tagline: "과학관과 소제동 카페",
    blurb: "대전 카페·맛집·스터디카페·캠핑장 질문에 대전 오월드·국립중앙과학관 등 반경 45km 명소를 묶어요.",
    center: [36.351, 127.385],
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
    blurb: "국내 해변 순위. 부산·제주·인천 바다 코스의 야외 일정에 쓰입니다.",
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
