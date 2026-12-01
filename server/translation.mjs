const endpoint = 'https://translation.googleapis.com/language/translate/v2';
export class TranslationError extends Error {
  constructor(code, status = 503) { super(code); this.code = code; this.status = status; }
}

// No source text, credentials, or upstream error bodies are logged or persisted.
export function createGoogleTranslator({ apiKey, fetchImpl = fetch, now = Date.now, dailyCharacters = 100000 } = {}) {
  if (!apiKey?.trim()) return null;
  if (!Number.isSafeInteger(dailyCharacters) || dailyCharacters < 1 || dailyCharacters > 1000000) throw new Error('Invalid translation character limit.');
  let day = '';
  let used = 0;
  let active = 0;
  return {
    provider: 'Google Cloud Translation',
    async translate(text, targetLanguage) {
      if (!['ko', 'en', 'zh-TW'].includes(targetLanguage) || typeof text !== 'string' || !text.trim() || text.length > 8200) throw new TranslationError('translation_invalid', 400);
      const today = new Date(now()).toISOString().slice(0, 10);
      if (today !== day) { day = today; used = 0; }
      const length = [...text].length;
      if (used + length > dailyCharacters || active >= 4) throw new TranslationError('translation_limit', 429);
      used += length; // Failed requests may still be billed upstream; do not refund locally.
      active += 1;
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey.trim() },
          body: JSON.stringify({ q: [text], target: targetLanguage, format: 'text', model: 'nmt' }),
        });
        if (!response.ok) throw new TranslationError(response.status === 429 ? 'translation_limit' : 'translation_unavailable', response.status === 429 ? 429 : 503);
        const data = await response.json();
        const result = data?.data?.translations?.[0];
        if (typeof result?.translatedText !== 'string' || !result.translatedText.trim() || result.translatedText.length > 40000) throw new TranslationError('translation_unavailable');
        return { text: result.translatedText, targetLanguage,
          sourceLanguage: typeof result.detectedSourceLanguage === 'string' ? result.detectedSourceLanguage.slice(0, 20) : undefined,
          provider: 'Google Cloud Translation' };
      } catch (error) {
        if (error instanceof TranslationError) throw error;
        throw new TranslationError('translation_unavailable');
      } finally { active -= 1; }
    },
  };
}
