# Isseido インボイス → ALMA 変換 / Isseido invoice → ALMA converter

書店 (Isseido) のインボイス (Excel または CSV) を、ALMA に登録できる Excel (`result.xlsx`) に変換する Web ページです。

## 使い方

1. インボイスのファイル (Excel (.xlsx) か CSV (.csv)) を選ぶ (または点線の枠にドロップする)。
2. 請求日、ファンドコード、ベンダーアカウントを入力する。ファンドコードとベンダーアカウントは、このブラウザに記憶されます (次回から入力不要)。共有のパソコンでは、使い終わったら「保存した入力を消す」を押してください。
3. 「変換する」を押し、「result.xlsx をダウンロード」を押す。

ページに「注文番号がない本」の一覧が出たら、ダウンロードした Excel で `POL-UZB-nan` となっている行を探し、正しい注文番号 (スタンディングオーダー等) を手で入力してください。

インボイスに「2026-」のような年だけの行があり、その下の注文番号が数字だけの場合は、年を補って `POL-UZB-2026-123456` のように出力します。補った行は「注文番号の年を補った本」として一覧に出るので、過去の年の注文が混じっていないか確認し、違っていればダウンロードした Excel で直してください。

画面右上のボタンで日本語 / English を切り替えられます。

## ファイルは外に送られません

変換はすべてあなたのブラウザの中で行われます。インボイスのファイルも、入力した内容も、どのサーバにも送信されません。確かめたい場合は、ブラウザの開発者ツール (F12) の「ネットワーク」タブを開いたまま変換してみてください。ページを開いた後、新しい通信は増えません。

## For colleagues (English)

1. Choose the invoice file (Excel .xlsx or CSV .csv) or drop it on the dashed box.
2. Enter the invoice date, the fund code and the vendor account. The fund code and vendor account are remembered in this browser. On a shared computer, press "Clear saved entries" when you are done.
3. Press "Convert", then "Download result.xlsx".

If the page lists books without an order number, find the rows showing `POL-UZB-nan` in the downloaded Excel and type in the correct order numbers by hand.

If the invoice has a row with only a year (such as `2026-`) and the order numbers below it are digits only, the year is added (e.g. `POL-UZB-2026-123456`). These books are listed on the page; check that no orders from earlier years are mixed in, and correct any wrong ones in the downloaded Excel.

The file is processed only inside your browser and is never sent to any server. You can check this in the browser's developer tools (Network tab): no new requests appear after the page has loaded.

## 開発者向け

- テスト: `npm test` (Node 20 以上。npm の依存パッケージはありません)
- ローカルで開く: `uv run python -m http.server 8000` → http://localhost:8000
- 仕様と計画: `docs/superpowers/specs/` と `docs/superpowers/plans/`
- `vendor/xlsx.full.min.js` は SheetJS 0.18.5 (Apache-2.0)。実行時に CDN は使いません。
