import { ConversionError } from './errors.js';

// SheetJS は <script> で読み込まれ globalThis.XLSX に載る (テストでは手動で載せる)
const lib = () => globalThis.XLSX;

export function readFirstSheet(bytes) {
  let workbook;
  try {
    workbook = lib().read(bytes, { type: 'array' });
  } catch {
    throw new ConversionError('unreadableFile');
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new ConversionError('unreadableFile');
  // #N/A などのエラーセルは空欄として読まれ、その行が黙って捨てられてしまう。必ず止める。
  for (const [address, cell] of Object.entries(sheet)) {
    if (!address.startsWith('!') && cell.t === 'e') throw new ConversionError('errorCell', { cell: address });
  }
  return lib().utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
}

export function writeWorkbook(rows) {
  const XLSX = lib();
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Sheet1');
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
}
