# kotlin-dashboard-app

Kotlin の EC サイトの試作の、手元の開発用 dashboard。製品にはしない。データは全て架空。

- `apps/dashboard-api`: Spring Boot 4 + Kotlin。127.0.0.1:830N だけで待ち受ける（N は `.env` の `LOCAL_SLOT`）
- `apps/dashboard-web`: React + TypeScript + Tailwind（Vite）。127.0.0.1:530N だけで待ち受け、`/api` を api へ送る
- `ops/Caddyfile`: mypage・admin・dashboard の 3 つのアプリ × 5 つの slot と Mailpit の画面を、https のホスト名で開くための Caddy の設定（[Caddy とホスト名](#caddy-とホスト名)）

dashboard は lib/core に依存せず、[kotlin-cli-app](../kotlin-cli-app) の CLI（`core-cli`）を `--json` で呼ぶ。3 つのリポジトリを同じ階層に置く。仕様は `openspec/specs/` にある。

## 必要なもの

- Gradle を起動するための JDK（`export JAVA_HOME=/opt/homebrew/opt/openjdk`）。ビルドは JDK 25 で、無ければ Gradle が取得する
- Node.js と npm
- https のホスト名で開くときは Caddy（`brew install caddy`）
- アプリのメールを見るときは Mailpit v1.31.1 以上（`brew install mailpit`。[Mailpit（手元のメール）](#mailpit手元のメール)）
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

Kotlin 試作の 3 つのアプリを、ポートではなくホスト名で分ける（ADR 0007）。Cookie がアプリごと・slot ごとに分かれ、worktree ごとに別の slot で立ち上げられる。Caddy の設定は dashboard のリポジトリだけが持ち、3 つのアプリの 15 個のホスト名と、Mailpit の画面のホスト名 `mail.kotlin-dashboard.yamashita109.com`（[Mailpit（手元のメール）](#mailpit手元のメール)）の 16 個を受ける。

| アプリ（番号） | ホスト名 | api | web |
| --- | --- | --- | --- |
| mypage（1） | `local{N}.kotlin-mypage.yamashita109.com` | 810N | 510N |
| admin（2） | `local{N}.kotlin-admin.yamashita109.com` | 820N | 520N |
| dashboard（3） | `local{N}.kotlin-dashboard.yamashita109.com` | 830N | 530N |

- `/api/*` は api に、それ以外は web（Vite）に中継する。Host はそのまま（ポートなし）渡す
- 127.0.0.1 の 80・443 番だけで待ち受け、http は https に転送する。起動していない slot は 502
- 証明書は Caddy の内部 CA（`tls internal`）。CA と証明書は `/Library/Application Support/kotlin-caddy` に置く（sudo で HOME が変わっても同じ場所になるように、Caddyfile で固定している）

### 初めて使うとき（1 回だけ）

1. `/etc/hosts` に 16 行を足す（`sudo vi /etc/hosts`）:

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
   127.0.0.1 mail.kotlin-dashboard.yamashita109.com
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

## Mailpit（手元のメール）

アプリ（mypage など）が送るメールは、手元の SMTP の Mailpit が受ける。実際のメールは送らない。Mailpit は 3 つのアプリ × 5 つの slot で **1 つだけ** 動かし、どのアプリのどの slot から来たかは `X-Tags` のタグで見分ける。

| | 待ち受け | 中身 |
| --- | --- | --- |
| SMTP | `127.0.0.1:1025` | アプリの送り先。認証も TLS も無し |
| Web の画面と API | `127.0.0.1:8025` | Caddy 越しは `https://mail.kotlin-dashboard.yamashita109.com/` |

- 送る側は、全てのメールに `X-Tags: {アプリ}, slot-{N}` を付ける（例: `X-Tags: mypage, slot-1`）。アプリは `mypage`・`admin`・`dashboard`、N は `LOCAL_SLOT`。画面や API では `tag:mypage tag:slot-1` で絞る。タグの無いものは `!is:tagged` で探せる
- アドレスの `+`（`taro+test@example.com`）からはタグを付けない（`--tags-disable plus-addresses`）
- メールは dashboard の主の worktree の `var/mailpit/mailpit.db` に保存し、起動し直しても残る。500 件を超えたら古いものから消える。`var/` は git に入らない
- アプリの側の設定の名前は `SMTP_HOST`（既定 `127.0.0.1`）・`SMTP_PORT`（既定 `1025`）・`MAIL_FROM`。既定のままで Mailpit に届く

### 導入（1 回だけ）

```sh
brew install mailpit      # brew services start mailpit は使わない（0.0.0.0 で待ち受け、下の引数が付かない）
mailpit version           # v1.31.1 以上（--allowed-hosts が要る）
```

hosts に `127.0.0.1 mail.kotlin-dashboard.yamashita109.com` を足し（[Caddy とホスト名](#初めて使うとき1-回だけ) の 16 行目）、Caddy を起動し直す。

### 起動と停止

dashboard の **主の worktree** の根で起動する（ほかの worktree から起動すると、別の `var/` に別の DB ができる）。端末を 1 つ使い、止めるときはその端末で Ctrl-C。sudo は要らない。

```sh
mkdir -p var/mailpit
mailpit \
  --listen 127.0.0.1:8025 \
  --smtp 127.0.0.1:1025 \
  --database ./var/mailpit/mailpit.db \
  --max 500 \
  --label kotlin-local \
  --allowed-hosts mail.kotlin-dashboard.yamashita109.com \
  --tags-disable plus-addresses \
  --disable-version-check \
  --smtp-disable-rdns \
  --block-remote-css-and-fonts
```

- `--listen`・`--smtp`: Mailpit の既定は `0.0.0.0` なので、127.0.0.1 に限る
- `--allowed-hosts`: ほかの `Host` の要求を 403 にする（別のサイトから DNS rebinding で読まれないように）。`127.0.0.1`・`localhost` は Mailpit が常に許す
- `--disable-version-check`・`--smtp-disable-rdns`・`--block-remote-css-and-fonts`: 外へ通信しない（GitHub への版の確かめ、接続元の逆引き、メールの中の外の CSS とフォント）。relay・forward・webhook は設定しない
- 画面の Link check・HTML check・Screenshot を押すと、メールの中の URL へ通信する。試しのメールの URL は `example.com` だけにする
- 1025・8025 がほかの Mailpit とぶつかったら、先に動いている方を止める（`brew services stop mailpit` など）

Orca のターミナルで起動するとき: Orca でターミナルを 1 つ開き、`cd ~/dev/github.com/boarnasia/kotlin-dashboard-app`（主の worktree）に移ってから、上の 2 つのコマンドを実行する。Caddy（sudo）とは別のターミナルにする。止めるときはそのターミナルで Ctrl-C。

### 試しのメールを送って見る

宛先・送り元は `example.com` の架空のものだけにする。

```sh
# 待ち受けが 127.0.0.1 だけであること
lsof -nP -iTCP:1025 -iTCP:8025 -sTCP:LISTEN

# SMTP で送る
printf 'From: no-reply@mypage.example.com\nTo: taro@example.com\nSubject: 試しのメール（SMTP）\nX-Tags: mypage, slot-1\n\nこれは試しのメールです。\n' \
  | mailpit sendmail -S 127.0.0.1:1025 -f no-reply@mypage.example.com taro@example.com

# HTTP の API で送る
curl -sS -X POST http://127.0.0.1:8025/api/v1/send -H 'Content-Type: application/json' \
  -d '{"From":{"Email":"no-reply@admin.example.com"},"To":[{"Email":"hanako@example.com"}],"Subject":"試しのメール（API）","Text":"これは試しのメールです。","Tags":["admin","slot-2"]}'

# API で見る
curl -sS 'http://127.0.0.1:8025/api/v1/messages'
curl -sS 'http://127.0.0.1:8025/api/v1/search?query=tag:slot-1'   # SMTP の 1 通だけ

# 後片付け（全て消す）
curl -sS -X DELETE http://127.0.0.1:8025/api/v1/messages
```

画面は `https://mail.kotlin-dashboard.yamashita109.com/`（Caddy 越し）か `http://127.0.0.1:8025/`。開いたまま送ると、再読み込みせずに一覧に増える（WebSocket の `/api/events`）。Mailpit が止まっていると、Caddy 越しは 502 になる。

## テスト

```sh
./gradlew test                                   # api。CLI は偽物のシェルスクリプトに、リポジトリは一時ディレクトリの git に差し替える
cd apps/dashboard-web && npm test && npm run build   # web（Vitest と型の確認）
```
