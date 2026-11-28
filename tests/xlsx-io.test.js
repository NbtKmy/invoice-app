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

test('請求日セルは m/d/yyyy の日付として書かれる (タイムゾーンでずれない)', () => {
  const rows = convertInvoice(
    [['伝票番号', 'オーダー№', '商品名', '数量', '価格'], [5001, '2026-100', 'Alpha', 1, 1000]],
    { date: '2026-09-18', fundCode: 'F', vendorAccount: 'A' },
  ).rows;
  const cell = globalThis.XLSX.read(writeWorkbook(rows), { type: 'array', cellNF: true }).Sheets.Sheet1.C2;
  assert.equal(cell.t, 'n');
  assert.match(cell.z, /^m\/d\/yyyy/);
  assert.equal(cell.w, '9/18/2026');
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

const SJIS_HEADER = [ // 「伝票番号,オーダー№,商品名,数量,価格」の Shift_JIS
  0x93, 0x60, 0x95, 0x5b, 0x94, 0xd4, 0x8d, 0x86, 0x2c, 0x83, 0x49, 0x81, 0x5b, 0x83, 0x5f, 0x81, 0x5b, 0x87, 0x82, 0x2c,
  0x8f, 0xa4, 0x95, 0x69, 0x96, 0xbc, 0x2c, 0x90, 0x94, 0x97, 0xca, 0x2c, 0x89, 0xbf, 0x8a, 0x69,
];
const utf8 = (s) => new TextEncoder().encode(s);
const concat = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));
const HEADER_LINE = '伝票番号,オーダー№,商品名,数量,価格';

test('Shift_JIS の CSV を読める', () => {
  const rows = readFirstSheet(concat(SJIS_HEADER, utf8('\r\n5001,2026-1,Alpha,1,1000\r\n')));
  assert.deepEqual(rows[0], ['伝票番号', 'オーダー№', '商品名', '数量', '価格']);
  assert.deepEqual(rows[1], ['5001', '2026-1', 'Alpha', '1', '1000']);
});

test('UTF-8 BOM 付き CSV を読める', () => {
  const rows = readFirstSheet(concat([0xef, 0xbb, 0xbf], utf8(HEADER_LINE + '\n5001,2026-1,Alpha,1,1000\n')));
  assert.equal(rows[0][0], '伝票番号');
});

test('CSV の注文番号は日付に化けない、引用符のカンマは保つ、CRLF は残らない', () => {
  const rows = readFirstSheet(utf8(HEADER_LINE + '\r\n5001,2026-345,"Alpha, Beta",1,"8,500"\r\n'));
  assert.deepEqual(rows[1], ['5001', '2026-345', 'Alpha, Beta', '1', '8,500']);
});

test('CSV から変換まで通る (年行と数字だけの番号)', () => {
  const rows = readFirstSheet(utf8(HEADER_LINE + '\n5001,2026-,,,\n5001,345,Alpha,1,"8,500"\n'));
  const result = convertInvoice(rows, { date: '2026-09-18', fundCode: 'F', vendorAccount: 'A' });
  assert.equal(result.rows[3][3], 'POL-UZB-2026-345');
  assert.equal(result.rows[3][8], 8500);
  assert.equal(result.rows[1][1], 5001);
});

test('旧形式の .xls も読める', () => {
  const XLSX = globalThis.XLSX;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['伝票番号', '価格'], [5001, 1000]]), 'Sheet1');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'biff8' }));
  assert.deepEqual(readFirstSheet(bytes), [['伝票番号', '価格'], [5001, 1000]]);
});
