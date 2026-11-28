import { ConversionError } from './errors.js';

const INVOICE_HEADER = [
  'HINV', 'Invoice Number', 'Date', 'Total amount', 'Currency', 'Vendor Account', 'Payment method',
  'Note', 'Use Pro Rata', 'Shipment amount', 'Overhead amount', 'Insurance amount', 'Discount amount',
  'VAT Percentage', 'VAT Amount', 'Inclusive', 'Expended From Fund', 'PrePaid', 'Payment status',
  'Voucher number', 'Voucher date', 'Voucher Amount', 'Invoice Reference Number',
  'VAT In Invoice Line Level', 'Report TAX', 'VAT code',
];

const LINE_HEADER = [
  'HIL', 'Line type', 'Line Number', 'PO Line', 'Vendor Ref Number', 'ISSN', 'ISBN', 'Title', 'Price',
  'Price Note', 'Quantity', 'Reporting Code', 'Secondary Reporting Code', 'Tertiary Reporting Code',
  'Fourth Reporting Code', 'Fifth Reporting Code', 'VAT code', 'Start subs date', 'End subs date',
  'Additional Info', 'Note', 'Fund and percent', 'Fund and percent', 'VAT Amount', null, null,
];

const WIDTH = 26;
const FUND_COLUMN = 21;

const emptyRow = () => Array(WIDTH).fill(null);

const DAY_MS = 86400000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30); // Excel 日付シリアル 0 の日 (1900 年うるう年バグ込み)

// 提供元 (Alma) のテンプレートと同じく、請求日は m/d/yyyy 書式の Excel 日付セルにする。
// 文字列にしないので、読む側のロケール (dd/mm か mm/dd か) で日と月が入れ替わらない。
// シリアル値は UTC で自前計算する (JS の Date を SheetJS に渡すと実行環境のタイムゾーンで 1 日ずれうる)。
export function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (match) {
    const [y, m, d] = match.slice(1).map(Number);
    const time = Date.UTC(y, m - 1, d);
    const date = new Date(time);
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) {
      return { t: 'n', v: (time - EXCEL_EPOCH) / DAY_MS, z: 'm/d/yyyy;@' };
    }
  }
  throw new ConversionError('badDate');
}

export function buildOutputRows(parsed, { date, fundCode, vendorAccount }) {
  const invoiceRow = emptyRow();
  Object.assign(invoiceRow, {
    0: 'INV', 1: parsed.invoiceNumber, 2: formatDate(date), 3: parsed.total, 4: 'JPY', 5: vendorAccount,
    6: 'ACCOUNTINGDEPARTMENT', 8: 'False', 9: parsed.shippingTotal, 15: 'False', 16: 'False', 17: 'False',
    18: 'Paid', 23: 'False', 24: 'False', 25: 'JPY',
  });

  const rows = [[...INVOICE_HEADER], invoiceRow, [...LINE_HEADER]];
  const missingPo = [];
  const yearFilled = []; // 年を補った (または年が分からなかった) 行。過去年の注文が混じっていないか人が確かめる

  parsed.items.forEach((item, index) => {
    const lineNumber = index + 1;
    const hasPo = item.po !== '';
    if (!hasPo) missingPo.push({ lineNumber, title: item.title });

    const po = !hasPo ? 'POL-UZB-nan' : item.po.includes('UZH50') ? item.po : `POL-UZB-${item.po}`;
    if (item.yearFill === 'filled' || item.yearFill === 'unknown') {
      yearFilled.push({ lineNumber, po, title: item.title, known: item.yearFill === 'filled' });
    }
    const row = emptyRow();
    Object.assign(row, {
      0: 'IL', 1: 'REGULAR', 2: lineNumber, 3: po, 7: item.title, 8: item.price, 10: item.quantity,
      11: 'PRINTBOOK', [FUND_COLUMN]: fundCode,
    });
    rows.push(row);
  });

  const shipmentRow = emptyRow();
  Object.assign(shipmentRow, {
    0: 'IL', 1: 'SHIPMENT', 2: parsed.items.length + 1, 8: parsed.shippingTotal, [FUND_COLUMN]: fundCode,
  });
  rows.push(shipmentRow);

  return { rows, missingPo, yearFilled };
}
