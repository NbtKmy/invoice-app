import { ConversionError } from './errors.js';

const COLUMNS = {
  invoice: '伝票番号',
  po: 'オーダー№',
  title: '商品名',
  quantity: '数量',
  price: '価格',
};

// 書店の表記は揺れる (Tax and Duties / tax and duties、Bank charges / Bank clearance)。小文字で比べる
const SHIPMENT_NAMES = new Set(['postage/packing', 'tax and duties', 'bank charges', 'bank clearance']);

// 「2026-」だけの行 = 以降の注文番号の年。書店は繰り返しの年を省略して数字だけ書く
const YEAR_ROW = /^(\d{4})-$/;
const DIGITS_ONLY = /^\d+$/;

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';

// 数値、または "8,500" のような数字のテキスト。それ以外は NaN。
const toNumber = (value) => (typeof value === 'number' ? value : Number(String(value).replace(/,/g, '')));

const toInvoiceNumber = (value) => {
  const n = toNumber(value);
  return Number.isFinite(n) ? n : value;
};

export function parseInvoice(sheetRows) {
  const header = (sheetRows[0] ?? []).map((h) => (h === null || h === undefined ? '' : String(h).trim()));
  const col = {};
  for (const [key, name] of Object.entries(COLUMNS)) {
    col[key] = header.indexOf(name);
    if (col[key] === -1) throw new ConversionError('missingColumn', { column: name });
  }

  const items = [];
  const invoiceNumbers = [];
  let shippingTotal = 0;
  let total = 0;
  let sawPricedRow = false;
  let year = null;

  sheetRows.slice(1).forEach((cellsInRow, index) => {
    // 年行は価格が空なので、価格で捨てる前に年を拾う
    // NFKC: 全角の「２０２６－」「３４５」も半角にしてから判定する (しないと年を補えず黙って素通りする)
    let po = isBlank(cellsInRow[col.po]) ? '' : String(cellsInRow[col.po]).normalize('NFKC').trim();
    const yearMatch = YEAR_ROW.exec(po);
    if (yearMatch) {
      year = yearMatch[1];
      po = '';
    }

    const rawPrice = cellsInRow[col.price];
    if (isBlank(rawPrice)) return;

    const price = toNumber(rawPrice);
    if (!Number.isFinite(price)) throw new ConversionError('badNumber', { row: index + 2 });

    sawPricedRow = true;
    if (!isBlank(cellsInRow[col.invoice])) {
      const invoiceNumber = toInvoiceNumber(cellsInRow[col.invoice]);
      if (!invoiceNumbers.includes(invoiceNumber)) invoiceNumbers.push(invoiceNumber);
    }

    const title = String(cellsInRow[col.title] ?? '').replace(/\s{3,}.+/, '').trim();
    total += price;

    if (SHIPMENT_NAMES.has(title.toLowerCase())) {
      shippingTotal += price;
      return;
    }

    const rawQuantity = cellsInRow[col.quantity];
    if (!isBlank(rawQuantity) && !Number.isFinite(toNumber(rawQuantity))) {
      throw new ConversionError('badQuantity', { row: index + 2 });
    }
    const quantity = isBlank(rawQuantity) ? null : toNumber(rawQuantity);
    let yearFill = null;
    if (DIGITS_ONLY.test(po)) {
      yearFill = year ? 'filled' : 'unknown'; // 年が分からなければ推測で付けない
      if (year) po = `${year}-${po}`;
    }
    items.push({ po, title, quantity, price, yearFill });
  });

  if (!sawPricedRow) throw new ConversionError('noPricedRows');
  if (invoiceNumbers.length === 0) throw new ConversionError('missingInvoiceNumber');

  const warnings = invoiceNumbers.length > 1 ? [{ type: 'multipleInvoiceNumbers', values: invoiceNumbers }] : [];
  return { invoiceNumber: invoiceNumbers[0], items, shippingTotal, total, warnings };
}
