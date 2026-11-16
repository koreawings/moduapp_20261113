import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseLanguage } from '../src/visitor-language.ts';

test('a saved language selection takes priority over browser languages', () => {
  assert.equal(chooseLanguage('ko', ['en-US']), 'ko');
  assert.equal(chooseLanguage('zh-TW', ['ko-KR']), 'zh-TW');
});

test('first-time visitors receive the first supported language, with English as fallback', () => {
  assert.equal(chooseLanguage(null, ['ja-JP', 'zh-Hant-HK', 'en-GB']), 'zh-TW');
  assert.equal(chooseLanguage(null, ['en-GB', 'ko-KR']), 'en');
  assert.equal(chooseLanguage(null, ['ko-KR']), 'ko');
  assert.equal(chooseLanguage('bad-value', ['zh-CN']), 'en');
  assert.equal(chooseLanguage(null, []), 'en');
});
