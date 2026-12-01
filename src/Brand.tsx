import type { Language } from './types';
import './fonts.css';
import './brand.css';

const brandText = {
  ko: '금정산 웰컴 트레일',
  en: 'Geumjeongsan Welcome Trail',
  'zh-TW': '金井山 Welcome Trail',
} as const;

// Both windows show the unchanged artwork supplied by the service owner.
export function BrandEmblem() {
  return <span className="trail-brand-emblem" aria-hidden="true">
    <img src="/assets/brand/geumjeongsan-mark.webp" alt="" width="360" height="373" />
  </span>;
}

export function Logo({ lang, compact = false }: { lang: Language; compact?: boolean }) {
  return (
    <span className={compact ? 'trail-brand trail-brand-compact' : 'trail-brand'} role="img" aria-label={brandText[lang]}>
      <BrandEmblem />
      <span className="trail-brand-copy" aria-hidden="true">
        <span className="trail-brand-calligraphy">
          <img src="/assets/brand/geumjeongsan-mark.webp" alt="" width="360" height="373" />
        </span>
        <span className="trail-brand-romanization" lang="en">GEUMJEONGSAN</span>
        <span className="trail-brand-subtitle" lang="en">Welcome Trail</span>
      </span>
    </span>
  );
}

export function WelcomePackageArtwork({ className }: { className: string }) {
  return <img
    className={className}
    src="/assets/brand/welcome-package.webp"
    alt="Geumjeongsan Welcome Package. Tea, Walk, Connect."
    lang="en"
    width="500"
    height="466"
  />;
}
