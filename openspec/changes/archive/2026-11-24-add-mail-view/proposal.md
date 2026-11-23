# Proposal

## Why

003.02 で mypage が会員登録完了メールと注文確認メールを手元の Mailpit に送るようになった。どの slot のどのアプリから、どのジョブのメールが届いたか、同じ送信が 2 通になっていないかを、dashboard の中で slot と並べて見たい（Asana「Kotlin sample プロジェクト」003.03、`/tmp/kotlin-host/mail-003-03.md`。画面案は上原の承認済み）。

あわせて、core.db を slot ごとに 1 つ共有するようにした（change share-core-db-per-slot）ことで、DB の一覧に同じファイルが 3 行出る、CLI の警告が選んだ行のアプリの api しか見ない、という 2 つの問題が残っている（その change の design.md の「危ういこと」）。画面案 `Shared.dc.html` でこれを直す。

## What Changes

- dashboard-api が 127.0.0.1:8025 の Mailpit の API を読み、メールの一覧と 1 通の詳しい内容（X-Tags・Message-ID・本文の text）を返す。ブラウザから Mailpit へは直接繋がない。読むだけで、消す・送る・既読にする、はしない。打ち切りは 1 秒
- タグから slot・アプリ・メールの種類を、種類と Message-ID からジョブの種類と対象の公開 ID を求めて返す（ジョブのキーは内部 ID で、メールからは分からないので返さない）
- GET /api/slots で Mailpit（127.0.0.1:1025・8025）の待ち受けも確かめる
- 画面に「メール」を足して 6 つにする。slot とアプリで絞る（件数つき）、件名・宛先・注文番号で絞る（`/`）、新しい順の一覧（JST）、同じ Message-ID の印、詳しい表示、Mailpit で見るのリンク、止まっているときの表示と起動のコマンドのコピー、`↑↓`、選んだものを URL の hash に残す
- ヘッダーに Mailpit の待ち受けと、メールの画面の件数を出す
- GET /api/slots の DB に、実体のパス（シンボリックリンクを解いた絶対パス）を足す
- DB の画面: 同じ slot で同じファイルを指す core.db を 1 行にまとめ、指しているアプリと api が起動中かを札で出す。同じ slot でほかと違う core.db を指すアプリがあれば警告を出し、直す `CORE_DB_PATH=…` の行をコピーできるようにする
- CLI の画面: 対象の core.db を同じファイルごとに 1 つにまとめ、そのファイルを開いている全てのアプリの api の起動を確かめて警告する
- スロットの画面: slot の見出しに、core.db を共有しているか（分かれていれば警告）と、その slot のメールの数（押すとメールの画面をその slot で開く）を出す

入れないもの: Mailpit への書き込み（削除・既読・送信・タグの変更）。HTML の本文と添付。ジョブのキー（内部 ID）を core.db から引くこと。`.env` で Mailpit の宛先を変えること。

## Capabilities

### New Capabilities

- `dashboard-mail-viewer`: dashboard-api が手元の Mailpit を読むだけで中継し、メールの一覧と詳しい内容を、slot・アプリ・ジョブが分かる形で返す

### Modified Capabilities

- `dashboard-slots`: Mailpit の待ち受けを確かめる要件と、DB の実体のパスを返す要件を足す
- `dashboard-screens`: 画面を 6 つにし、メールの画面・ヘッダーの Mailpit・共有の core.db の見せ方（DB・CLI・スロットの画面）の要件を足し、CLI の対象と警告の要件を変える

## Impact

- コード: `apps/dashboard-api`（`mail` パッケージを新しく、`SlotScanner`・`PortProbe` の使い方）、`apps/dashboard-web`（`MailTab`・`App`・`hash`・`slots`・`DbTab`・`CliTab`・`SlotsTab`）
- API: GET /api/mail/messages・GET /api/mail/messages/{id} を足す。GET /api/slots に `mailpit` と DB の `realPath` を足す（足すだけで、今の項目は変えない）
- 依存: 足さない（JDK の HttpClient と、自前の小さな MIME の読み取り）
- 文書: README の画面と API の説明
- api を起動し直すまで、新しい API は手元の dashboard に出ない
