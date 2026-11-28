import { ConversionError } from './errors.js';
import { parseInvoice } from './parse-invoice.js';
import { buildOutputRows } from './build-output.js';

const REQUIRED_FIELDS = ['date', 'fundCode', 'vendorAccount'];

export function convertInvoice(sheetRows, opts) {
  const trimmed = {};
  for (const field of REQUIRED_FIELDS) {
    trimmed[field] = String(opts[field] ?? '').trim();
    if (trimmed[field] === '') throw new ConversionError('missingInput', { field });
  }

  const parsed = parseInvoice(sheetRows);
  const { rows, missingPo, yearFilled } = buildOutputRows(parsed, trimmed);

  return {
    rows,
    summary: { bookCount: parsed.items.length, total: parsed.total, shipment: parsed.shippingTotal },
    warnings: [
      ...parsed.warnings,
      ...missingPo.map((m) => ({ type: 'missingPo', ...m })),
      ...yearFilled.map((y) => ({ type: 'yearFilled', ...y })),
    ],
  };
}
