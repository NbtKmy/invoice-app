export const messages = {
  ja: {
    title: 'Isseido インボイス → ALMA 変換',
    privacy: 'ファイルはこのブラウザの中だけで処理されます。外部のサーバには送信されません。',
    file: '1. インボイスの Excel ファイル',
    fileHint: 'クリックして選ぶか、ここにドロップ (.xlsx)',
    fileNone: 'ファイルが選択されていません',
    date: '2. 請求日',
    fund: '3. ファンドコード',
    vendor: '4. ベンダーアカウント',
    convert: '変換する',
    download: 'result.xlsx をダウンロード',
    langToggle: 'English',
    forget: '保存した入力を消す',
    'field.file': 'インボイスのファイル',
    'field.date': '請求日',
    'field.fundCode': 'ファンドコード',
    'field.vendorAccount': 'ベンダーアカウント',
    'result.summary': '変換が完了しました: 本 {count} 点 / 合計 {total} 円 / 送料等 {shipment} 円',
    'result.missingPoHeader': '注文番号がない本が {n} 件あります (POL-UZB-nan)。ダウンロード後の Excel で注文番号を探して入力してください。',
    'result.missingPoItem': '{line} 行目: {title}',
    'warn.multipleInvoiceNumbers': '伝票番号が複数あります ({values})。最初の番号を使いました。ファイルを確認してください。',
    'hint.missing': '未入力の項目: {field}',
    'error.unreadableFile': 'ファイルを読み込めませんでした。壊れていないか、Excel (.xlsx) ファイルか確認して、ファイルを選び直してください。',
    'error.missingColumn': '必要な列「{column}」が見つかりません。インボイスのファイルで間違いないか確認してください。',
    'error.noPricedRows': '価格が入っている行がありません。ファイルの中身を確認してください。',
    'error.badNumber': '{row} 行目の価格が数字ではありません。',
    'error.badDate': '請求日が正しくありません。',
    'error.missingInput': '「{field}」を入力してください。',
    'error.errorCell': 'セル {cell} が Excel のエラー (#N/A など) になっています。数式を直してから、もう一度お試しください。',
    'error.missingInvoiceNumber': '伝票番号が見つかりません。「伝票番号」列に値が入っているか確認してください。',
    'error.badQuantity': '{row} 行目の数量が数字ではありません。',
    'error.unexpected': '予期しないエラーが起きました。ファイルを確認して、もう一度お試しください。',
  },
  en: {
    title: 'Isseido invoice → ALMA converter',
    privacy: 'Your file is processed only inside this browser. It is never sent to any server.',
    file: '1. Invoice Excel file',
    fileHint: 'Click to choose, or drop a file here (.xlsx)',
    fileNone: 'No file selected',
    date: '2. Invoice date',
    fund: '3. Fund code',
    vendor: '4. Vendor account',
    convert: 'Convert',
    download: 'Download result.xlsx',
    langToggle: '日本語',
    forget: 'Clear saved entries',
    'field.file': 'the invoice file',
    'field.date': 'the invoice date',
    'field.fundCode': 'the fund code',
    'field.vendorAccount': 'the vendor account',
    'result.summary': 'Done: {count} books / total {total} JPY / shipping etc. {shipment} JPY',
    'result.missingPoHeader': '{n} book(s) have no order number (POL-UZB-nan). After downloading, look up the order numbers and enter them in Excel.',
    'result.missingPoItem': 'Line {line}: {title}',
    'warn.multipleInvoiceNumbers': 'The file contains several invoice numbers ({values}). The first one was used. Please check the file.',
    'hint.missing': 'Still needed: {field}',
    'error.unreadableFile': 'The file could not be read. Please check that it is an intact Excel (.xlsx) file, and choose it again.',
    'error.missingColumn': 'Required column "{column}" was not found. Is this the right invoice file?',
    'error.noPricedRows': 'No rows with a price were found. Please check the contents of the file.',
    'error.badNumber': 'The price in row {row} is not a number.',
    'error.badDate': 'The invoice date is not valid.',
    'error.missingInput': 'Please fill in {field}.',
    'error.errorCell': 'Cell {cell} contains an Excel error (such as #N/A). Please fix the formula and try again.',
    'error.missingInvoiceNumber': 'No invoice number was found. Please check that the invoice number column has values.',
    'error.badQuantity': 'The quantity in row {row} is not a number.',
    'error.unexpected': 'An unexpected error occurred. Please check the file and try again.',
  },
};

export function t(lang, key, params = {}) {
  const template = messages[lang]?.[key];
  if (template === undefined) throw new Error(`Missing message: ${lang}/${key}`);
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

export function detectLang(navigatorLanguage, stored) {
  if (stored === 'ja' || stored === 'en') return stored;
  return /^ja/i.test(navigatorLanguage ?? '') ? 'ja' : 'en';
}
