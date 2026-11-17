# kotlin-dashboard-app

Kotlin の EC サイトの試作の、手元の開発用 dashboard。製品にはしない。データは全て架空。

- `apps/dashboard-api`: Spring Boot 4 + Kotlin。127.0.0.1:8090 だけで待ち受ける
- `apps/dashboard-web`: React + TypeScript + Tailwind（Vite）。127.0.0.1:5190 だけで待ち受け、`/api` を api へ送る

dashboard は lib/core に依存せず、[kotlin-cli-app](../kotlin-cli-app) の CLI（`core-cli`）を `--json` で呼ぶ。3 つのリポジトリを同じ階層に置く。仕様は `openspec/specs/` にある。

## 必要なもの

- Gradle を起動するための JDK（`export JAVA_HOME=/opt/homebrew/opt/openjdk`）。ビルドは JDK 25 で、無ければ Gradle が取得する
- Node.js と npm
- kotlin-cli-app で `./gradlew :apps:cli:installDist` した CLI

## 動かす

```sh
cp .env.example .env     # CORE_CLI_PATH と CORE_DB_PATH を直す
mkdir -p var             # 既定の CORE_DB_PATH（./var/core.db）のディレクトリ

# 端末 1: api
export JAVA_HOME=/opt/homebrew/opt/openjdk
./gradlew bootRun

# 端末 2: web
cd apps/dashboard-web
npm install
npm run dev              # http://127.0.0.1:5190/
```

初めてのときは、CLI のタブで `db migrate` → `seed all` の順に実行する。

## 画面

| タブ | 中身 |
| --- | --- |
| デモの手順 | `docs/kotlin-demo.md`（上原のメモの写し。原本が変わったら写し直す） |
| CLI | 決めたコマンドだけをボタンで実行する。`db migrate`・`db status`・`db reset --yes`（確認あり）・`seed all`・会員・商品・注文・お知らせの一覧・公開中のお知らせ・在庫の履歴。一覧は seed の dashboard 用の管理者 `S-000006` で読む |
| core.db | 読み取り専用で表と行を見る。パスワードのハッシュの列は隠す |
| seed のアカウント | seed の定義ファイルから、番号・メールアドレス・パスワード・権限・状態を出す |

管理者の一覧（`staff list`）は `staff:admin` が要り `S-000006` では読めないので、CLI のタブには無い。管理者は core.db のタブとアカウントのタブで見る。

## 決めごと

- ログインは無い。Host が 127.0.0.1・localhost の 8090・5190 でない要求と、JSON でない POST は断る（別のサイトから `db reset` を呼ばれないように）
- CLI はシェルを通さず、引数を配列で渡す。同時に 1 つだけで、実行中のときは 409（`CLI_BUSY`）。60 秒で打ち切る
- CLI には `CORE_DB_PATH`（`.env` の core.db）と `CORE_APP_ID=3` を環境変数で渡す
- API の形と失敗のコードは `openspec/specs/dashboard-*/spec.md`

## テスト

```sh
./gradlew test                                   # api。CLI は偽物のシェルスクリプトに差し替える
cd apps/dashboard-web && npm test && npm run build   # web（Vitest と型の確認）
```
