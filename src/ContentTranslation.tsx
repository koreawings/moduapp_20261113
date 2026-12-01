import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Languages } from 'lucide-react';
import { ApiError, api } from './api';
import type { Language } from './types';

const copy = {
  ko: { translate: '한국어로 번역', original: '원문 보기', translating: '번역 중…', translated: '자동 번역', unavailable: '번역을 잠시 사용할 수 없어요. 나중에 다시 시도해 주세요.', failed: '번역하지 못했어요. 다시 시도해 주세요.', denied: '이 내용을 번역할 수 없어요. 내용을 다시 확인해 주세요.', signIn: '번역하려면 로그인해 주세요.' },
  en: { translate: 'Translate to English', original: 'Show original', translating: 'Translating…', translated: 'Machine translation', unavailable: 'Translation is temporarily unavailable. Please try again later.', failed: 'Could not translate. Please try again.', denied: 'This content is no longer available for translation. Refresh to check.', signIn: 'Sign in to translate.' },
  'zh-TW': { translate: '翻譯成繁體中文', original: '顯示原文', translating: '翻譯中…', translated: '機器翻譯', unavailable: '暫時無法使用翻譯，請稍後再試。', failed: '無法翻譯，請再試一次。', denied: '無法翻譯此內容，請重新整理確認。', signIn: '請登入後使用翻譯。' },
} as const;
const consentCopy = {
  ko: { body: '이 내용을 Google에 보내 번역합니다.', accept: '번역하기', cancel: '취소' },
  en: { body: 'This content will be sent to Google for translation.', accept: 'Translate', cancel: 'Cancel' },
  'zh-TW': { body: '將把此內容傳送至 Google 進行翻譯。', accept: '翻譯', cancel: '取消' },
} as const;
const acceptedScopes = new Set<string>();

/** Original content stays intact. Only the server-authorized content ID is sent. */
export function ContentTranslation({ targetType, targetId, lang, sourceKey, consentScope = 'guest', children }: {
  targetType: 'post' | 'comment' | 'message'; targetId: string; lang: Language; sourceKey: string; consentScope?: string; children: ReactNode;
}) {
  const labels = copy[lang];
  const identity = JSON.stringify([targetType, targetId, lang, sourceKey, consentScope]);
  const [result, setResult] = useState<{ identity: string; text: string; provider?: string } | null>(null);
  const translated = result?.identity === identity ? result.text : '';
  const [showTranslation, setShowTranslation] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    request.current?.abort();
    setResult(null); setShowTranslation(false); setBusy(false); setError(''); setNeedsConsent(false);
    return () => request.current?.abort();
  }, [identity]);

  async function toggle(accept = false) {
    if (showTranslation) { setShowTranslation(false); return; }
    if (busy) return;
    const controller = new AbortController();
    request.current?.abort(); request.current = controller;
    setBusy(true); setError('');
    try {
      const status = await api<{ available: boolean; provider?: string }>('/translation/status', { signal: controller.signal });
      if (!status.available) { setError(labels.unavailable); return; }
      if (status.provider?.toLowerCase().includes('google') && !acceptedScopes.has(consentScope)) {
        if (!accept) { setNeedsConsent(true); return; }
        acceptedScopes.add(consentScope);
      }
      setNeedsConsent(false);
      const result = await api<{ text: string; provider?: string }>('/translations', {
        method: 'POST', body: { targetType, targetId, targetLanguage: lang }, signal: controller.signal,
      });
      if (!result.text?.trim()) throw new Error('Empty translation');
      if (!controller.signal.aborted) { setResult({ identity, text: result.text, provider: result.provider ?? status.provider }); setShowTranslation(true); }
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure instanceof ApiError && failure.status === 401 ? labels.signIn
        : failure instanceof ApiError && [403, 404].includes(failure.status) ? labels.denied
        : failure instanceof ApiError && failure.status === 503 ? labels.unavailable : labels.failed);
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  return <div className="content-translation">
    {showTranslation && translated ? <div className="translated-content" lang={lang}><p className="user-content">{translated}</p><small>{result?.provider?.toLowerCase().includes('google') ? <a href="https://cloud.google.com/translate" target="_blank" rel="noopener noreferrer">{lang === 'ko' ? 'Google Translate · 자동번역' : lang === 'en' ? 'Machine translated by Google Translate' : 'Google Translate・機器翻譯'}</a> : labels.translated}</small></div> : children}
    <button type="button" className="translation-toggle" onClick={() => void toggle()} disabled={busy || needsConsent} aria-pressed={showTranslation && Boolean(translated)}>
      <Languages size={15} aria-hidden="true" />{busy ? labels.translating : showTranslation && translated ? labels.original : labels.translate}
    </button>
    {needsConsent && <div className="translation-consent"><p>{consentCopy[lang].body}</p><div><button type="button" className="button button-outline button-small" onClick={() => void toggle(true)} disabled={busy}>{consentCopy[lang].accept}</button><button type="button" className="button button-ghost button-small" onClick={() => setNeedsConsent(false)} disabled={busy}>{consentCopy[lang].cancel}</button></div></div>}
    {error && <p className="translation-error" role="status">{error}</p>}
  </div>;
}
