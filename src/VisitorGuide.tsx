import { useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, ExternalLink, Link2, MapPin } from 'lucide-react';
import { WelcomePackageArtwork } from './Brand';
import { routeGuides, type RouteGuide } from './route-guides';
import type { Language } from './types';
import { routeActions, routeGuideHref, type SavedGuide } from './visitor-routes';
import './visitor-guide.css';

export const visitorTitle: Record<Language, string> = {
  ko: '부산 금정산 코스',
  en: 'Geumjeongsan trails, Busan',
  'zh-TW': '釜山金井山路線',
};

const copy = {
  ko: {
    intro: '코스별로 걷는 시간, 가는 교통편, 돌아오는 방법을 확인하세요.',
    status: '현장 확인 중',
    oneWay: '편도 산길',
    loop: '순환 코스',
    estimate: '공식 예상',
    details: '코스 보기',
    back: '모든 코스',
    overall: '전체 소요 시간',
    pending: '확인 중',
    outward: '가는 길 · 공식 교통 안내',
    connection: '정류장에서 산길 입구까지의 보행 구간은 확인 중입니다.',
    trail: '걷는 길',
    return: '돌아오는 길',
    references: '공식 안내',
    map: '금정산성 안내 지도',
    transit: '부산 버스 운행 확인',
    copy: '코스 링크 복사',
    copied: '링크를 복사했습니다.',
    manual: '코스 주소를 선택해 복사하세요.',
    missing: '코스를 찾을 수 없습니다.',
  },
  en: {
    intro: 'Check walking times, how to reach the trail and what to verify for the return trip.',
    status: 'Field check pending',
    oneWay: 'One-way trail',
    loop: 'Loop',
    estimate: 'Official estimate',
    details: 'View route',
    back: 'All routes',
    overall: 'Total trip time',
    pending: 'Pending verification',
    outward: 'Getting there · official transit information',
    connection: 'The walk from the bus stop to the trail entrance is pending a field check.',
    trail: 'Trail',
    return: 'Getting back',
    references: 'Official information',
    map: 'Geumjeongsanseong trail map',
    transit: 'Check Busan bus service',
    copy: 'Copy route link',
    copied: 'Link copied.',
    manual: 'Select and copy the route address.',
    missing: 'Route not found.',
  },
  'zh-TW': {
    intro: '查看各路線的步行時間、去程交通和回程資訊。',
    status: '待現場確認',
    oneWay: '單程山路',
    loop: '環狀路線',
    estimate: '官方預估',
    details: '查看路線',
    back: '所有路線',
    overall: '全程所需時間',
    pending: '待確認',
    outward: '去程交通・官方資訊',
    connection: '從公車站到步道入口的步行路段待現場確認。',
    trail: '步行路線',
    return: '回程交通',
    references: '官方資訊',
    map: '金井山城路線地圖',
    transit: '查詢釜山公車資訊',
    copy: '複製路線連結',
    copied: '已複製連結。',
    manual: '請選取並複製路線網址。',
    missing: '找不到這條路線。',
  },
};

export function guidePath(slug: string) {
  return `#route/${slug}`;
}

type GuideActions = {
  saved: readonly SavedGuide[];
  onSave: (slug: string) => void;
  onPlan: (slug: string) => void;
};

export function VisitorRouteList({ lang, guides = routeGuides, saved, onSave, onPlan }: GuideActions & { lang: Language; guides?: readonly RouteGuide[] }) {
  const labels = copy[lang];
  const actions = routeActions[lang];
  return <ul className="visitor-course-list">{guides.map(guide => {
    const isSaved = saved.some(item => item.slug === guide.slug);
    return <li key={guide.slug}>
      <a className="visitor-course-card" href={guidePath(guide.slug)}>
        <span className="visitor-course-status">{actions.pending}</span>
        <h2>{guide.title[lang]}</h2>
        <p>{labels[guide.scope]} · {distanceAndTime(guide, lang)}</p>
        <span className="visitor-card-action">{labels.details}<ArrowRight size={18} aria-hidden="true" /></span>
      </a>
      <div className="detail-actions">
        <button className="button button-outline" aria-pressed={isSaved} aria-label={`${isSaved ? actions.remove : actions.save} · ${guide.title[lang]}`} onClick={() => onSave(guide.slug)}><Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />{isSaved ? actions.saved : actions.save}</button>
        <button className="button button-primary" onClick={() => onPlan(guide.slug)}>{actions.plan}<ArrowRight size={17} aria-hidden="true" /></button>
      </div>
    </li>;
  })}</ul>;
}

export function VisitorComparison({ lang, ...actions }: GuideActions & { lang: Language }) {
  const labels = routeActions[lang];
  return <section className="page-shell"><div className="page-intro"><h1>{labels.compareTitle}</h1><p>{labels.compareBody}</p></div><VisitorRouteList lang={lang} {...actions} /></section>;
}

function distanceAndTime(guide: RouteGuide, lang: Language) {
  const distance = new Intl.NumberFormat(lang, {
    style: 'unit', unit: 'kilometer', unitDisplay: 'short', maximumFractionDigits: 2,
  }).format(guide.distanceMeters / 1000);
  const minutes = new Intl.NumberFormat(lang, {
    style: 'unit', unit: 'minute', unitDisplay: 'short',
  }).format(guide.officialMinutes);
  return `${distance} · ${minutes}`;
}

export function VisitorCatalog({ lang, ...actions }: GuideActions & { lang: Language }) {
  const labels = copy[lang];
  return (
    <section className="visitor-catalog page-width">
      <header className="visitor-intro visitor-catalog-intro">
        <div>
          <h1>{visitorTitle[lang]}</h1>
          <p>{labels.intro}</p>
        </div>
        <WelcomePackageArtwork className="visitor-package-art" />
      </header>
      <VisitorRouteList lang={lang} {...actions} />
    </section>
  );
}

export function VisitorDetail({ slug, lang, saved, onSave, onPlan }: GuideActions & { slug: string; lang: Language }) {
  const labels = copy[lang];
  const actions = routeActions[lang];
  const isSaved = saved.some(item => item.slug === slug);
  const guide = routeGuides.find(item => item.slug === slug);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const shareUrl = `${window.location.origin}${routeGuideHref(slug, lang)}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareState('copied');
    } catch {
      setShareState('manual');
    }
  }

  const referenceLinks = [
    ...(guide?.sources.map(source => ({ label: source.label[lang], href: source.href })) ?? []),
    { label: labels.map, href: 'https://www.geumjeong.go.kr/download/tour/sansung-map.pdf' },
    { label: labels.transit, href: 'https://bus.busan.go.kr/busanBIMS/' },
  ];

  return (
    <article className="visitor-detail page-width">
      <a className="visitor-back" href="#explore"><ArrowLeft size={18} aria-hidden="true" />{labels.back}</a>
      {!guide ? <h1>{labels.missing}</h1> : <>
        <header className="visitor-intro">
          <span className="visitor-course-status">{actions.pending}</span>
          <h1>{guide.title[lang]}</h1>
          <dl className="visitor-timing">
            <div><dt>{labels[guide.scope]} · {labels.estimate}</dt><dd>{distanceAndTime(guide, lang)}</dd></div>
            <div><dt>{labels.overall}</dt><dd>{labels.pending}</dd></div>
          </dl>
          <div className="detail-actions">
            <button className="button button-outline" aria-pressed={isSaved} aria-label={isSaved ? actions.remove : actions.save} onClick={() => onSave(slug)}><Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />{isSaved ? actions.saved : actions.save}</button>
            <button className="button button-primary" onClick={() => onPlan(slug)}>{actions.plan}<ArrowRight size={17} aria-hidden="true" /></button>
          </div>
        </header>
        <div className="visitor-sections">
          <section>
            <h2>{labels.outward}</h2>
            <ol>{guide.outbound.map((stop, index) => <li key={index}>{stop[lang]}</li>)}</ol>
            <p className="visitor-connection">{labels.connection}</p>
          </section>
          <section>
            <h2>{labels.trail}</h2>
            <ol>{guide.trail.map((stop, index) => <li key={index}>{stop[lang]}</li>)}</ol>
          </section>
          <section className="visitor-return">
            <h2>{labels.return}</h2>
            <p><MapPin size={20} aria-hidden="true" />{guide.returnNote[lang]}</p>
          </section>
          <section>
            <h2>{labels.references}</h2>
            <ul className="visitor-reference-links">
              {referenceLinks.map(link => (
                <li key={link.href}><a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}<ExternalLink size={16} aria-hidden="true" /></a></li>
              ))}
            </ul>
          </section>
        </div>
        <div className="visitor-share">
          <button className="button button-outline" onClick={() => void copyLink()}><Link2 size={18} aria-hidden="true" />{labels.copy}</button>
          {shareState === 'copied' && <span role="status">{labels.copied}</span>}
          {shareState === 'manual' && <label>{labels.manual}<input readOnly value={shareUrl} onFocus={event => event.currentTarget.select()} /></label>}
        </div>
      </>}
    </article>
  );
}
