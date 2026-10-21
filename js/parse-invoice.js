import { ConversionError } from './errors.js';

const COLUMNS = {
  invoice: '伝票番号',
  po: 'オーダー№',
  title: '商品名',
  quantity: '数量',
  price: '価格',
};

const SHIPMENT_NAMES = new Set(['Postage/Packing', 'Tax and Duties', 'Bank charges']);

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

  sheetRows.slice(1).forEach((cellsInRow, index) => {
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

    if (SHIPMENT_NAMES.has(title)) {
      shippingTotal += price;
      return;
    }

    const rawQuantity = cellsInRow[col.quantity];
    if (!isBlank(rawQuantity) && !Number.isFinite(toNumber(rawQuantity))) {
      throw new ConversionError('badQuantity', { row: index + 2 });
    }
    const quantity = isBlank(rawQuantity) ? null : toNumber(rawQuantity);
    const po = isBlank(cellsInRow[col.po]) ? '' : String(cellsInRow[col.po]).trim();
    items.push({ po, title, quantity, price });
  });

  if (!sawPricedRow) throw new ConversionError('noPricedRows');
  if (invoiceNumbers.length === 0) throw new ConversionError('missingInvoiceNumber');

  const warnings = invoiceNumbers.length > 1 ? [{ type: 'multipleInvoiceNumbers', values: invoiceNumbers }] : [];
  return { invoiceNumber: invoiceNumbers[0], items, shippingTotal, total, warnings };
}
