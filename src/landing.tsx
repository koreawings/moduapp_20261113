import React from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { Logo, WelcomePackageArtwork } from './Brand';
import { routeGuides, type Localized, type RouteGuide } from './route-guides';
import type { Language } from './types';
import { browserLanguage } from './visitor-language';
import './landing.css';

const languages = [
  ['en', 'English'],
  ['zh-TW', '繁體中文'],
  ['ko', '한국어'],
] as const;

const copy = {
  en: {
    title: 'Hike Mt. Geumjeong',
    location: 'Busan, South Korea',
    intro: 'Follow forest paths, fortress walls and village lanes. Find a trail and see how to get there by public transport.',
    explore: 'Explore the trails',
    routes: 'Choose your trail',
    note: 'Times are for walking the trail. Return transport is still being checked.',
    oneWay: 'One way',
    loop: 'Loop',
    view: 'View route',
    languages: 'Choose language',
    credits: 'Photo credits',
    photoChanges: 'Photos resized and cropped for display.',
    metaTitle: 'Mt. Geumjeong Hiking Guide',
    metaDescription: 'Compare three trails on Mt. Geumjeong in Busan, with walking distances, times and public transport to the trailhead.',
  },
  'zh-TW': {
    title: '走訪釜山金井山',
    location: '韓國釜山',
    intro: '沿著林間步道、山城城牆和村落小路走走。選一條路線，查看如何搭乘大眾運輸前往。',
    explore: '瀏覽步道',
    routes: '選一條步道',
    note: '所列時間為步道步行時間。回程交通仍待現場確認。',
    oneWay: '單程',
    loop: '環狀',
    view: '查看路線',
    languages: '選擇語言',
    credits: '照片來源',
    photoChanges: '照片已縮放並依版面裁切。',
    metaTitle: '釜山金井山步道指南',
    metaDescription: '比較釜山金井山的三條步道，查看步行距離、時間，以及前往登山口的大眾運輸方式。',
  },
  ko: {
    title: '금정산을 걷다',
    location: '대한민국 부산',
    intro: '숲길을 따라 걷고, 산성 너머 마을길을 만나보세요. 나에게 맞는 코스와 대중교통으로 가는 길을 찾아보세요.',
    explore: '코스 둘러보기',
    routes: '오늘 걸을 코스',
    note: '표시된 시간은 산길을 걷는 시간입니다. 귀환 교통편은 현장 확인 중입니다.',
    oneWay: '편도',
    loop: '순환',
    view: '코스 보기',
    languages: '언어 선택',
    credits: '사진 출처',
    photoChanges: '화면에 맞게 사진 크기와 표시 영역을 조정했습니다.',
    metaTitle: '부산 금정산 코스 안내',
    metaDescription: '부산 금정산 세 코스의 거리, 걷는 시간, 출발점까지 대중교통으로 가는 방법을 확인하세요.',
  },
} satisfies Record<Language, Record<string, string>>;

interface TrailPhoto {
  readonly file: string;
  readonly alt: Localized;
  readonly author: string;
  readonly source: string;
  readonly license: 'CC BY 2.0' | 'CC BY-SA 4.0';
}

const trailPhotos: Readonly<Record<string, TrailPhoto>> = {
  'beomeosa-north-gate': {
    file: 'beomeosa.webp',
    alt: { en: 'Beomeosa Temple’s main hall', 'zh-TW': '梵魚寺大雄殿', ko: '범어사 대웅전' },
    author: 'avantsteve',
    source: 'https://commons.wikimedia.org/wiki/File:Korea-Busan-Beomeosa-Daeungjeon-01.jpg',
    license: 'CC BY 2.0',
  },
  'sanseong-godangbong': {
    file: 'north-gate.webp',
    alt: { en: 'The North Gate of Geumjeongsanseong Fortress', 'zh-TW': '金井山城北門', ko: '금정산성 북문' },
    author: 'Christophe95',
    source: 'https://commons.wikimedia.org/wiki/File:Geumjeong_Fortress_North_Gate.jpg',
    license: 'CC BY-SA 4.0',
  },
  'sanseong-village': {
    file: 'village.webp',
    alt: { en: 'A hillside view of Geumjeongsanseong Fortress Village', 'zh-TW': '從山坡俯瞰金井山城村', ko: '산비탈에서 내려다본 금정산성마을' },
    author: 'Kevin Rawlings',
    source: 'https://commons.wikimedia.org/wiki/File:Sanseong,_Geumjeong-dong,_Busan,_South_Korea.jpg',
    license: 'CC BY-SA 4.0',
  },
};

const licenses = {
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
};

const heroAlt: Localized = {
  en: 'A trail through a green ridge on Mt. Geumjeong overlooking Busan',
  'zh-TW': '金井山綠色稜線上的步道，遠處可見釜山市區',
  ko: '부산 시가지가 보이는 금정산의 푸른 능선과 산길',
};

function initialLanguage(): Language {
  return browserLanguage();
}

function trailStats(guide: RouteGuide, language: Language): string {
  const number = new Intl.NumberFormat(language);
  const distance = number.format(guide.distanceMeters / 1000);
  const minutes = number.format(guide.officialMinutes);
  const time = guide.officialMinutes % 60 === 0 ? {
    en: `${guide.officialMinutes / 60} hr`,
    'zh-TW': `${guide.officialMinutes / 60} 小時`,
    ko: `${guide.officialMinutes / 60}시간`,
  } : { en: `${minutes} min`, 'zh-TW': `${minutes} 分鐘`, ko: `${minutes}분` };

  return `${distance}${language === 'zh-TW' ? ' 公里' : ' km'} · ${time[language]}`;
}

function TrailCard({ guide, language }: { guide: RouteGuide; language: Language }) {
  const t = copy[language];
  const photo = trailPhotos[guide.slug];
  const headingId = `${guide.slug}-title`;
  const actionId = `${guide.slug}-action`;

  return (
    <li className="trail-card">
      <a className="trail-card-link" href={`/app/?lang=${language}#route/${guide.slug}`} aria-labelledby={`${actionId} ${headingId}`}>
        <img className="trail-photo" src={`/assets/trails/${photo.file}`} alt={photo.alt[language]} loading="lazy" width="720" height="480" />
        <div className="trail-card-content">
          <p className="trail-stats">
            {trailStats(guide, language)}
            <span className="trail-scope">{t[guide.scope]}</span>
          </p>
          <h3 id={headingId}>{guide.title[language]}</h3>
          <span className="trail-card-action" id={actionId}>{t.view}<ArrowUpRight aria-hidden="true" size={19} /></span>
        </div>
      </a>
    </li>
  );
}

function Landing({ language }: { language: Language }) {
  const t = copy[language];

  return (
    <>
      <header className="landing-header">
        <div className="landing-header-inner">
          <Logo lang={language} />
          <nav className="landing-languages" aria-label={t.languages}>
            {languages.map(([code, name]) => (
              <a key={code} href={`?lang=${code}`} lang={code} hrefLang={code} aria-current={language === code ? 'page' : undefined}>{name}</a>
            ))}
          </nav>
        </div>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-media">
            <picture>
              <source media="(max-width: 720px)" srcSet="/assets/trails/geumjeong-hero-960.webp" />
              <img className="landing-hero-photo" src="/assets/trails/geumjeong-hero-1800.webp" alt={heroAlt[language]} width="1800" height="841" fetchPriority="high" />
            </picture>
            <WelcomePackageArtwork className="landing-package-art" />
          </div>
          <div className="landing-hero-inner">
            <p className="landing-location">{t.location}</p>
            <h1 id="landing-title">{t.title}</h1>
            <p className="landing-intro">{t.intro}</p>
            <a className="landing-primary" href="#trails">{t.explore}<ArrowDown aria-hidden="true" size={18} /></a>
          </div>
        </section>

        <section className="landing-trails" id="trails" aria-labelledby="trails-title">
          <div className="landing-trails-header">
            <h2 id="trails-title">{t.routes}</h2>
            <p>{t.note}</p>
          </div>
          <ul className="trail-list">
            {routeGuides.map(guide => <TrailCard key={guide.slug} guide={guide} language={language} />)}
          </ul>
        </section>
      </main>

      <footer className="landing-footer">
        <details>
          <summary>{t.credits}</summary>
          <ul>
            {Object.values(trailPhotos).map(photo => (
              <li key={photo.file}>
                <a href={photo.source}>{photo.alt[language]} · {photo.author}</a>
                {' ('}<a href={licenses[photo.license]}>{photo.license}</a>{')'}
              </li>
            ))}
          </ul>
          <p>{t.photoChanges}</p>
        </details>
      </footer>
    </>
  );
}

const language = initialLanguage();
document.documentElement.lang = language;
document.title = `${copy[language].metaTitle} | Geumjeongsan Welcome Trail`;
document.querySelector('meta[name="description"]')?.setAttribute('content', copy[language].metaDescription);

createRoot(document.getElementById('root')!).render(<Landing language={language} />);
