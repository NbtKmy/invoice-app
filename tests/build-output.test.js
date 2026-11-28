import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOutputRows, formatDate } from '../js/build-output.js';
import { ConversionError } from '../js/errors.js';
import { cells } from './helpers.js';

const parsed = {
  invoiceNumber: 5001,
  shippingTotal: 1230,
  total: 4730,
  warnings: [],
  items: [
    { po: '2026-100', title: 'Alpha', quantity: 1, price: 1000 },
    { po: 'UZH50123', title: 'Beta', quantity: 2, price: 2000 },
    { po: '', title: 'Gamma', quantity: 1, price: 500 },
  ],
};
const opts = { date: '2026-09-18', fundCode: 'FUND-1', vendorAccount: 'ACC-1' };

// 期待値はコードと別の方法で求める: 1900-01-01 = 1 (Excel の 1900 年うるう年バグ込みで 1900-03-01 以降は +1)
const EXPECTED_SERIAL = Math.round((Date.UTC(2026, 8, 18) - Date.UTC(1900, 0, 1)) / 86400000) + 2;

test('formatDate は m/d/yyyy 書式の Excel 日付セルにする (提供元テンプレートに合わせる)', () => {
  assert.deepEqual(formatDate('2026-09-18'), { t: 'n', v: EXPECTED_SERIAL, z: 'm/d/yyyy;@' });
});

test('formatDate は実在しない日付と空文字を拒否する', () => {
  for (const bad of ['2026-02-30', '']) {
    assert.throws(() => formatDate(bad), (e) => e instanceof ConversionError && e.code === 'badDate');
  }
});

test('行数と全行 26 列', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.equal(rows.length, 7);
  for (const row of rows) assert.equal(row.length, 26);
});

test('固定ヘッダ行 2 つ', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.equal(rows[0][0], 'HINV');
  assert.equal(rows[0][3], 'Total amount');
  assert.equal(rows[0][25], 'VAT code');
  assert.equal(rows[2][0], 'HIL');
  assert.equal(rows[2][7], 'Title');
  assert.equal(rows[2][21], 'Fund and percent');
  assert.equal(rows[2][24], null);
  assert.equal(rows[2][25], null);
});

test('請求書行', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.deepEqual(rows[1], cells({
    0: 'INV', 1: 5001, 2: { t: 'n', v: EXPECTED_SERIAL, z: 'm/d/yyyy;@' }, 3: 4730, 4: 'JPY', 5: 'ACC-1', 6: 'ACCOUNTINGDEPARTMENT',
    8: 'False', 9: 1230, 15: 'False', 16: 'False', 17: 'False', 18: 'Paid', 23: 'False', 24: 'False', 25: 'JPY',
  }));
});

test('REGULAR 明細行', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.deepEqual(rows[3], cells({
    0: 'IL', 1: 'REGULAR', 2: 1, 3: 'POL-UZB-2026-100', 7: 'Alpha', 8: 1000, 10: 1, 11: 'PRINTBOOK', 21: 'FUND-1',
  }));
});

test('UZH50 はそのまま、行番号は連番', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.equal(rows[4][3], 'UZH50123');
  assert.equal(rows[4][2], 2);
  assert.equal(rows[4][10], 2);
});

test('注文番号なしは POL-UZB-nan', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.equal(rows[5][3], 'POL-UZB-nan');
});

test('SHIPMENT 行は最終番号 + 1', () => {
  const { rows } = buildOutputRows(parsed, opts);
  assert.deepEqual(rows[6], cells({ 0: 'IL', 1: 'SHIPMENT', 2: 4, 8: 1230, 21: 'FUND-1' }));
});

test('送料 0 でも SHIPMENT 行を出す', () => {
  const { rows } = buildOutputRows({ ...parsed, shippingTotal: 0 }, opts);
  assert.equal(rows.at(-1)[1], 'SHIPMENT');
  assert.equal(rows.at(-1)[8], 0);
});

test('注文番号なしの一覧を返す', () => {
  const { missingPo } = buildOutputRows(parsed, opts);
  assert.deepEqual(missingPo, [{ lineNumber: 3, title: 'Gamma' }]);
});

test('年を補った行・年不明の行の一覧を返す', () => {
  const p = { ...parsed, items: [
    { po: '2026-13', title: 'A', quantity: 1, price: 100, yearFill: 'filled' },
    { po: '14', title: 'B', quantity: 1, price: 100, yearFill: 'unknown' },
    { po: '2024-99', title: 'C', quantity: 1, price: 100, yearFill: null },
  ] };
  assert.deepEqual(buildOutputRows(p, opts).yearFilled, [
    { lineNumber: 1, po: 'POL-UZB-2026-13', title: 'A', known: true },
    { lineNumber: 2, po: 'POL-UZB-14', title: 'B', known: false },
  ]);
});
