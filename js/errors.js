export const ERROR_CODES = [
  'unreadableFile',
  'missingColumn',
  'noPricedRows',
  'badNumber',
  'badDate',
  'missingInput',
  'errorCell',
  'missingInvoiceNumber',
  'badQuantity',
];

export class ConversionError extends Error {
  constructor(code, params = {}) {
    super(code);
    this.name = 'ConversionError';
    this.code = code;
    this.params = params;
  }
}
