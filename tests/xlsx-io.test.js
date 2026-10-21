import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFirstSheet, writeWorkbook } from '../js/xlsx-io.js';
import { convertInvoice } from '../js/convert.js';
import { ConversionError } from '../js/errors.js';

globalThis.XLSX = createRequire(import.meta.url)('../vendor/xlsx.full.min.js');

test('書いて読むと元の値に戻る', () => {
  const out = readFirstSheet(writeWorkbook([
    ['HINV', 'x'],
    ['INV', 5001, '18/09/2026', 4730.5, null, 'False'],
  ]));
  assert.deepEqual(out[1].slice(0, 6), ['INV', 5001, '18/09/2026', 4730.5, null, 'False']);
});

test('シート名は Sheet1', () => {
  const wb = globalThis.XLSX.read(writeWorkbook([['a']]), { type: 'array' });
  assert.equal(wb.SheetNames[0], 'Sheet1');
});

test('日本語と全角スペースが壊れない', () => {
  const text = '日本語 タイトル　　　終わり';
  assert.equal(readFirstSheet(writeWorkbook([[text]]))[0][0], text);
});

test('壊れた zip は unreadableFile', () => {
  assert.throws(
    () => readFirstSheet(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])),
    (e) => e instanceof ConversionError && e.code === 'unreadableFile',
  );
});

test('テキストファイルはクラッシュせず missingColumn になる', () => {
  const rows = readFirstSheet(new TextEncoder().encode('hello'));
  assert.throws(
    () => convertInvoice(rows, { date: '2026-09-18', fundCode: 'F', vendorAccount: 'A' }),
    (e) => e instanceof ConversionError && e.code === 'missingColumn',
  );
});

test('価格などにエクセルのエラーセル (#N/A) があると errorCell (セル番地つき)', () => {
  const XLSX = globalThis.XLSX;
  const ws = XLSX.utils.aoa_to_sheet([['伝票番号', '価格'], [5001, 1000], [5001, 0]]);
  ws.B3 = { t: 'e', v: 0x2a, w: '#N/A' };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.throws(
    () => readFirstSheet(bytes),
    (e) => e instanceof ConversionError && e.code === 'errorCell' && e.params.cell === 'B3',
  );
});
