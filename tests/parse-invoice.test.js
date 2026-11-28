import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInvoice } from '../js/parse-invoice.js';
import { ConversionError } from '../js/errors.js';
import { HEADER, SP3, sheet } from './helpers.js';

const row = (inv, po, title, qty, price) => [inv, po, title, qty, price];

test('日本語名を落とす', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha' + SP3 + 'アルファ', 1, 1000),
    row(5001, '2026-2', 'Beta 　ベータ', 1, 2000),
  ));
  assert.equal(parsed.items[0].title, 'Alpha');
  assert.equal(parsed.items[1].title, 'Beta 　ベータ');
});

test('価格が空の行は捨てる', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha', 1, 1000),
    row(5001, null, '　　アルファ継続行', null, null),
  ));
  assert.equal(parsed.items.length, 1);
});

test('送料等を分ける', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha', 1, 1000),
    row(5001, '2026-2', 'Beta', 1, 2000),
    row(5001, null, 'Postage/Packing' + SP3 + '送料', null, 1000),
    row(5001, null, 'Tax and Duties', null, 200),
    row(5001, null, 'Bank charges', null, 30),
  ));
  assert.equal(parsed.shippingTotal, 1230);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.total, 4230);
});

test('伝票番号は最初の行', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha', 1, 1000),
    row(5001, '2026-2', 'Beta', 1, 2000),
  ));
  assert.equal(parsed.invoiceNumber, 5001);
  assert.deepEqual(parsed.warnings, []);
});

test('伝票番号が混在したら警告', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha', 1, 1000),
    row(5002, '2026-2', 'Beta', 1, 2000),
  ));
  assert.deepEqual(parsed.warnings, [{ type: 'multipleInvoiceNumbers', values: [5001, 5002] }]);
});

test('列名の前後空白を無視', () => {
  const header = HEADER.map((h) => ` ${h} `);
  const parsed = parseInvoice([header, row(5001, '2026-1', 'Alpha', 1, 1000)]);
  assert.equal(parsed.items.length, 1);
});

test('列が無いとエラー', () => {
  const header = HEADER.filter((h) => h !== '価格');
  assert.throws(
    () => parseInvoice([header, [5001, '2026-1', 'Alpha', 1]]),
    (e) => e instanceof ConversionError && e.code === 'missingColumn' && e.params.column === '価格',
  );
});

test('価格のある行が無いと noPricedRows', () => {
  assert.throws(
    () => parseInvoice(sheet(row(5001, null, 'Thank you', null, null))),
    (e) => e instanceof ConversionError && e.code === 'noPricedRows',
  );
});

test('注文番号の正規化', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-900001　', 'Alpha', 1, 1000),
    row(5001, 12345, 'Beta', 1, 1000),
    row(5001, null, 'Gamma', 1, 1000),
  ));
  assert.deepEqual(parsed.items.map((i) => i.po), ['2026-900001', '12345', '']);
});

test('テキストの数字を数値にする', () => {
  const parsed = parseInvoice(sheet(row(5001, '2026-1', 'Alpha', '1', '8,500')));
  assert.equal(parsed.items[0].price, 8500);
  assert.equal(parsed.items[0].quantity, 1);
});

test('数字でない価格は行番号つきエラー', () => {
  assert.throws(
    () => parseInvoice(sheet(
      row(5001, '2026-1', 'Alpha', 1, 1000),
      row(5001, '2026-2', 'Beta', 1, 2000),
      row(5001, '2026-3', 'Gamma', 1, 'abc'),
    )),
    (e) => e instanceof ConversionError && e.code === 'badNumber' && e.params.row === 4,
  );
});

test('数量が空なら null', () => {
  const parsed = parseInvoice(sheet(row(5001, '2026-1', 'Alpha', '', 1000)));
  assert.equal(parsed.items[0].quantity, null);
});

test('数量が数字でない本の行はエラー (行番号つき)', () => {
  assert.throws(
    () => parseInvoice(sheet(
      row(5001, '2026-1', 'Alpha', 1, 1000),
      row(5001, '2026-2', 'Beta', 'two', 2000),
    )),
    (e) => e instanceof ConversionError && e.code === 'badQuantity' && e.params.row === 3,
  );
});

test('先頭行の伝票番号が空でも、次の行の番号を使い警告しない', () => {
  const parsed = parseInvoice(sheet(
    row(null, '2026-1', 'Alpha', 1, 1000),
    row(5001, '2026-2', 'Beta', 1, 2000),
    row('', '2026-3', 'Gamma', 1, 500),
  ));
  assert.equal(parsed.invoiceNumber, 5001);
  assert.deepEqual(parsed.warnings, []);
});

test('伝票番号がどの行にも無いと missingInvoiceNumber', () => {
  assert.throws(
    () => parseInvoice(sheet(row(null, '2026-1', 'Alpha', 1, 1000), row('', '2026-2', 'Beta', 1, 2000))),
    (e) => e instanceof ConversionError && e.code === 'missingInvoiceNumber',
  );
});

test('送料等の名前は大小文字を問わず、Bank clearance も含む', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2026-1', 'Alpha', 1, 1000),
    row(5001, null, 'tax and duties', null, 200),
    row(5001, null, 'Bank Clearance', null, 30),
    row(5001, null, ' BANK CHARGES ', null, 5),
  ));
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.shippingTotal, 235);
});

test('年行の年を数字だけの番号に補う。年行が変われば更新', () => {
  const parsed = parseInvoice(sheet(
    row(5001, '2025-', null, null, null),
    row(5001, '11', 'A', 1, 100),
    row(5001, 12, 'B', 1, 100), // xlsx の数値セル
    row(5001, '2026-', null, null, null),
    row(5001, '13', 'C', 1, 100),
    row(5001, '2024-99', 'D', 1, 100), // 完全形はそのまま
  ));
  assert.deepEqual(parsed.items.map((i) => [i.po, i.yearFill]), [
    ['2025-11', 'filled'], ['2025-12', 'filled'], ['2026-13', 'filled'], ['2024-99', null],
  ]);
});

test('年行より前の数字だけ番号は補わず unknown', () => {
  const parsed = parseInvoice(sheet(row(5001, '11', 'A', 1, 100)));
  assert.deepEqual([parsed.items[0].po, parsed.items[0].yearFill], ['11', 'unknown']);
});

test('価格入りの年行は年を拾い、本としては注文番号なし', () => {
  const parsed = parseInvoice(sheet(row(5001, '2026-', 'A', 1, 100), row(5001, '13', 'B', 1, 100)));
  assert.deepEqual(parsed.items.map((i) => i.po), ['', '2026-13']);
});

test('全角数字の年行・注文番号も半角にして補う', () => {
  const parsed = parseInvoice(sheet(row(5001, '２０２６－', null, null, null), row(5001, '１３', 'A', 1, 100)));
  assert.deepEqual([parsed.items[0].po, parsed.items[0].yearFill], ['2026-13', 'filled']);
});
