import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLang, messages, t } from '../js/i18n.js';
import { ERROR_CODES } from '../js/errors.js';

test('detectLang はブラウザ言語から決める', () => {
  assert.equal(detectLang('ja-JP', null), 'ja');
  assert.equal(detectLang('en-US', null), 'en');
  assert.equal(detectLang('fr', null), 'en');
  assert.equal(detectLang(undefined, null), 'en');
});

test('detectLang は保存値を優先し、不正な保存値は無視する', () => {
  assert.equal(detectLang('en-US', 'ja'), 'ja');
  assert.equal(detectLang('ja', 'xx'), 'ja');
});

test('辞書の ja と en のキーが同じ', () => {
  assert.deepEqual(Object.keys(messages.ja).sort(), Object.keys(messages.en).sort());
});

test('全エラーコードに両言語の文言がある', () => {
  for (const code of ERROR_CODES) {
    assert.ok(messages.ja[`error.${code}`], `ja error.${code}`);
    assert.ok(messages.en[`error.${code}`], `en error.${code}`);
  }
});

test('t はパラメータを埋め込む', () => {
  assert.ok(t('en', 'error.missingColumn', { column: '価格' }).includes('価格'));
  assert.ok(t('ja', 'result.missingPoItem', { line: 114, title: 'Alpha' }).includes('114'));
});

test('存在しないキーは例外', () => {
  assert.throws(() => t('ja', 'no.such.key'));
});
