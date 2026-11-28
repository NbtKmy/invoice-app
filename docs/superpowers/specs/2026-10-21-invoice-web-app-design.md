# 設計書: Isseido インボイス → ALMA 変換 Webアプリ

作成日 2026-10-21 / 状態: ドラフト (承認待ち)
文体: ユーザー承認の上、原始人口調で記述。

## 1. 目的 (なぜ作る)

- 現状: 書店 (Isseido) のインボイス Excel を、ノートブック `IsseidoInvoiceToALMA.ipynb` で変換し、図書館システム (ALMA) 登録用 Excel を作る。Python 実行できるの 作者のみ。
- 目的: コード書けない同僚が、Web サイトにインボイス Excel を上げるだけで、登録用 Excel を得る。
- 成功基準: 同僚がサイト開く → `invoice.xlsx` 相当をアップ → 日付等を入れる → `result.xlsx` 相当が出る。

## 2. ゴール / 非ゴール / アンチゴール

ゴール
- 静的サイト (GitHub Pages) で公開。サーバ処理なし。
- 変換はすべてブラウザ内。ファイルを外部へ送らない。
- コード知識ゼロの人が説明なしで使える。UI は日本語 + 英語 (切替ボタン)。

非ゴール
- ページ上での結果編集、プレビュー表 (A案で決定済。修正は DL した Excel で図書館員が手作業)。
- Isseido 以外のベンダー対応。CSV 入力 (旧ノートブックの名残。やらない)。
- ALMA への直接アップロード。ログイン。履歴保存。

アンチゴール (技術的に動いても失敗)
- インボイスのデータが 1 バイトでもネットワークに出る。
- 入力が想定と違う時、黙って壊れた Excel を出す (必ず日本語エラーで止める)。
- 同僚がターミナル・npm・Python を触る必要がある。

## 3. 制約・決定事項

ユーザー決定
- 画面 = 1 ページ。入力 → 変換 → 要約 + ダウンロード (A案)。
- 作り方: ブラウザ内 JavaScript で書き直し (Pyodide 不使用)。
- 注文番号なしは `POL-UZB-nan` のまま出力。同僚が見つけて手で直す。
- 注文番号に `UZH50` を含むものは、そのまま採用 (`POL-UZB-` 付けない)。
- 明細の行番号は連番にする (旧: 送料等の行ぶん飛んでた)。
- 公開リポジトリ。本物のベンダーアカウントはコードに入れない。入力欄 (初期値 空欄) にして、ブラウザ内に記憶。
- `.gitignore` 済: `*.xlsx` `*.csv` `*.ipynb` uv 関連 (`pyproject.toml` `uv.lock` `.python-version` `src/`) Mac 不要ファイル。実データと Python 環境は公開しない。

ビルダー判断 (ユーザー未決。レビュー時に確認)
- 請求日は日付ピッカー (必須・初期値なし)。出力は `m/d/yyyy;@` 書式の Excel 日付セル (例: 表示 `9/18/2026`)。提供元 (Alma) のテンプレート `InvoiceFromExcelTemplatenew.xls` に合わせる。当初は `result.xlsx` に合わせた文字列 `dd/mm/yyyy` だったが、2026-11-28 に変更。
- ファンドコードとベンダーアカウントは `localStorage` に記憶 (try/catch で囲む。使えなくても動く)。
- 注文番号の前後空白 (全角含む) は除去する。旧版は `2026-900001` + 全角スペース 残ってた (バグ扱い)。
- 必須項目: インボイス Excel・請求日・ファンドコード・ベンダーアカウントの 4 つ全部。空なら「変換する」を押せず、足りない項目を日本語で表示 (ベンダーアカウント空欄のまま ALMA 用 Excel を出さない)。
- セルの型 (実サンプルで確認済): `伝票番号` = 数値、出力も数値。`オーダー№` = 文字列 (例 `2026-900002`)。数量・価格 = 数値。注文番号が数値セルで来た場合は文字列化し、末尾 `.0` を付けない。
- 言語切替: 画面右上に「日本語 / English」ボタン。初期言語はブラウザ設定 (`navigator.language` が `ja` 始まりなら日本語、他は英語)。選択は `localStorage` に記憶。画面の文言・警告・エラーはすべて 1 つの辞書 (ja / en) に集約し、新しい言語を足す時は辞書を足すだけにする。出力 Excel の中身 (列名・固定値) は言語で変えない。
- 技術: ビルド不要の素の HTML/CSS/ES モジュール。xlsx 読み書きライブラリはリポジトリに同梱 (CDN から実行時に読まない)。ページに `Content-Security-Policy` を付け `connect-src 'none'` で外部通信を技術的に禁止。
- GitHub Pages は `main` ブランチのルートまたは `/docs` から配信 (現在ローカルは `master`。ビルダーが整える)。

## 4. 画面

1 ページ。上から:
1. タイトル + 注記「ファイルはこのブラウザ内だけで処理されます。外部には送信されません。」
2. インボイス Excel (選択 / ドロップ)
3. 請求日 (日付ピッカー)
4. ファンドコード (テキスト。例 `XX-XXX-XXX-000.0`)
5. ベンダーアカウント (テキスト。初期値 空欄。記憶)
6. 「変換する」ボタン (必須項目が空なら押せない or 理由表示)
7. 結果 (変換後): 本の点数、合計金額、送料等の合計 / `POL-UZB-nan` が 1 件以上なら警告 + 一覧 (明細行番号 + タイトル) / 「result.xlsx をダウンロード」ボタン
8. エラー時: 何が悪いかを表示言語で (例 日本語「必要な列『価格』が見つかりません」/ English "Required column 価格 (price) was not found"). 画面右上に言語切替 (日本語 / English)。
9. ページ末尾に「保存した入力を消す」ボタン。記憶したファンドコードとベンダーアカウントを消し、入力欄も空にする (共有 PC 対策。言語設定は残す)。

## 5. 変換仕様 (正)

入力: .xlsx の最初のシート。1 行目 = ヘッダ。列名は前後空白を除いて照合: `伝票番号` `オーダー№` `商品名` `数量` `価格`。どれか無ければエラー。

手順
1. `価格` が空の行を捨てる (商品名の 2 行目継続行などが消える)。残り 0 行ならエラー。
2. 商品名を整形: 正規表現 `\s{3,}.+` を空文字に置換 (全角スペース含む 3 個以上の空白以降を削除 = 日本語名を落とす)。空白 3 個未満の行は日本語が残る (既知。そのまま)。
3. 伝票番号 = 残った最初の行の `伝票番号`。残り行に別の値あれば警告。
4. 送料等 = 整形後の商品名が `Postage/Packing` `Tax and Duties` `Bank charges` のいずれかの行。価格を合計 → `postage`。この行は REGULAR 明細に出さない。
5. `summe` = 残った全行の価格合計 (送料等 含む)。
6. 注文番号 → PO Line: 前後空白除去。空 → `POL-UZB-nan`。`UZH50` を含む → そのまま。他 → `POL-UZB-` + 値。
7. 明細行番号: 送料等を除いた本の行に 1 から連番。送料行 = 本の最終番号 + 1。

出力: .xlsx、シート名 `Sheet1`、ヘッダ行なし、全行 26 列 (以下、0 始まりの列位置)。

行 A (固定ヘッダ 1): `HINV, Invoice Number, Date, Total amount, Currency, Vendor Account, Payment method, Note, Use Pro Rata, Shipment amount, Overhead amount, Insurance amount, Discount amount, VAT Percentage, VAT Amount, Inclusive, Expended From Fund, PrePaid, Payment status, Voucher number, Voucher date, Voucher Amount, Invoice Reference Number, VAT In Invoice Line Level, Report TAX, VAT code`

行 B (請求書): 位置 0 `INV` / 1 伝票番号 / 2 請求日 (文字列) / 3 summe (数値) / 4 `JPY` / 5 ベンダーアカウント入力値 / 6 `ACCOUNTINGDEPARTMENT` / 7 空 / 8 `False` (文字列) / 9 postage (数値) / 10-14 空 / 15 `False` / 16 `False` / 17 `False` / 18 `Paid` / 19-22 空 / 23 `False` / 24 `False` / 25 `JPY`。`False` は文字列。

行 C (固定ヘッダ 2): `HIL, Line type, Line Number, PO Line, Vendor Ref Number, ISSN, ISBN, Title, Price, Price Note, Quantity, Reporting Code, Secondary Reporting Code, Tertiary Reporting Code, Fourth Reporting Code, Fifth Reporting Code, VAT code, Start subs date, End subs date, Additional Info, Note, Fund and percent, Fund and percent, VAT Amount` + 空 2 列 (計 26)

REGULAR 明細 (本 1 冊につき 1 行): 0 `IL` / 1 `REGULAR` / 2 行番号 / 3 PO Line / 7 整形後タイトル / 8 価格 (数値) / 10 数量 (数値) / 11 `PRINTBOOK` / 21 ファンドコード / 他 空

SHIPMENT 行 (最後に 1 行): 0 `IL` / 1 `SHIPMENT` / 2 本の最終行番号 + 1 / 8 postage (数値) / 21 ファンドコード / 他 空。postage が 0 でも出す。

## 6. 検証 (ビルダーへ)

- 手元に実サンプル `/Users/nobu/invoice_app/invoice.xlsx` と `/Users/nobu/invoice_app/result.xlsx` あり (git 管理外・公開禁止。ビルダーは読んでよい。比較スクリプトは git 管理外に置く)。旧ロジックの参照実装 `IsseidoInvoiceToALMA.ipynb` も同フォルダ (git 管理外)。新実装の出力が、意図した 2 差分 (連番、注文番号の末尾空白除去) を除き `result.xlsx` と全セル一致すること。期待値 (伝票番号・合計・送料・行数・`POL-UZB-nan` 件数) は `result.xlsx` 自身から読む。実データの値は公開リポジトリの文書に書かない。
- 公開リポジトリに入れる自動テストは、架空データのみで作った小さな fixture を使う (実データ・実在の書名を載せない)。`UZH50` 分岐、`POL-UZB-nan`、送料等 3 種、継続行、列欠落エラーを含める。
- 「外部通信なし」の確認: ブラウザの開発者ツール Network で、変換中に新規リクエストが出ないこと。

## 7. ビルダーに任せる部分

ライブラリ選定 (xlsx 読み書き可・ブラウザ内完結・ライセンス確認)、CSS・見た目の細部、ファイル構成、テスト方式、README (同僚向け使い方 1 ページ + 公開手順)、デプロイ設定。旧 ipynb の挙動と本書が食い違う時は本書が正。
