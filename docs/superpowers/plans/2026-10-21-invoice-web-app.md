# Isseido インボイス → ALMA 変換 Webアプリ 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** インボイス Excel をブラウザ内だけで ALMA 登録用 Excel に変換する静的サイトを作り、GitHub Pages で公開できる状態にする。

**Architecture:** 変換ロジックは DOM に触れない純粋な ES モジュール (`js/`)。Node 標準のテストランナーで TDD。xlsx の読み書きは SheetJS をリポジトリに同梱 (`vendor/`)。UI (`index.html` + `js/app.js`) は薄い配線だけ。ビルド工程なし。

**Tech Stack:** 素の HTML / CSS / ES modules、SheetJS 0.18.5 (Apache-2.0, 同梱)、テストは `node --test` (Node 24 確認済、npm 依存なし)。

**Spec:** `docs/superpowers/specs/2026-10-21-invoice-web-app-design.md` (旧ロジックの参照実装: ローカルの `IsseidoInvoiceToALMA.ipynb`、git 管理外。食い違ったら spec が正)

## Global Constraints

- 外部通信ゼロ。ファイルは 1 バイトも送らない。`index.html` に CSP `connect-src 'none'`。実行時に CDN から何も読まない (SheetJS は `vendor/` に同梱)。
- 公開リポジトリ。本物のベンダーアカウント・実データ (`*.xlsx` `*.csv`)・実在の書名・伝票番号・金額を、コード・テスト・文書・コミットに入れない。テストの fixture は架空データのみ。
- `.gitignore` 済み (触らない。例外: Task 4 で `tests/local/` を追加): `*.xlsx` `*.csv` `*.ipynb` `pyproject.toml` `uv.lock` `.python-version` `src/` `.venv/` `CLAUDE.md` Mac ファイル `.superpowers/`。
- 出力 Excel: シート名 `Sheet1`、ヘッダ行なし、全行 26 列。`False` は文字列。通貨 `JPY`、支払方法 `ACCOUNTINGDEPARTMENT`、状態 `Paid`、`PRINTBOOK`。請求日は文字列 `dd/mm/yyyy`。
- 送料等の商品名 (整形後に完全一致): `Postage/Packing` `Tax and Duties` `Bank charges`。
- PO Line: 前後空白 (全角含む) 除去 → 空なら `POL-UZB-nan` / `UZH50` を含むならそのまま / 他は `POL-UZB-` + 値。明細の行番号は 1 からの連番、SHIPMENT 行 = 最終番号 + 1。
- 必須入力: インボイス Excel・請求日・ファンドコード・ベンダーアカウント (全部)。ベンダーアカウントは初期値空欄。ファンドコード・ベンダーアカウント・言語は `localStorage` に記憶 (使えなくても動く)。
- UI は日本語 / English 切替。初期言語は `navigator.language` が `ja` 始まりなら日本語、他は英語。文言は全て `js/i18n.js` の辞書 1 か所。Excel の中身は言語で変えない。
- git: ブランチ名 `main`。タスクごとにコミット。コミットメッセージ末尾に、ハーネスが指示する `Co-Authored-By` 行を付ける。push はしない (ユーザーが行う)。
- ツール: ローカル静的サーバは `uv run python -m http.server 8000` (プロジェクト指示: Python 実行は uv)。

## Review Focus

spec が暗に求めるが、どのタスクの本線テストにも入っていない失敗パターン。各行のテストは担当タスクに入れてある。

1. 壊れた・違う種類のファイルを上げる (途中で切れた zip、テキストファイル) → クラッシュせず日本語/英語の理由が出る。(Task 3)
2. 価格がテキストの数字 (`"8,500"`) / 数字でない文字 → 前者は数値扱い、後者は行番号つきエラー。(Task 1)
3. 変換後にファイル・日付・コードを変えたまま古い結果の DL ボタンが残る → 入力変更で結果とエラーを消す。(Task 6 手動確認)
4. `localStorage` が使えない (プライベートウィンドウ等) → 例外を出さず、記憶なしで動く。(Task 5)
5. ファンドコード・ベンダーアカウントの前後空白 → 除去して出力 (空白だけは未入力扱い)。(Task 2)

---

## ファイル構成

```
index.html              画面 (CSP メタ付き)
css/style.css
js/errors.js            ConversionError, ERROR_CODES
js/parse-invoice.js     parseInvoice: 読み取った行 → 整形済みデータ
js/build-output.js      formatDate, buildOutputRows: 整形済み → 出力 26 列行
js/convert.js           convertInvoice: 上 2 つを合成 + 入力検証 + 要約/警告
js/xlsx-io.js           readFirstSheet / writeWorkbook (SheetJS を globalThis.XLSX から使う)
js/i18n.js              辞書 (ja/en), t(), detectLang()
js/storage.js           例外を握りつぶす localStorage ラッパ
js/app.js               DOM 配線
vendor/xlsx.full.min.js + vendor/README.md (版・出典・ライセンス)
tests/*.test.js, tests/helpers.js
tests/local/golden.test.js   (git 管理外。実サンプルとの全セル比較)
package.json            {"type":"module", scripts.test}
README.md               同僚向け使い方 + 公開手順
```

---

### Task 1: エラー型とインボイス解析 (`parseInvoice`)

**Files:**
- Create: `package.json`, `js/errors.js`, `js/parse-invoice.js`, `tests/helpers.js`, `tests/parse-invoice.test.js`

**Interfaces:**
- Produces:
  - `js/errors.js`: `ERROR_CODES = ['unreadableFile','missingColumn','noPricedRows','badNumber','badDate','missingInput']`; `class ConversionError extends Error { code: string; params: object; constructor(code, params = {}) }`
  - `js/parse-invoice.js`: `parseInvoice(sheetRows: unknown[][]): { invoiceNumber: number|string, items: {po: string, title: string, quantity: number|null, price: number}[], shippingTotal: number, total: number, warnings: {type:'multipleInvoiceNumbers', values:(number|string)[]}[] }`
    - `items` は送料等を含まない。`total` = 価格のある全行 (送料等込み) の合計。`po` は前後空白除去済み、無ければ `''`。
  - `tests/helpers.js`: `HEADER`, `SP3` (全角スペース 3 個), `sheet(...bodyRows)` (= `[HEADER, ...bodyRows]`), `cells(overrides: {[index]: value}): (string|number|null)[]` (26 要素 null 埋め + 上書き)

- [ ] **Step 1: 初回準備**: `git branch -M main`。`package.json` を作る (`"private": true, "type": "module", "scripts": {"test": "node --test \"tests/**/*.test.js\""}`)。`tests/helpers.js` を Interfaces どおり作る (`HEADER = ['伝票番号','オーダー№','商品名','数量','価格']`)。

- [ ] **Step 2: 失敗するテストを書く** (`tests/parse-invoice.test.js`、`node:test` + `node:assert/strict`)。各テスト名と主張:
  - `日本語名を落とす`: 商品名 `'Alpha'+SP3+'アルファ'` → `title === 'Alpha'`。`'Beta 　ベータ'` (空白 2 個) → そのまま残る。
  - `価格が空の行は捨てる`: 価格 `null` の継続行 (商品名だけ) を挟んでも `items.length` に数えない。
  - `送料等を分ける`: `Postage/Packing` 1000, `Tax and Duties` 200, `Bank charges` 30 + 本 2 冊 (1000, 2000) → `shippingTotal === 1230`、`items.length === 2`、`total === 4230`。送料等の商品名にも `SP3+日本語` が付いていても一致する。
  - `伝票番号は最初の行`: `invoiceNumber === 5001`。別の値 (5002) の行が混ざる → `warnings` に `{type:'multipleInvoiceNumbers', values:[5001,5002]}`。
  - `列名の前後空白を無視`: ヘッダ `' 価格 '` でも動く。
  - `列が無いとエラー`: `価格` 列なし → `ConversionError`、`code === 'missingColumn'`、`params.column === '価格'`。
  - `価格のある行が 0 → noPricedRows`。
  - `注文番号の正規化`: `'2026-900001　'` → `po === '2026-900001'`、数値セル `12345` → `'12345'` (`.0` なし)、`null` → `''`。
  - `テキストの数字を数値に`: 価格 `'8,500'` → `8500`。
  - `数字でない価格はエラー`: 価格 `'abc'` が シート 4 行目 (ヘッダ = 1 行目) → `code === 'badNumber'`、`params.row === 4`。
  - `数量が数字でなければ null`: 数量 `''` → `quantity === null`。

- [ ] **Step 3: 実行して失敗を確認**: `npm test` → モジュールが無くて FAIL。

- [ ] **Step 4: 実装** `parseInvoice` と `errors.js`。要点: 列は trim 後の名前で位置を探す。価格が `null`/空白のみの行は除外、それ以外は `Number(String(v).replace(/,/g,''))` が有限でなければ `badNumber` (row = 配列 index + 1)。整形は正規表現 `/\s{3,}.+/` を `''` に置換 (JS の `\s` は全角空白を含む) してから trim。送料等は整形後に集合一致。

- [ ] **Step 5: 実行して合格を確認**: `npm test` → 全 PASS。

- [ ] **Step 6: コミット**: `git add package.json js tests && git commit` (メッセージ例 `feat: parse invoice rows`)。最初のコミットなので `.gitignore` と spec・この plan も一緒に `git add` する。

---

### Task 2: 出力行の組み立てと変換の合成

**Files:**
- Create: `js/build-output.js`, `js/convert.js`, `tests/build-output.test.js`, `tests/convert.test.js`

**Interfaces:**
- Consumes: Task 1 の `parseInvoice`, `ConversionError`, `tests/helpers.js`
- Produces:
  - `formatDate(iso: string): string` — `'2026-09-18'` → `'18/09/2026'`。形式不正・実在しない日付 → `ConversionError('badDate')`。
  - `buildOutputRows(parsed, opts: {date: string /* iso */, fundCode: string, vendorAccount: string}): { rows: (string|number|null)[][], missingPo: {lineNumber: number, title: string}[] }` — opts は呼び出し側で trim 済みとして扱う。
  - `convertInvoice(sheetRows: unknown[][], opts: {date: string, fundCode: string, vendorAccount: string}): { rows, summary: {bookCount: number, total: number, shipment: number}, warnings: ({type:'multipleInvoiceNumbers', values:(number|string)[]} | {type:'missingPo', lineNumber:number, title:string})[] }` — opts の各値を trim、空なら `ConversionError('missingInput', {field})` (`field` は `'date'|'fundCode'|'vendorAccount'`、この順で検査)、その後 `parseInvoice` → `buildOutputRows`。

- [ ] **Step 1: 失敗するテストを書く** (`tests/build-output.test.js`)。fixture:
  ```js
  const parsed = { invoiceNumber: 5001, shippingTotal: 1230, total: 4730, warnings: [],
    items: [ {po:'2026-100',  title:'Alpha', quantity:1, price:1000},
             {po:'UZH50123',  title:'Beta',  quantity:2, price:2000},
             {po:'',          title:'Gamma', quantity:1, price:500} ] };
  const opts = { date:'2026-09-18', fundCode:'FUND-1', vendorAccount:'ACC-1' };
  ```
  - `formatDate`: `'2026-09-18'` → `'18/09/2026'`、`'2026-02-30'` と `''` → `badDate`。
  - `rows.length === 7`; 全行 `length === 26`。
  - `rows[0]`: `[0]==='HINV'`, `[3]==='Total amount'`, `[25]==='VAT code'`。`rows[2]`: `[0]==='HIL'`, `[7]==='Title'`, `[21]==='Fund and percent'`, `[24]===null`, `[25]===null`。(spec §5 の行 A / 行 C を定数で持つ)
  - `rows[1]` toEqual `cells({0:'INV',1:5001,2:'18/09/2026',3:4730,4:'JPY',5:'ACC-1',6:'ACCOUNTINGDEPARTMENT',8:'False',9:1230,15:'False',16:'False',17:'False',18:'Paid',23:'False',24:'False',25:'JPY'})`。
  - `rows[3]` toEqual `cells({0:'IL',1:'REGULAR',2:1,3:'POL-UZB-2026-100',7:'Alpha',8:1000,10:1,11:'PRINTBOOK',21:'FUND-1'})`。`rows[4]`: `[3]==='UZH50123'` (接頭辞なし)、`[2]===2`、`[10]===2`。`rows[5]`: `[3]==='POL-UZB-nan'`。
  - `rows[6]` toEqual `cells({0:'IL',1:'SHIPMENT',2:4,8:1230,21:'FUND-1'})`。`shippingTotal: 0` でも SHIPMENT 行が出て `[8]===0`。
  - `missingPo` toEqual `[{lineNumber:3, title:'Gamma'}]`。

  (`tests/convert.test.js`、`sheet(...)` で作った小さなインボイスを通す)
  - `要約と警告`: 本 3 冊 (うち 1 冊は注文番号なし) + 送料等 → `summary` toEqual `{bookCount:3,total:4730,shipment:1230}`、`warnings` に `{type:'missingPo',lineNumber:3,title:'Gamma'}`。
  - `前後空白を除く`: `fundCode:' FUND-1 '` → 出力の `[21]==='FUND-1'`、`vendorAccount:' ACC-1 '` → `rows[1][5]==='ACC-1'`。
  - `空白だけは未入力`: `vendorAccount:'   '` → `missingInput`、`params.field === 'vendorAccount'`。`date:''` → `params.field === 'date'`。
  - `解析の警告を引き継ぐ`: 伝票番号が混在 → `warnings` に `multipleInvoiceNumbers` が入る。

- [ ] **Step 2: 実行して失敗を確認**: `npm test`
- [ ] **Step 3: `build-output.js` を実装** (signature は上のとおり。行 A / 行 C の列名配列と固定値は spec §5 から一字一句コピー)
- [ ] **Step 4: `convert.js` を実装** (`summary.bookCount = items.length`、`summary.shipment = shippingTotal`、`warnings = parse の警告 + missingPo`)
- [ ] **Step 5: 実行して合格を確認**: `npm test` → 全 PASS
- [ ] **Step 6: コミット** (`feat: build ALMA output rows`)

---

### Task 3: xlsx の読み書きと SheetJS 同梱

**Files:**
- Create: `vendor/xlsx.full.min.js`, `vendor/README.md`, `js/xlsx-io.js`, `tests/xlsx-io.test.js`

**Interfaces:**
- Consumes: `ConversionError`, `convertInvoice`
- Produces (`js/xlsx-io.js`、`globalThis.XLSX` を呼び出し時に参照):
  - `readFirstSheet(bytes: Uint8Array | ArrayBuffer): unknown[][]` — 最初のシートを `sheet_to_json(ws, {header: 1, defval: null, raw: true})` 相当で返す。ライブラリが例外を投げたら `ConversionError('unreadableFile')`。
  - `writeWorkbook(rows: (string|number|null)[][]): Uint8Array` — シート名 `Sheet1`、ヘッダなし、`null` は空セル。

- [ ] **Step 1: SheetJS を同梱**: `curl -fL -o vendor/xlsx.full.min.js https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`。`vendor/README.md` に 版 (0.18.5)・出典 URL・ライセンス (Apache-2.0)・「実行時に CDN を使わない」理由を書く。
- [ ] **Step 2: 失敗するテストを書く** (`tests/xlsx-io.test.js`)。先頭で `globalThis.XLSX = createRequire(import.meta.url)('../vendor/xlsx.full.min.js')`。
  - `往復`: `writeWorkbook([['HINV','x'],['INV',5001,'18/09/2026',4730.5,null,'False']])` → `readFirstSheet` の `[1].slice(0,6)` toEqual `['INV',5001,'18/09/2026',4730.5,null,'False']`。`XLSX.read` した結果の `SheetNames[0] === 'Sheet1'`。
  - `壊れた zip`: `new Uint8Array([0x50,0x4b,3,4,1,2,3])` → `readFirstSheet` が `ConversionError`、`code === 'unreadableFile'` を投げる。
  - `テキストファイル`: `new TextEncoder().encode('hello')` を `readFirstSheet` → `convertInvoice(rows, opts)` に通すと `code === 'missingColumn'` (CSV として読まれ、必要な列が無いため。クラッシュしない)。
  - `日本語の往復`: `'日本語 タイトル'` と `'　'` を含む文字列が壊れない。
- [ ] **Step 3: 実行して失敗を確認**
- [ ] **Step 4: 実装** (`aoa_to_sheet` → `book_append_sheet(wb, ws, 'Sheet1')` → `XLSX.write(wb, {type:'array', bookType:'xlsx'})` を `Uint8Array` に包む。読みは `XLSX.read(bytes, {type:'array'})`)
- [ ] **Step 5: 実行して合格を確認**: `npm test`
- [ ] **Step 6: コミット** (`feat: xlsx read/write with vendored SheetJS`)

---

### Task 4: 実サンプルとの全セル比較 (git 管理外)

**Files:**
- Modify: `.gitignore` (`tests/local/` を追加)
- Create: `tests/local/golden.test.js` (コミットされない)

**Interfaces:**
- Consumes: `readFirstSheet`, `convertInvoice`

- [ ] **Step 1: `.gitignore` に `tests/local/` を追加**し、`git status` に出ないことを確認。
- [ ] **Step 2: テストを書く**: リポジトリ直下の `invoice.xlsx` / `result.xlsx` が無ければ `t.skip()`。有れば:
  - 両方を `readFirstSheet`。オプションは `result.xlsx` から導出 (コードに実値を書かない): `vendorAccount = result[1][5]`、`fundCode` = 最初の `IL` 行の `[21]`、`date` = `result[1][2]` (`dd/mm/yyyy`) を iso に直した値。
  - `convertInvoice(invoice, opts).rows` を `result` と全セル比較。許す差は 2 つだけ: ① 最後の SHIPMENT 行の `[2]` は「REGULAR の最終行番号 + 1」 (result は送料等の行ぶん飛んでいる) ② `[3]` は result 側の末尾空白除去後と比較。
  - 行数一致、`summary.shipment` が `result[1][9]` に等しい、`summary.total` が `result[1][3]` に等しい。
- [ ] **Step 3: `npm test` で PASS** (差が出たら、どのセルか表示して原因を調べる。ロジック側のバグなら Task 1〜2 へ戻って直す)
- [ ] **Step 4: コミット** — `.gitignore` の変更だけ (`git status` で golden が含まれないことを確認)。

---

### Task 5: 辞書・言語判定・記憶ラッパ

**Files:**
- Create: `js/i18n.js`, `js/storage.js`, `tests/i18n.test.js`, `tests/storage.test.js`

**Interfaces:**
- Consumes: `ERROR_CODES`
- Produces:
  - `js/i18n.js`: `messages: {ja: {[key: string]: string}, en: {...}}`; `t(lang: 'ja'|'en', key: string, params?: object): string` (`{name}` を置換。キー無しは例外); `detectLang(navigatorLanguage: string|undefined, stored: string|null): 'ja'|'en'`
  - `js/storage.js`: `createStore(storage: Storage | undefined): { get(key: string): string|null, set(key: string, value: string): void }` — 例外・`undefined` は握りつぶし、`get` は `null`。
  - キー一覧 (UI と エラー表示が使う): `title` `privacy` `file` `fileHint` `date` `fund` `vendor` `convert` `download` `langToggle` `fileNone` `result.summary` (`{count}` `{total}` `{shipment}`) `result.missingPoHeader` (`{n}`) `result.missingPoItem` (`{line}` `{title}`) `warn.multipleInvoiceNumbers` (`{values}`) `field.file` `field.date` `field.fundCode` `field.vendorAccount` `error.unreadableFile` `error.missingColumn` (`{column}`) `error.noPricedRows` `error.badNumber` (`{row}`) `error.badDate` `error.missingInput` (`{field}`) `error.unexpected`

- [ ] **Step 1: 失敗するテストを書く**
  - `detectLang`: `('ja-JP', null)`→`'ja'`、`('en-US', null)`→`'en'`、`('fr', null)`→`'en'`、`(undefined, null)`→`'en'`、`('en-US','ja')`→`'ja'`、`('ja','xx')`→`'ja'` (不正な保存値は無視)。
  - `辞書の対称性`: `Object.keys(messages.ja)` と `Object.keys(messages.en)` が同じ集合。
  - `エラーコード網羅`: `ERROR_CODES` の全てに `error.<code>` が ja / en 両方にある。
  - `t`: `t('en','error.missingColumn',{column:'価格'})` が `価格` を含む。存在しないキーで例外。
  - `storage`: 正常な Map ふうスタブで往復。`get`/`set` が必ず例外を投げるスタブ、`undefined` のどちらでも例外なく (`get` → `null`)。
- [ ] **Step 2: 実行して失敗を確認**
- [ ] **Step 3: 実装**。文言は丁寧な日本語 (です・ます) と平易な English。`privacy` は spec §4-1 の注記の ja / en。`error.missingColumn` の英語は `Required column "{column}" was not found. Is this the right invoice file?` 相当。
- [ ] **Step 4: 実行して合格を確認**: `npm test`
- [ ] **Step 5: コミット** (`feat: i18n dictionary and safe storage`)

---

### Task 6: 画面 (`index.html` / `css/style.css` / `js/app.js`)

**Files:**
- Create: `index.html`, `css/style.css`, `js/app.js`

**Interfaces:**
- Consumes: `readFirstSheet`, `writeWorkbook`, `convertInvoice`, `ConversionError`, `t`, `detectLang`, `createStore`, `globalThis.XLSX` (`<script src="vendor/xlsx.full.min.js">` を `<script type="module" src="js/app.js">` より前に置く)
- DOM 契約: `#lang-toggle` / `#file` (`type=file accept=".xlsx"`) / `#date` (`type=date`) / `#fund` / `#vendor` / `#convert` / `#error` (`role=alert`) / `#result` (`hidden` 切替) 内に `#summary`, `#warnings` (`<ul>`), `#download`。`data-i18n="<key>"` を持つ要素の `textContent` を辞書で差し替える。

- [ ] **Step 1: `index.html`**: `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'">`、viewport メタ、上部にプライバシー注記、右上に言語切替、spec §4 の順に入力欄。見た目は落ち着いた高コントラスト、スマホ幅でも崩れない (横スクロールなし)。
- [ ] **Step 2: `js/app.js`** の挙動:
  - 起動時: `createStore(globalThis.localStorage)` (アクセス自体が例外でも `undefined` 扱い) から言語・ファンドコード・ベンダーアカウントを復元。`detectLang(navigator.language, 保存値)`。`<html lang>` を更新。
  - 4 項目が全部入力済みのときだけ `#convert` が押せる。足りない時は押せない理由 (どの項目か) を表示言語で近くに出す。
  - 入力 (ファイル・日付・コード・アカウント) が変わったら `#result` を隠し `#error` を空にし、保持中の出力バイトを捨てる (古い結果の DL を防ぐ)。ファンドコード・ベンダーアカウントは変更時に保存。
  - 変換: `file.arrayBuffer()` → `readFirstSheet` → `convertInvoice` → `writeWorkbook`。成功: `#summary` に `result.summary` (数字は `toLocaleString`)、`missingPo` 警告があれば `result.missingPoHeader` + 各行 `result.missingPoItem`、他の警告は `warn.*`。`ConversionError` は `error.<code>` を `params` で表示。想定外の例外は `error.unexpected` (握りつぶさず `console.error` も)。
  - DL: `Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})` → `<a download="result.xlsx">` → クリック → `URL.revokeObjectURL`。
  - 言語切替: 即座に全文言と動的表示 (要約・警告・エラー) を再描画。
- [ ] **Step 3: 起動して手動確認**: `uv run python -m http.server 8000` → `http://localhost:8000`。実行者がブラウザ操作できないなら、手順を整理してユーザーに実施を依頼する。確認項目 (すべて結果を報告する):
  1. 実サンプル `invoice.xlsx` + 任意の日付/コード/アカウント → 変換 → DL した `result.xlsx` が Task 4 のテストと同じ内容 (`npm test` は DL 物でなく関数を見ているので、DL ファイルは Excel で開いて先頭数行を目視)。
  2. `POL-UZB-nan` の警告に「行番号 + タイトル」が出る。
  3. 変換後に日付を変える → 結果と DL ボタンが消える。ファイルを差し替えても同様。
  4. 必須項目が 1 つでも空 → 変換できず、足りない項目名が出る。
  5. 関係ない xlsx / テキストファイルを上げる → 読める説明が出て、画面は壊れない。
  6. 言語切替 (日本語 ⇄ English) で全文言・エラー・警告が切り替わる。リロードで保持。
  7. プライベートウィンドウでも動く (記憶されないだけ)。
  8. 開発者ツール → Network: ページ読込後、ファイル選択・変換・DL の間に新しいリクエストが 0 件。Console で `fetch('https://example.com')` が CSP で拒否される。CSP 違反の警告が出ていない (SheetJS が止まっていない)。
- [ ] **Step 4: コミット** (`feat: single-page UI`)

---

### Task 7: README と公開準備

**Files:**
- Create/Modify: `README.md` (現在は空)

- [ ] **Step 1: `README.md`**: 日本語 + English。内容: 何をするサイトか / 使い方 3 ステップ (同僚向け・専門用語なし) / 「ファイルは外部に送信されません」と確認方法 (ネットワークタブで 0 件) / `POL-UZB-nan` が出たら Excel で手作業で探す / 開発者向け: `npm test`、`uv run python -m http.server 8000` (公開手順は書かない。ユーザーが把握済み)。
- [ ] **Step 2: 公開前チェック (結果を報告)**:
  - `git ls-files` に `*.xlsx` `*.csv` `*.ipynb` `pyproject.toml` `uv.lock` `src/` `CLAUDE.md` が含まれない。
  - 本物のベンダーアカウント・実サンプルの伝票番号・合計額・書名を `git grep` で検索して 0 件 (検索語は手元の `invoice.xlsx` / `result.xlsx` から取り、この文書には書かない)。`git log -p` でも同様に確認。
  - `npm test` 全 PASS。
- [ ] **Step 3: コミット** (`docs: README`)。push と GitHub Pages の有効化はユーザーが行う。公開 URL で Task 6 の確認項目 1・8 を再実施してもらう。

---

## セルフレビュー

- **spec カバー**: §2 ゴール(静的サイト・ブラウザ内・日英 UI → Task 6, 5) / §3 決定事項(連番・nan・UZH50・必須 4 項目・記憶・言語 → Task 1, 2, 5, 6) / §4 画面 → Task 6 / §5 変換仕様 → Task 1, 2 / §6 検証(全セル比較・架空 fixture・Network 0 件 → Task 4, 各テスト, Task 6) / §7 README・デプロイ → Task 7。
- **型の一貫性**: `parseInvoice` の戻り値 (`invoiceNumber, items, shippingTotal, total, warnings`) = `buildOutputRows` の入力 = Task 2 の fixture。`opts.date` は常に iso (`YYYY-MM-DD`)。警告の型は `convertInvoice` で統一。`ERROR_CODES` と辞書の `error.*` はテストで一致を保証。
- **既知の前提**: SheetJS 0.18.5 は `type:'array'` の書き出しで `ArrayBuffer` を返す (Node で確認済) ため `Uint8Array` に包む。テキストファイルは CSV として読まれるので `missingColumn` になる (確認済)。
