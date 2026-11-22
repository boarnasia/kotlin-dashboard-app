# kotlin-dashboard-app

Kotlin の EC サイトの試作の、手元の開発用 dashboard。製品にはしない。データは全て架空。

- `apps/dashboard-api`: Spring Boot 4 + Kotlin。127.0.0.1:830N だけで待ち受ける（N は `.env` の `LOCAL_SLOT`）
- `apps/dashboard-web`: React + TypeScript + Tailwind（Vite）。127.0.0.1:530N だけで待ち受け、`/api` を api へ送る
- `ops/Caddyfile`: mypage・admin・dashboard の 3 つのアプリ × 5 つの slot を https のホスト名で開くための Caddy の設定（[Caddy とホスト名](#caddy-とホスト名)）

dashboard は lib/core に依存せず、[kotlin-cli-app](../kotlin-cli-app) の CLI（`core-cli`）を `--json` で呼ぶ。3 つのリポジトリを同じ階層に置く。仕様は `openspec/specs/` にある。

## 必要なもの

- Gradle を起動するための JDK（`export JAVA_HOME=/opt/homebrew/opt/openjdk`）。ビルドは JDK 25 で、無ければ Gradle が取得する
- Node.js と npm
- https のホスト名で開くときは Caddy（`brew install caddy`）
- kotlin-cli-app で `./gradlew :apps:cli:installDist` した CLI

## 動かす

```sh
cp .env.example .env     # CORE_CLI_PATH と CORE_DB_PATH を直す。worktree ごとに LOCAL_SLOT を変える
mkdir -p var             # 既定の CORE_DB_PATH（./var/core.db）のディレクトリ

# 端末 1: api
export JAVA_HOME=/opt/homebrew/opt/openjdk
./gradlew bootRun

# 端末 2: web
cd apps/dashboard-web
npm install
npm run dev              # http://127.0.0.1:5301/（slot 1）

# 端末 3（https のホスト名で開くとき）: Caddy。リポジトリの根で
sudo caddy run --config ops/Caddyfile   # https://local1.kotlin-dashboard.yamashita109.com/
```

slot ごとのポートとホスト名:

| `LOCAL_SLOT` | api | web | ホスト名 |
| --- | --- | --- | --- |
| 1（省いたとき） | 8301 | 5301 | `local1.kotlin-dashboard.yamashita109.com` |
| 2〜5 | 830N | 530N | `local{N}.kotlin-dashboard.yamashita109.com` |

`LOCAL_SLOT` は 1〜5 の 1 文字だけ。それ以外（`0`・`6`・`01` など）では、api も web も「LOCAL_SLOT は 1〜5 にしてください（今の値: …）」を出して起動しない。環境変数があれば `.env` より優先される。

初めてのときは、CLI の画面で `db migrate` → `seed all` の順に実行する（`var/` のディレクトリは先に作っておく）。

## 画面

ヘッダーの 5 つで切り替える。選んだ画面は URL のハッシュに残る（`#slots`・`#db/{DB の ID}/{表}`・`#cli`・`#accounts`・`#demo`。ハッシュが無ければスロット）。見た目は画面案に合わせ、文字（IBM Plex Sans JP・JetBrains Mono）は `@fontsource` から配るので、画面を開いても外に通信しない。

| 画面 | 中身 |
| --- | --- |
| スロット | 隣の 3 つのリポジトリの worktree を、`.env` の `LOCAL_SLOT` で slot（行）× アプリ（列）に並べる。api・web のポートと Caddy の待ち受けを TCP で確かめ、5 秒ごとに読み直す（タブが隠れている間は止める）。開く・DB を見る・URL のコピー・起動コマンドや worktree を作るコマンドのコピー。下に seed の代表のアカウントのコピー |
| DB | slot を選び、worktree ごとの DB（mypage は core.db・mypage.db、admin は core.db・admin.db、dashboard は CLI が使う core.db）を読み取り専用で見る。列の名前で並べ替え（全ての行にかける）、この頁の行の絞り込み（`/`）、`↑↓` で行を移る、行の詳しい表示と JSON のコピー。パスワードとトークンのハッシュの列は隠す（表では `••••••`、詳しい表示では「（隠す）」） |
| CLI | 対象の core.db を DB の一覧から選び、決めたコマンドだけをボタンで実行する。作り直して seed を入れる（`db reset --yes` → `seed all`、確認あり）・`db migrate`・`db status`・`db reset --yes`（確認あり）・`seed all`・会員・商品・注文・お知らせの一覧・公開中のお知らせ・在庫の履歴。一覧は seed の dashboard 用の管理者 `S-000006` で読む。対象のアプリの api が起動中なら警告を出す（止めはしない） |
| アカウント | seed の定義ファイルから、番号・メールアドレス・パスワード・権限・状態を出す。値を押すとコピーし、選んだ slot のログインの URL を開ける |
| デモの手順 | `docs/kotlin-demo.md`（上原のメモの写し。原本が変わったら写し直す） |

管理者の一覧（`staff list`）は `staff:admin` が要り `S-000006` では読めないので、CLI の画面には無い。管理者は DB の画面とアカウントの画面で見る。

### API

| パス | 中身 |
| --- | --- |
| `GET /api/settings` | 設定（`CORE_CLI_PATH`・`CORE_DB_PATH`・`CORE_SEED_DIR`）の状態 |
| `GET /api/slots` | 3 つのリポジトリの worktree（パス・ブランチ・slot・ポートの待ち受け・DB の ID とパス）、Caddy の待ち受け、警告（`DUPLICATE_SLOT`・`REPO_NOT_FOUND`・`GIT_FAILED`）。読むだけで、git の結果は 10 秒使い回す |
| `GET /api/db/sources/{dbId}/tables` | その DB の表の一覧とファイルの大きさ・更新時刻。DB は `/api/slots` の ID だけで選ぶ（パスは受けない） |
| `GET /api/db/sources/{dbId}/tables/{表}/rows` | 行（`limit`・`offset`・`sort`・`order`） |
| `GET /api/cli/commands`・`POST /api/cli/commands/{id}/runs` | CLI のコマンドの一覧と実行。本文の `target` に core の DB の ID を入れると、その core.db に対して実行する（省けば `.env` の `CORE_DB_PATH`） |
| `GET /api/seed-accounts` | seed のアカウント |

隣のリポジトリは、dashboard の主の worktree（git の共通のディレクトリを持つもの）の親のディレクトリから探す。ほかの worktree の slot と DB のパスは、その worktree の `.env` から求める（無ければ `./var/*.db`。環境変数での上書きは見えない）。

## 決めごと

- 画面からプロセスの起動や停止はしない。コマンドはクリップボードに入れるだけ
- ログインは無い。Host が自分の slot のホスト名（ポートなし。`:443` 付きも断る）か、127.0.0.1・localhost の自分の slot の 830N・530N でない要求は 403（`FORBIDDEN_HOST`）。JSON でない POST は 415（別のサイトから `db reset` を呼ばれないように）
- HMR は Vite の既定のまま。開いたページの場所に繋ぐので、Caddy 越しは wss の 443 番、直接は ws の 530N になる
- CLI はシェルを通さず、引数を配列で渡す。同時に 1 つだけで、実行中のときは 409（`CLI_BUSY`）。60 秒で打ち切る
- CLI には `CORE_DB_PATH`（選んだ対象の core.db。既定は `.env` の core.db）と `CORE_APP_ID=3` を環境変数で渡す
- API の形と失敗のコードは `openspec/specs/dashboard-*/spec.md`

## Caddy とホスト名

Kotlin 試作の 3 つのアプリを、ポートではなくホスト名で分ける（ADR 0007）。Cookie がアプリごと・slot ごとに分かれ、worktree ごとに別の slot で立ち上げられる。Caddy の設定は dashboard のリポジトリだけが持ち、3 つのアプリの 15 個のホスト名を受ける。

| アプリ（番号） | ホスト名 | api | web |
| --- | --- | --- | --- |
| mypage（1） | `local{N}.kotlin-mypage.yamashita109.com` | 810N | 510N |
| admin（2） | `local{N}.kotlin-admin.yamashita109.com` | 820N | 520N |
| dashboard（3） | `local{N}.kotlin-dashboard.yamashita109.com` | 830N | 530N |

- `/api/*` は api に、それ以外は web（Vite）に中継する。Host はそのまま（ポートなし）渡す
- 127.0.0.1 の 80・443 番だけで待ち受け、http は https に転送する。起動していない slot は 502
- 証明書は Caddy の内部 CA（`tls internal`）。CA と証明書は `/Library/Application Support/kotlin-caddy` に置く（sudo で HOME が変わっても同じ場所になるように、Caddyfile で固定している）

### 初めて使うとき（1 回だけ）

1. `/etc/hosts` に 15 行を足す（`sudo vi /etc/hosts`）:

   ```
   # Kotlin 試作（ADR 0007）
   127.0.0.1 local1.kotlin-mypage.yamashita109.com
   127.0.0.1 local2.kotlin-mypage.yamashita109.com
   127.0.0.1 local3.kotlin-mypage.yamashita109.com
   127.0.0.1 local4.kotlin-mypage.yamashita109.com
   127.0.0.1 local5.kotlin-mypage.yamashita109.com
   127.0.0.1 local1.kotlin-admin.yamashita109.com
   127.0.0.1 local2.kotlin-admin.yamashita109.com
   127.0.0.1 local3.kotlin-admin.yamashita109.com
   127.0.0.1 local4.kotlin-admin.yamashita109.com
   127.0.0.1 local5.kotlin-admin.yamashita109.com
   127.0.0.1 local1.kotlin-dashboard.yamashita109.com
   127.0.0.1 local2.kotlin-dashboard.yamashita109.com
   127.0.0.1 local3.kotlin-dashboard.yamashita109.com
   127.0.0.1 local4.kotlin-dashboard.yamashita109.com
   127.0.0.1 local5.kotlin-dashboard.yamashita109.com
   ```

2. Caddy を起動する（端末 A、リポジトリの根で。macOS では 127.0.0.1 の 80・443 番に root が要る）:

   ```sh
   sudo caddy validate --config ops/Caddyfile   # Valid configuration と出る
   sudo caddy run --config ops/Caddyfile
   ```

3. Caddy を起動したまま、別の端末で CA をキーチェーンに入れる。`caddy trust` は admin の API（`localhost:2019`）から CA を取るので、Caddy が止まっていると失敗する:

   ```sh
   sudo caddy trust
   ```

4. ルート証明書を一般のユーザーが読めるようにする。Caddy は保存先を 0700・0600 で作るので、root で起動すると読めない。ディレクトリは通るだけ（`a+x`）にし、鍵（`*.key`）は 0600 のままにする:

   ```sh
   D="/Library/Application Support/kotlin-caddy"
   sudo chmod a+x "$D" "$D/pki" "$D/pki/authorities" "$D/pki/authorities/local"
   sudo chmod a+r "$D/pki/authorities/local/root.crt"
   cat "$D/pki/authorities/local/root.crt" > /dev/null && echo 読める
   ```

   ルート証明書のパス: `/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt`。権限は Caddy を起動し直しても戻らない

### 試すとき

```sh
CA="/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt"
curl --cacert "$CA" https://local1.kotlin-dashboard.yamashita109.com/api/settings
NODE_EXTRA_CA_CERTS="$CA" node script.mjs        # Node（Playwright なども同じ）
```

- Safari と Chrome はキーチェーンの CA を使うので、手順 3 の後はそのまま開ける
- Firefox・Node・Java はキーチェーンを使わない。Node は `NODE_EXTRA_CA_CERTS`、curl は `--cacert` にルート証明書を渡す。Firefox は設定で証明書を読み込むか、`security.enterprise_roots.enabled` を true にする
- ほかに Caddy が動いていると、80・443・2019 がぶつかって起動できない。先に動いている Caddy を止める（`brew services stop caddy` など）
- slot を 6 個以上にするときは、hosts と `ops/Caddyfile` に行を足す

## テスト

```sh
./gradlew test                                   # api。CLI は偽物のシェルスクリプトに、リポジトリは一時ディレクトリの git に差し替える
cd apps/dashboard-web && npm test && npm run build   # web（Vitest と型の確認）
```
