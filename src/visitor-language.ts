import type { Language } from './types';

export const LANGUAGE_KEY = 'kj-trail.language';

export function languageFromSearch(search: string): Language | null {
  const language = new URLSearchParams(search).get('lang');
  return language === 'ko' || language === 'en' || language === 'zh-TW' ? language : null;
}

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

export function resolveLanguagePreference(search: string, locales: readonly string[], storage?: Pick<Storage, 'getItem' | 'setItem'>): Language {
  const requested = languageFromSearch(search);
  let saved: string | null = null;
  try { saved = storage?.getItem(LANGUAGE_KEY) ?? null; } catch { /* Storage is optional. */ }
  const language = requested ?? chooseLanguage(saved, locales);
  if (requested) {
    try { storage?.setItem(LANGUAGE_KEY, requested); } catch { /* Keep URL selection even without storage. */ }
  }
  return language;
}

export function browserLanguage(): Language {
  let storage: Storage | undefined;
  try { storage = window.localStorage; } catch { /* Private browsing may deny storage. */ }
  return resolveLanguagePreference(window.location.search, navigator.languages?.length ? navigator.languages : [navigator.language], storage);
}
