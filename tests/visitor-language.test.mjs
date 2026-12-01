import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseLanguage, LANGUAGE_KEY, resolveLanguagePreference } from '../src/visitor-language.ts';

test('a saved language selection takes priority over browser languages', () => {
  assert.equal(chooseLanguage('ko', ['en-US']), 'ko');
  assert.equal(chooseLanguage('zh-TW', ['ko-KR']), 'zh-TW');
});

test('landing and shared-link selection are remembered for later visits without a query', () => {
  const values = new Map([[LANGUAGE_KEY, 'ko']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  for (const language of ['en', 'zh-TW', 'ko']) {
    assert.equal(resolveLanguagePreference(`?lang=${language}`, ['ko-KR'], storage), language);
    assert.equal(resolveLanguagePreference('', ['ko-KR'], storage), language);
    assert.equal(values.get(LANGUAGE_KEY), language);
  }
});

test('URL language remains usable when browser storage is blocked', () => {
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(resolveLanguagePreference('?lang=zh-TW', ['ko-KR'], storage), 'zh-TW');
  assert.equal(resolveLanguagePreference('?lang=invalid', ['en-US'], storage), 'en');
});

test('first-time visitors receive the first supported language, with English as fallback', () => {
  assert.equal(chooseLanguage(null, ['ja-JP', 'zh-Hant-HK', 'en-GB']), 'zh-TW');
  assert.equal(chooseLanguage(null, ['en-GB', 'ko-KR']), 'en');
  assert.equal(chooseLanguage(null, ['ko-KR']), 'ko');
  assert.equal(chooseLanguage('bad-value', ['zh-CN']), 'en');
  assert.equal(chooseLanguage(null, []), 'en');
});
