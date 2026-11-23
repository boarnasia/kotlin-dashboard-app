# Proposal

## Why

ADR 0003 では、core.db は mypage-api・admin-api・CLI が同時に開く 1 つの DB と決めていた。ところが各リポジトリの既定の値が自分のリポジトリの `./var/core.db` なので、アプリごとに別の core.db を見ていて、mypage で登録した会員が admin に見えなかった。上原の決定（案 B、2026-11-24、`/tmp/kotlin-host/shared-core-db.md`）で、各アプリの `.env` に slot ごとの共有の core.db の絶対パス（`~/Library/Application Support/kotlin-sample/slot{N}/core.db`）を書くことにした。コードの既定の値は変えない。

どの core.db を開いているかが、起動した後に見えないと、共有のつもりで別の DB を見ていても気づけない。

## What Changes

- api は起動したときに、使う core.db の解決した絶対パスを INFO のログに 1 行出す。`CORE_DB_PATH` が未設定なら、未設定であることを 1 行出す
- `.env.example` の `CORE_DB_PATH` を、slot 1 の共有の core.db（`~/Library/Application Support/kotlin-sample/slot1/core.db`）にする。`cp .env.example .env` だけで共有になる。書かないとそのアプリだけの DB になること、slot を変えたら `slot{N}` も変えることを書く
- README の core.db の説明（ディレクトリを作る手順、`db migrate` を当てる先）を、共有の core.db に合わせる

入れないもの: コードの既定の値（`./var/core.db`）の変更。`.env` の書き換え（meta が済ませた）。ほかのリポジトリの変更。DB の一覧で、同じ core.db を指す行をまとめること。

## Capabilities

### New Capabilities

（なし）

### Modified Capabilities

- `dashboard-settings`: 起動したときに core.db のパスをログに出す要件を足す

## Impact

- コード: `apps/dashboard-api`（`DashboardSettingsProvider` のログ、`DotEnvTest`）
- 文書: `.env.example`・`README.md`
