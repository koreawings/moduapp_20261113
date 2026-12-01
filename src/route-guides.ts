import type { Language } from './types';

export type Localized = Readonly<Record<Language, string>>;

interface RouteSource {
  readonly label: Localized;
  readonly href: string;
}

export interface RouteGuide {
  readonly slug: string;
  readonly fieldCheckStatus: 'pending';
  readonly title: Localized;
  readonly distanceMeters: number;
  readonly officialMinutes: number;
  /** Scope of the published walking figures. Transit and return transport are outside this scope. */
  readonly scope: 'oneWay' | 'loop';
  readonly outbound: readonly Localized[];
  readonly trail: readonly Localized[];
  readonly returnNote: Localized;
  readonly sources: readonly RouteSource[];
}

const districtTrails: RouteSource = {
  label: { ko: '금정구 등산로', en: 'Geumjeong District trail information', 'zh-TW': '金井區登山步道資訊' },
  href: 'https://www.geumjeong.go.kr/tour/index.geumj?menuCd=DOM_000000412001001003',
};

const templeAccess: RouteSource = {
  label: { ko: '범어사 교통 안내', en: 'Beomeosa Temple access information', 'zh-TW': '梵魚寺交通資訊' },
  href: 'https://www.beomeo.kr/about/sub9.php',
};

const plazaAccess: RouteSource = {
  label: { ko: '금정산성광장 교통 안내', en: 'Geumjeongsanseong Plaza access information', 'zh-TW': '金井山城廣場交通資訊' },
  href: 'https://www.geumjeong.go.kr/tour/index.geumj?menuCd=DOM_000000412004003000',
};

const park: RouteSource = {
  label: { ko: '금정산국립공원 안내 및 통제 확인', en: 'National park information and access notices', 'zh-TW': '金井山國立公園資訊與管制公告' },
  href: 'https://www.knps.or.kr/front/portal/visit/visitCourseMain.do?menuNo=7020102&parkId=122800',
};

const northGate: Localized = { ko: '북문', en: 'North Gate (북문)', 'zh-TW': '北門（북문）' };
const plaza: Localized = { ko: '금정산성 다목적광장', en: 'Geumjeongsanseong Plaza (금정산성 다목적광장)', 'zh-TW': '金井山城多用途廣場（금정산성 다목적광장）' };

const plazaOutbound: readonly Localized[] = [
  { ko: '온천장역 · 도시철도 1호선', en: 'Oncheonjang Station (온천장역) · Metro Line 1', 'zh-TW': '溫泉場站（온천장역）・地鐵 1 號線' },
  { ko: '203번 버스', en: 'Bus 203', 'zh-TW': '203 路公車' },
  { ko: '공해마을 하차', en: 'Get off at Gonghae Village (공해마을)', 'zh-TW': '在 Gonghae Village（공해마을）站下車' },
];

const plazaReturn: Localized = {
  ko: '광장에서 공해마을 정류장으로 잇는 도보 구간과 온천장역 방향 승차 위치·운행시간은 현장 확인 후 안내합니다.',
  en: 'The walk from the plaza to the bus stop, the boarding point toward Oncheonjang Station, and return service times await an on-site check.',
  'zh-TW': '從廣場到公車站的步行路段、往溫泉場站的乘車位置與班次時間，待現場確認後公布。',
};

// Shared reference routes for details, saved interests, and personal plans.
// Saving or planning a route does not turn it into an approved departure recommendation.
export const routeGuides: readonly RouteGuide[] = [
  {
    slug: 'beomeosa-north-gate',
    fieldCheckStatus: 'pending',
    title: { ko: '범어사–북문 왕복', en: 'Beomeosa Temple–North Gate out and back', 'zh-TW': '梵魚寺至北門往返' },
    distanceMeters: 1450,
    officialMinutes: 40,
    scope: 'oneWay',
    outbound: [
      { ko: '범어사역 · 도시철도 1호선', en: 'Beomeosa Station (범어사역) · Metro Line 1', 'zh-TW': '梵魚寺站（범어사역）・地鐵 1 號線' },
      { ko: '범어사행 90번 버스', en: 'Bus 90 toward Beomeosa Temple (범어사)', 'zh-TW': '搭乘往梵魚寺（범어사）的 90 路公車' },
      { ko: '범어사 매표소 앞 정류장 하차', en: 'Get off at the stop in front of the Beomeosa ticket office', 'zh-TW': '在梵魚寺售票處前的公車站下車' },
    ],
    trail: [
      { ko: '범어사 입구 뒤 · 제2등산로', en: 'Behind the Beomeosa entrance · Trail 2', 'zh-TW': '梵魚寺入口後方・第 2 號登山步道' },
      northGate,
    ],
    returnNote: {
      ko: '북문 회차와 범어사역 방향의 귀환 정류장·운행시간은 현장 확인 후 안내합니다.',
      en: 'The turnaround at North Gate, the stop toward Beomeosa Station, and return service times await an on-site check.',
      'zh-TW': '北門折返點、往梵魚寺站的乘車位置與班次時間，待現場確認後公布。',
    },
    sources: [districtTrails, templeAccess, park],
  },
  {
    slug: 'sanseong-godangbong',
    fieldCheckStatus: 'pending',
    title: { ko: '산성마을–동문–북문–고당봉', en: 'Fortress Village–East Gate–North Gate–Godangbong', 'zh-TW': '山城村・東門・北門・Godangbong 峰' },
    distanceMeters: 10000,
    officialMinutes: 180,
    scope: 'loop',
    outbound: plazaOutbound,
    trail: [
      plaza,
      { ko: '동문', en: 'East Gate (동문)', 'zh-TW': '東門（동문）' },
      northGate,
      { ko: '고당봉', en: 'Godangbong Peak (고당봉)', 'zh-TW': 'Godangbong 峰（고당봉）' },
      northGate,
      plaza,
    ],
    returnNote: plazaReturn,
    sources: [districtTrails, plazaAccess, park],
  },
  {
    slug: 'sanseong-village',
    fieldCheckStatus: 'pending',
    title: { ko: '금정산성마을길', en: 'Geumjeongsanseong Fortress Village Trail', 'zh-TW': '金井山城村步道' },
    distanceMeters: 3500,
    officialMinutes: 60,
    scope: 'loop',
    outbound: plazaOutbound,
    trail: [
      plaza,
      { ko: '서문', en: 'West Gate (서문)', 'zh-TW': '西門（서문）' },
      { ko: '죽전마을', en: 'Jukjeon Village (죽전마을)', 'zh-TW': 'Jukjeon 村（죽전마을）' },
      { ko: '국청사', en: 'Gukcheongsa Temple (국청사)', 'zh-TW': 'Gukcheongsa 寺（국청사）' },
      plaza,
    ],
    returnNote: plazaReturn,
    sources: [districtTrails, plazaAccess, park],
  },
];
