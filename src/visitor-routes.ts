import { routeGuides, type RouteGuide } from './route-guides.ts';
import type { Language } from './types';

export const SAVED_GUIDES_KEY = 'kj-trail.saved-route-guides.v1';
export interface SavedGuide { slug: string; savedAt: string }

export function findRouteGuide(slug: string): RouteGuide | null {
  return routeGuides.find(guide => guide.slug === slug) ?? null;
}

// Store references, not snapshots or approval flags. Every view resolves current route information.
export function parseSavedGuides(raw: string | null): SavedGuide[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    return value.flatMap(item => {
      if (!item || typeof item !== 'object' || typeof item.slug !== 'string' || !findRouteGuide(item.slug)
        || typeof item.savedAt !== 'string' || !Number.isFinite(Date.parse(item.savedAt)) || seen.has(item.slug)) return [];
      seen.add(item.slug);
      return [{ slug: item.slug, savedAt: item.savedAt }];
    });
  } catch { return []; }
}

export function loadSavedGuides(): SavedGuide[] {
  try { return parseSavedGuides(localStorage.getItem(SAVED_GUIDES_KEY)); } catch { return []; }
}

export function toggleSavedGuide(current: readonly SavedGuide[], slug: string, now = Date.now()): SavedGuide[] {
  if (!findRouteGuide(slug) || !Number.isFinite(now)) return [...current];
  return current.some(item => item.slug === slug)
    ? current.filter(item => item.slug !== slug)
    : [...current, { slug, savedAt: new Date(now).toISOString() }];
}

export function routeGuideHref(slug: string, language: Language): string {
  return `/app/?lang=${language}#route/${encodeURIComponent(slug)}`;
}

export const routeActions = {
  ko: { save: '저장', saved: '저장됨', remove: '저장 해제', plan: '내 일정에 담기', savedToast: '코스를 저장했어요.', removedToast: '저장을 해제했어요.', plannedToast: '내 일정에 담았어요.', pending: '현장 확인 중', savedBody: '관심 있는 코스를 모아 보고 내 일정을 준비하세요.', compareTitle: '세 코스를 살펴보세요', compareBody: '가는 길과 돌아오는 길을 살펴보고, 관심 있는 코스를 저장하세요.', planReference: '코스와 교통편의 현장 확인이 진행 중입니다.', guideGroup: '금정산 코스', approvedGroup: '확인된 코스', routeLink: '코스 안내 보기' },
  en: { save: 'Save', saved: 'Saved', remove: 'Remove', plan: 'Add to my day', savedToast: 'Route saved.', removedToast: 'Route removed.', plannedToast: 'Added to my day.', pending: 'Field check pending', savedBody: 'Keep the routes you like and plan your day.', compareTitle: 'Explore three routes', compareBody: 'Check how to get there and back, then save the routes you like.', planReference: 'On-site checks for this route and its transport connections are pending.', guideGroup: 'Geumjeongsan routes', approvedGroup: 'Reviewed routes', routeLink: 'View route guide' },
  'zh-TW': { save: '儲存', saved: '已儲存', remove: '取消儲存', plan: '加入我的行程', savedToast: '已儲存路線。', removedToast: '已取消儲存。', plannedToast: '已加入我的行程。', pending: '待現場確認', savedBody: '收藏喜歡的路線，規劃自己的一天。', compareTitle: '看看這三條路線', compareBody: '查看去程與回程資訊，收藏感興趣的路線。', planReference: '此路線與交通銜接資訊仍待現場確認。', guideGroup: '金井山路線', approvedGroup: '已審核路線', routeLink: '查看路線指南' },
} as const;
