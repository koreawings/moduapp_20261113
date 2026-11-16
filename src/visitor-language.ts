import type { Language } from './types';

export function chooseLanguage(saved: string | null, locales: readonly string[]): Language {
  if (saved === 'ko' || saved === 'en' || saved === 'zh-TW') return saved;

  for (const locale of locales) {
    const value = locale.toLowerCase();
    if (value === 'ko' || value.startsWith('ko-')) return 'ko';
    if (value === 'en' || value.startsWith('en-')) return 'en';
    if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(value)) return 'zh-TW';
  }

  return 'en';
}
