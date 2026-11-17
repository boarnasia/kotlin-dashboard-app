# Proposal

## Why

core-cli で core.db を作り直す・seed を入れる・中身を見るには、今はコマンドを 1 つずつ打ち、`--json` を目で読むしかない。デモの手順・seed のアカウント・core.db の中身を 1 つの画面で見られ、決めた CLI のコマンドをボタンで実行できる、手元の開発用の dashboard を作る（ADR 0005 の構成）。骨組みと最初の版を 1 つの change にまとめる。骨組みだけでは確かめる振る舞いが無いため。

## What Changes

- リポジトリの骨組みを作る。`apps/dashboard-api`（Spring Boot 4 + Kotlin、Gradle は kotlin-cli-app と同じ Kotlin DSL・version catalog・build-logic の convention plugin）と `apps/dashboard-web`（React + TypeScript + Tailwind、Vite）
- api は `127.0.0.1:8090`、web は `127.0.0.1:5190` だけで待ち受け、開発中は Vite のプロキシで `/api` を api へ送る。ログインは付けない
- CLI の場所・core.db の場所・seed の定義の場所を `.env` で受け取り、足りない・見つからないときは画面に何が足りないかを出す
- 決めたコマンドの一覧（`db migrate`・`db status`・`db reset --yes`・`seed all`・会員・商品・注文・お知らせの一覧・`stock history`。管理者の一覧は `staff:admin` が要るので入れない）だけを、シェルを通さず引数の配列で実行する API。結果は CLI の `--json` を包み、終了コード・実行時間・実行した引数を足して返す。タイムアウト・同時実行の拒否・`db reset` の確認を持つ
- core.db を読み取り専用の接続で開き、表の一覧と行（上限つき、パスワードのハッシュの列は隠す）を返す API
- seed の定義ファイルから、管理者と会員の番号・メールアドレス・名前・権限・状態・パスワードの一覧を作る API
- デモの手順（`/tmp/kotlin-dashboard/kotlin-demo.md` の写し、データは架空）を `docs/kotlin-demo.md` に置き、画面に表示する
- 画面は 1 ページの 4 つのタブ（デモの手順・CLI・core.db・seed のアカウント）

入れないもの: mypage・admin の起動と再起動、dashboard.db、任意のコマンドの実行、書き込みのコマンド（`user suspend` など）、ログイン。

## Capabilities

### New Capabilities

- `dashboard-settings`: 待ち受けるアドレスとポート、`.env` からの設定の読み込み、設定が足りないときの扱い、別のサイトからの呼び出しを断る決まり
- `dashboard-cli-runner`: 実行してよいコマンドの一覧、引数の渡し方、結果の包み方と終了コード、タイムアウト、同時実行、`db reset` の確認
- `dashboard-db-viewer`: core.db の読み取り専用の表示（表の一覧・行・上限・隠す列）
- `dashboard-seed-accounts`: seed の定義ファイルから作るアカウントの一覧（番号の振り方・出す項目）
- `dashboard-demo-guide`: デモの手順の文書の置き場所と表示
- `dashboard-screens`: 画面の構成（タブ）と、各タブが API の結果とエラーをどう見せるか

### Modified Capabilities

なし（最初の change）。

## Impact

- 新しいコード: `apps/dashboard-api`・`apps/dashboard-web`・`build-logic`・`gradle/`・`docs/kotlin-demo.md`・`.env.example`・`README.md`
- 依存: Spring Boot 4.1（web・test）、sqlite-jdbc、jackson-module-kotlin。web は React・Vite・Tailwind・react-markdown・Vitest。バージョンは実装のときに公式の配布元とドキュメントで確かめる
- 関係するリポジトリ: kotlin-cli-app の CLI（installDist したもの）と seed の定義を読むだけ。変更しない
- 契約: CLI の `--json` の contractVersion 1 を読む。知らない `error.code` と終了コードは失敗として扱う
