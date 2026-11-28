import { ConversionError } from './errors.js';

// SheetJS は <script> で読み込まれ globalThis.XLSX に載る (テストでは手動で載せる)
const lib = () => globalThis.XLSX;

// CSV の文字コード: UTF-8 として正しく読めなければ Shift_JIS (書店はどちらで送ってくるか分からない)
export function decodeText(bytes) {
  const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const body = hasBom ? bytes.subarray(3) : bytes;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    return new TextDecoder('shift_jis').decode(body);
  }
}

// xlsx は zip なので先頭が "PK"、旧形式 .xls は D0 CF 11 E0。それ以外は CSV として読む (拡張子は見ない)
const isExcel = (bytes) => (bytes[0] === 0x50 && bytes[1] === 0x4b)
  || (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0);

export function readFirstSheet(bytes) {
  let workbook;
  try {
    // CSV は raw: true で全セル文字列。"2026-345" などが日付や数値に化けないように
    workbook = isExcel(bytes)
      ? lib().read(bytes, { type: 'array' })
      : lib().read(decodeText(bytes), { type: 'string', raw: true });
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
