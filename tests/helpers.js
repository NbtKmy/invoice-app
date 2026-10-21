export const HEADER = ['伝票番号', 'オーダー№', '商品名', '数量', '価格'];

// 全角スペース 3 個 (ローマ字タイトルと日本語タイトルの区切り)
export const SP3 = '　　　';

export const sheet = (...bodyRows) => [HEADER, ...bodyRows];

// 出力 Excel の 26 列行。overrides は { 列位置: 値 }
export const cells = (overrides) => {
  const row = Array(26).fill(null);
  for (const [index, value] of Object.entries(overrides)) row[Number(index)] = value;
  return row;
};
