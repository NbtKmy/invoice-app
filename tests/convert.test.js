import test from 'node:test';
import assert from 'node:assert/strict';
import { convertInvoice } from '../js/convert.js';
import { ConversionError } from '../js/errors.js';
import { SP3, sheet } from './helpers.js';

const opts = { date: '2026-09-18', fundCode: 'FUND-1', vendorAccount: 'ACC-1' };

const invoice = () => sheet(
  [5001, '2026-100', 'Alpha' + SP3 + 'アルファ', 1, 1000],
  [5001, 'UZH50123', 'Beta', 2, 2000],
  [5001, null, 'Gamma', 1, 500],
  [5001, null, 'Postage/Packing', null, 1000],
  [5001, null, 'Tax and Duties', null, 200],
  [5001, null, 'Bank charges', null, 30],
);

test('要約と警告', () => {
  const result = convertInvoice(invoice(), opts);
  assert.deepEqual(result.summary, { bookCount: 3, total: 4730, shipment: 1230 });
  assert.deepEqual(result.warnings, [{ type: 'missingPo', lineNumber: 3, title: 'Gamma' }]);
  assert.equal(result.rows.length, 7);
});

test('ファンドコードとアカウントの前後空白を除く', () => {
  const { rows } = convertInvoice(invoice(), { ...opts, fundCode: ' FUND-1 ', vendorAccount: ' ACC-1 ' });
  assert.equal(rows[3][21], 'FUND-1');
  assert.equal(rows[1][5], 'ACC-1');
});

test('空白だけの入力は未入力扱い', () => {
  assert.throws(
    () => convertInvoice(invoice(), { ...opts, vendorAccount: '   ' }),
    (e) => e instanceof ConversionError && e.code === 'missingInput' && e.params.field === 'vendorAccount',
  );
  assert.throws(
    () => convertInvoice(invoice(), { ...opts, date: '' }),
    (e) => e instanceof ConversionError && e.code === 'missingInput' && e.params.field === 'date',
  );
});

test('解析の警告を引き継ぐ', () => {
  const rows = sheet(
    [5001, '2026-1', 'Alpha', 1, 1000],
    [5002, '2026-2', 'Beta', 1, 2000],
  );
  const { warnings } = convertInvoice(rows, opts);
  assert.deepEqual(warnings[0], { type: 'multipleInvoiceNumbers', values: [5001, 5002] });
});

test('年補完は警告に出る', () => {
  const result = convertInvoice(sheet([5001, '2026-', null, null, null], [5001, '13', 'A', 1, 100]), opts);
  assert.deepEqual(result.warnings, [{ type: 'yearFilled', lineNumber: 1, po: 'POL-UZB-2026-13', title: 'A', known: true }]);
});
