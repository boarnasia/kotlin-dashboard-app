# Kotlin の EC サイトの試作

架空の EC サイトを、Kotlin と Spring Boot で 5 つのリポジトリに分けて作った試作です。会員のサイト・管理サイト・共通のライブラリ・CLI と、それらを手元で動かすための開発用の dashboard からなります。製品にはしません。データは全て架空です。

このリポジトリ（kotlin-dashboard-app）が全体の入口です。

- **機能の説明（スクリーンショット付き）**: [kotlin-core-app の docs/features.md](https://github.com/boarnasia/kotlin-core-app/blob/main/docs/features.md)。インストールしなくても、何ができるかが画面で分かります
- **環境の作り方（Mac）**: [docs/setup.md](docs/setup.md)

| リポジトリ | 中身 |
| --- | --- |
| [kotlin-core-app](https://github.com/boarnasia/kotlin-core-app) | 共通のライブラリ（lib/core）。core.db（SQLite）と、会員・管理者・商品と在庫・注文・お知らせ・ジョブ・メールのドメイン。Spring に依存しない |
| [kotlin-cli-app](https://github.com/boarnasia/kotlin-cli-app) | 管理用の CLI（`core-cli`）。core.db のマイグレーション・seed・各ドメインの操作。全てのコマンドが `--json` と終了コードを持つ |
| [kotlin-mypage-app](https://github.com/boarnasia/kotlin-mypage-app) | 会員のサイト（mypage）。会員登録・ログイン・商品・カート・注文・お知らせ。メールを送るジョブの Worker を持つ |
| [kotlin-admin-app](https://github.com/boarnasia/kotlin-admin-app) | 管理サイト（admin）。会員・注文（キャンセルの承認）・商品と在庫・お知らせ・管理者と権限・操作ログ |
| kotlin-dashboard-app（ここ） | 手元の開発環境の dashboard と、入口の Caddy・メールを受ける Mailpit の設定 |

## 全体の関係

```mermaid
flowchart LR
  browser["ブラウザ"] -->|"https://local{N}.kotlin-*.yamashita109.com"| caddy["Caddy<br/>(Docker Compose)"]
  caddy --> mypage["mypage<br/>api + web"]
  caddy --> admin["admin<br/>api + web"]
  caddy --> dash["dashboard<br/>api + web"]

  subgraph slot["slot N（worktree ごとの環境）"]
    mypage
    admin
    dash
    coredb[("core.db<br/>SQLite・slot ごとに 1 つ")]
  end

  core["lib/core<br/>(kotlin-core-app)"] -. composite build .-> mypage
  core -. composite build .-> admin
  core -. composite build .-> cli["core-cli<br/>(kotlin-cli-app)"]

  mypage -->|"業務 + ジョブの登録"| coredb
  admin --> coredb
  cli -->|"migrate・seed"| coredb
  dash -->|"core-cli --json"| cli
  dash -. "読み取り専用" .-> coredb

  mypage -->|"ジョブの Worker が SMTP で送る"| mailpit["Mailpit<br/>(Docker Compose)"]
  dash -->|"読むだけ"| mailpit
```

- core.db は、同じ slot の mypage・admin・CLI・dashboard が同時に開く 1 つの SQLite のファイル。アプリごとのセッションなどは mypage.db・admin.db に分ける
- mypage と admin と CLI は、lib/core を composite build（`includeBuild("../kotlin-core-app")`）で取り込む。dashboard は lib/core に依存せず、CLI を `--json` で呼ぶ
- メールは、業務と同じトランザクションで core.db に積んだジョブを、mypage-api の中の Worker が送る。送り先は手元の Mailpit だけで、実際のメールは送らない
- slot（1〜5）ごとにポート・ホスト名・core.db が分かれ、git の worktree ごとに別の環境を立ち上げられる

## 画面

| | |
| --- | --- |
| ![dashboard のスロットの画面](docs/images/dashboard-slots.png) | ![dashboard のメールの画面](docs/images/dashboard-mail.png) |
| dashboard のスロット: 3 つのアプリの worktree を slot ごとに並べ、起動しているかと、core.db を共有しているかを出す | dashboard のメール: Mailpit に届いたメールを slot とアプリで絞り、同じ送信の 2 通目に印を付ける |
| ![mypage のトップ](docs/images/mypage-top.png) | ![admin の会員の一覧](docs/images/admin-members.png) |
| mypage のトップ: 新着のお知らせと公開中の商品 | admin の会員の一覧（seed の管理者 S-000001 でログイン） |

ほかの画面（DB・CLI・mypage のカートと注文・admin の注文と権限など）は [機能の説明](https://github.com/boarnasia/kotlin-core-app/blob/main/docs/features.md) にあります。

## 使った技術

理由は各リポジトリの design.md（`openspec/changes/archive/`）と README の記録から拾っています。

| 技術 | 使ったところと、決めたこと・理由 |
| --- | --- |
| Kotlin（JDK 25 の toolchain） | 5 つのリポジトリの言語。Gradle は Kotlin DSL・version catalog・convention plugin（`build-logic`）の同じ形にそろえた |
| Spring Boot 4 | mypage・admin・dashboard の api。lib/core と lib/mypage・lib/admin は Spring に依存させず、DataSource と Clock を受け取るだけにした（単体テストを Spring 抜きで速く書けるようにするため） |
| SQLite | core.db と、アプリごとの mypage.db・admin.db。core.db は複数のプロセスが同時に開くので、開くときに WAL にし、接続を借りるたびに `busy_timeout` と外部キーを掛け、書き込みは `BEGIN IMMEDIATE` で始める（呼び出し側の設定に頼らずに lib/core の中で守るため） |
| jOOQ | lib/core の SQL。Flyway のマイグレーションの SQL を一時的な SQLite に当て、そこからコードを生成する（jOOQ の DDL の解釈では SQLite の方言を正しく読めない恐れがあるため）。admin.db は表が 2 つなので素の JDBC |
| Flyway | スキーマの定義を SQL の 1 か所に置く。SQLite では Flyway がマイグレーションの排他を取れないので、core.db への適用は CLI の `db migrate` だけから行う |
| Argon2id（Bouncy Castle） | 会員と管理者のパスワードのハッシュ（PHC 形式）。いないメールアドレスでも固定のダミーのハッシュと照合し、時間をそろえる |
| db-scheduler | core.db に永続するジョブ。starter は使わない（core が Spring に依存しないという決め事のため）。SQLite は `SELECT … FOR UPDATE SKIP LOCKED` に対応しないので、`fetch` と `version` の楽観ロックで Worker どうしの取り合いを防ぐ |
| Angus Mail（Jakarta Mail） | mypage-api の SMTP の送信。Spring の `JavaMailSender` は使わない（例外が包み直されて SMTP の応答の番号をたどりにくくなり、設定も `spring.mail.*` と `.env` の 2 か所に分かれるため） |
| React・Vite・Tailwind（TypeScript・Vitest） | 3 つの web。同じ構成にそろえ、npm だけで完結させる（Gradle に Node の取得を持ち込まないため）。Vite のプロキシで `/api` を同じ slot の api へ送る |
| Caddy | 手元の https の入口。アプリをポートではなくホスト名で分ける（Cookie がアプリごと・slot ごとに分かれ、worktree ごとに別の slot で立ち上げられるため）。証明書は内部 CA |
| Mailpit | アプリのメールを手元で受ける SMTP と画面。実際のメールは送らない。1 つだけ動かし、`X-Tags` でアプリと slot を見分ける |
| Docker Compose | Caddy と Mailpit を 1 つのコマンドで動かす（端末で `sudo caddy run` を続ける手間と、引数の多い Mailpit の起動のコマンドを無くすため） |
| OpenSpec | 変更ごとに提案・設計・タスクを書き、実装の後に archive して仕様（`openspec/specs/`）に反映する。5 つのリポジトリで 38 の変更の記録がある |

## 見どころ

- **複数のプロセスで 1 つの SQLite を共有する**: mypage-api・admin-api・CLI・dashboard が同じ core.db を開く。WAL・`busy_timeout`・`BEGIN IMMEDIATE` を lib/core が自分で掛ける（[kotlin-core-app の README](https://github.com/boarnasia/kotlin-core-app#決めごと)）
- **ジョブの取り合いを楽観ロックで防ぐ**: 同じ core.db を見る複数の Worker が、`version` の一致する UPDATE で 1 件ずつジョブを取る。後から書いた方は 0 件の更新になって飛ばす（[ジョブ](https://github.com/boarnasia/kotlin-core-app#ジョブlibcorejob)）
- **業務と同じトランザクションでジョブを積む**: db-scheduler の登録を、業務の `BEGIN IMMEDIATE` の接続に乗せる。業務が取り消されればジョブも消え、確定すればジョブも残る
- **二重送信の扱い**: 「送ってから記録する」順にし（記録してから送ると、落ちたときにメールが失われるため）、それでも 2 通になりうる場合を README に書き出した。2 通は同じ Message-ID なので、dashboard のメールの画面で「同じ送信 ×2」と分かる（[二重送信の防ぎ方](https://github.com/boarnasia/kotlin-core-app#メールlibcoremail)）
- **注文の確定の二重送信**: カートの版と合計が合うときだけ確定し、会員ごとに 1 度に 1 つ。同じ版の再送には先の注文を返すので、連打や別のタブでも注文は 1 つになる（[kotlin-mypage-app の README](https://github.com/boarnasia/kotlin-mypage-app#決めごと)）
- **slot ごとの環境**: `.env` の `LOCAL_SLOT` でポート・ホスト名を決め、`CORE_DB_PATH` の slot の番号もそろえることで、worktree ごとに 5 つまで並べて動かせる。dashboard が slot ごとに、起動しているかと core.db を共有しているかを確かめる
- **OpenSpec で提案から archive まで残した開発の記録**: 各リポジトリの `openspec/changes/archive/` に、変更ごとの提案（なぜ）・設計（代わりの案と理由）・タスク（確かめの結果）がある

---

# kotlin-dashboard-app

Kotlin の EC サイトの試作の、手元の開発用 dashboard。製品にはしない。データは全て架空。

- `apps/dashboard-api`: Spring Boot 4 + Kotlin。127.0.0.1:830N だけで待ち受ける（N は `.env` の `LOCAL_SLOT`）
- `apps/dashboard-web`: React + TypeScript + Tailwind（Vite）。127.0.0.1:530N だけで待ち受け、`/api` を api へ送る
- `ops/compose.yaml`: 手元の入口の Caddy と、メールを受ける Mailpit を Docker で動かす（[Caddy とホスト名](#caddy-とホスト名)・[Mailpit（手元のメール）](#mailpit手元のメール)）
- `ops/Caddyfile`: mypage・admin・dashboard の 3 つのアプリ × 5 つの slot と Mailpit の画面を、https のホスト名で開くための Caddy の設定
- `ops/hosts.sh`: `/etc/hosts` の Kotlin 試作の区間を、`ops/Caddyfile` のホスト名で書き直す

dashboard は lib/core に依存せず、[kotlin-cli-app](https://github.com/boarnasia/kotlin-cli-app) の CLI（`core-cli`）を `--json` で呼ぶ。3 つのリポジトリを同じ階層に置く。仕様は `openspec/specs/` にある。

## 必要なもの

- Gradle を起動するための JDK（`export JAVA_HOME=/opt/homebrew/opt/openjdk`）。ビルドは JDK 25 で、無ければ Gradle が取得する
- Node.js と npm
- https のホスト名で開くときと、アプリのメールを見るときは Docker Desktop 4.97 以上（1024 未満のポートを、パスワードなしで 127.0.0.1 に公開できる版）。Caddy と Mailpit は compose がイメージで動かすので、brew では入れない
- kotlin-cli-app で `./gradlew :apps:cli:installDist` した CLI

## 動かす

```sh
cp -n .env.example .env  # 既存の .env は上書きしない。worktree ごとに LOCAL_SLOT と、CORE_DB_PATH の slot{N} を同じ番号に変える
mkdir -p "$HOME/Library/Application Support/kotlin-sample/slot1"   # 共有の core.db のディレクトリ（slot 1）

# 端末 1: api
export JAVA_HOME=/opt/homebrew/opt/openjdk
./gradlew bootRun

# 端末 2: web
cd apps/dashboard-web
npm install
npm run dev              # http://127.0.0.1:5301/（slot 1）

# https のホスト名で開くとき: Caddy と Mailpit（dashboard の主の worktree の根で。Docker Desktop を起動しておく）
docker compose -f ops/compose.yaml up -d   # https://local1.kotlin-dashboard.yamashita109.com/
```

slot ごとのポートとホスト名:

| `LOCAL_SLOT` | api | web | ホスト名 |
| --- | --- | --- | --- |
| 1（省いたとき） | 8301 | 5301 | `local1.kotlin-dashboard.yamashita109.com` |
| 2〜5 | 830N | 530N | `local{N}.kotlin-dashboard.yamashita109.com` |

`LOCAL_SLOT` は 1〜5 の 1 文字だけ。それ以外（`0`・`6`・`01` など）では、api も web も「LOCAL_SLOT は 1〜5 にしてください（今の値: …）」を出して起動しない。環境変数があれば `.env` より優先される。

### core.db は slot ごとに 1 つ

core.db は、同じ slot の mypage・admin・dashboard・CLI が共有する 1 つの DB（ADR 0003）。slot ごとに `~/Library/Application Support/kotlin-sample/slot{N}/core.db` に置き、各アプリの `.env` の `CORE_DB_PATH` にこのパスを書く。`.env.example` は slot 1 のパスにしてある。

- `CORE_DB_PATH` を書かないと、そのアプリのリポジトリの `./var/core.db` になる。ほかのアプリとは別の DB なので、mypage で登録した会員が admin に見えない
- 値は引用符で囲まない。`Application Support` の空白もそのまま書ける。`~/` はホームのディレクトリに展開する
- アプリごとの DB（mypage.db・admin.db）は、今のまま各 worktree の `var/` に置く
- api は起動したときに、使う core.db の絶対パスをログに 1 行出す（`core.db: /Users/.../kotlin-sample/slot1/core.db`）。共有できているかはここで確かめる

初めての slot では、CLI の画面で `db migrate` → `seed all` の順に実行する。当てる先は共有の core.db なので、同じ slot の mypage・admin のどれかで済ませていれば要らない（`db status` で確かめる）。ディレクトリは先に作っておく。

## 画面

ヘッダーの 6 つで切り替える。選んだ画面は URL のハッシュに残る（`#slots`・`#db/{DB の ID}/{表}`・`#cli`・`#mail/{slot}/{アプリ}/{メールの ID}`・`#accounts`・`#demo`。ハッシュが無ければスロット）。ヘッダーには Caddy（443）と Mailpit（1025・8025）の待ち受けを出す。見た目は画面案に合わせ、文字（IBM Plex Sans JP・JetBrains Mono）は `@fontsource` から配るので、画面を開いても外に通信しない。

| 画面 | 中身 |
| --- | --- |
| スロット | 隣の 3 つのリポジトリの worktree を、`.env` の `LOCAL_SLOT` で slot ごとの枠に並べ、mypage・admin・dashboard を行にする。api・web のポートと Caddy・Mailpit の待ち受けを TCP で確かめ、5 秒ごとに読み直す（タブが隠れている間は止める）。mypage と admin の API・Web を、サービス・アプリ・slot の単位で起動・停止・再起動する（下の「スロットの画面から起動・停止する」）。slot の見出しに、core.db を共有しているか（分かれていれば警告）と、その slot のメールの数を出す。開く・DB を見る・URL のコピー・起動コマンドや worktree を作るコマンドのコピー・起動のログ。状態の名前と右下のボタンからヘルプ（`/slots/help`）を開く。下に seed の代表のアカウントのコピー |
| DB | slot を選び、worktree ごとの DB（mypage は core.db・mypage.db、admin は core.db・admin.db、dashboard は CLI が使う core.db）を読み取り専用で見る。同じファイル（実体のパスで比べる）を指す core.db は「slot N で共有」の 1 行にまとめ、指しているアプリと api が起動中かを札で出す。同じ slot でほかと違う core.db を指すアプリがあれば警告を出し、直す `CORE_DB_PATH=…` の行をコピーできる。列の名前で並べ替え（全ての行にかける）、この頁の行の絞り込み（`/`）、`↑↓` で行を移る、行の詳しい表示と JSON のコピー。パスワードとトークンのハッシュの列は隠す（表では `••••••`、詳しい表示では「（隠す）」） |
| CLI | 対象の core.db を DB の一覧から選び、決めたコマンドだけをボタンで実行する。作り直して seed を入れる（`db reset --yes` → `seed all`、確認あり）・`db migrate`・`db status`・`db reset --yes`（確認あり）・`seed all`・会員・商品・注文・お知らせの一覧・公開中のお知らせ・在庫の履歴。一覧は seed の dashboard 用の管理者 `S-000006` で読む。同じファイルを指す core.db は 1 つの対象にまとめ、それを開いている mypage・admin の api が起動中なら全て警告に出す（止めはしない） |
| メール | dashboard-api が Mailpit を読むだけで中継し、届いたメールを新しい順に出す。slot・アプリで絞る（件数つき）、件名・宛先・注文番号で絞る（`/`）、`↑↓` で移る。同じ Message-ID のメールには「同じ送信 ×N」。選んだメールの差出人・宛先・Message-ID・X-Tags・ジョブ（種類と対象の公開 ID）・本文（text）。ジョブのキー（内部 ID）はメールに無いので出さない。Mailpit が止まっていれば理由と起動のコマンドのコピーを出す。消す・送る・既読にする、はしない |
| アカウント | seed の定義ファイルから、番号・メールアドレス・パスワード・権限・状態を出す。値を押すとコピーし、選んだ slot のログインの URL を開ける |
| デモの手順 | `docs/kotlin-demo.md`（CLI を端末で一通り試す手順。CLI の仕様を変えたら手順を確かめ直す） |

管理者の一覧（`staff list`）は `staff:admin` が要り `S-000006` では読めないので、CLI の画面には無い。管理者は DB の画面とアカウントの画面で見る。

### API

| パス | 中身 |
| --- | --- |
| `GET /api/settings` | 設定（`CORE_CLI_PATH`・`CORE_DB_PATH`・`CORE_SEED_DIR`）の状態 |
| `GET /api/slots` | 3 つのリポジトリの worktree（パス・ブランチ・slot・ポートの待ち受け・DB の ID とパス）、DB の実体のパス）、Caddy と Mailpit（1025・8025）の待ち受け、警告（`DUPLICATE_SLOT`・`REPO_NOT_FOUND`・`GIT_FAILED`）、worktree ごとの API・Web のサービスの状態（`services`）。読むだけで、git の結果は 10 秒使い回す |
| `POST /api/slots/{N}/operations` | mypage・admin の API・Web の起動・停止・再起動。本文は `{"action":"start","targets":["mypage.api"],"worktrees":{"mypage":"/abs/path"}}`。202 で操作の ID を返す。dashboard は対象外 |
| `GET /api/operations/{ID}` | 操作のサービスごとの結果と今の状態 |
| `GET /api/slots/{N}/services/{ID}/log` | dashboard が起動したサービスの直近の起動のログ（伏せたもの、500 行まで） |
| `GET /api/db/sources/{dbId}/tables` | その DB の表の一覧とファイルの大きさ・更新時刻。DB は `/api/slots` の ID だけで選ぶ（パスは受けない） |
| `GET /api/db/sources/{dbId}/tables/{表}/rows` | 行（`limit`・`offset`・`sort`・`order`） |
| `GET /api/cli/commands`・`POST /api/cli/commands/{id}/runs` | CLI のコマンドの一覧と実行。本文の `target` に core の DB の ID を入れると、その core.db に対して実行する（省けば `.env` の `CORE_DB_PATH`） |
| `GET /api/seed-accounts` | seed のアカウント |
| `GET /api/mail/messages` | Mailpit のメールの一覧（500 通まで、新しい順）と、タグから求めた slot・アプリ・種類・ジョブ。Mailpit の `GET /api/v1/messages` だけを読む |
| `GET /api/mail/messages/{id}` | 1 通の X-Tags・Message-ID・本文（text）。既読にしない `GET /api/v1/message/{ID}/raw` を読んで解く（`/api/v1/message/{ID}` と `/view/{ID}.txt` は既読にするので使わない） |

隣のリポジトリは、dashboard の主の worktree（git の共通のディレクトリを持つもの）の親のディレクトリから探す。ほかの worktree の slot と DB のパスは、その worktree の `.env` から求める（無ければ `./var/*.db`。環境変数での上書きは見えない）。Mailpit は `http://127.0.0.1:8025` に固定で（`.env` では変えない）、接続と応答はそれぞれ 1 秒で打ち切る。繋がらなければ 503 の `MAILPIT_UNREACHABLE`・`MAILPIT_TIMEOUT`、Mailpit のエラーは 502 の `MAILPIT_BAD_RESPONSE`。メールアドレスと本文はログに出さない。

### スロットの画面から起動・停止する

1. dashboard の api と web を起動し、スロットの画面を開く（自分の slot に「この画面」の印が付く）
2. 起動したいアプリの行で「起動」「まとめて起動」「残りを起動」、slot の見出しで「一括起動」を押す。状態は起動処理中から稼働中になる。API は初回のビルドで数分かかることがある
3. 起動失敗になったら「ログを見る」で原因を確かめ、直してから「再試行」を押す。結果のうち失敗や断られた理由は slot の枠に出る
4. 止めるときは「停止」「まとめて停止」「一括停止」を押す

- 起動するコマンドは固定で、各リポジトリの README と同じ（API は worktree の根で `./gradlew --no-daemon --console=plain bootRun`、mypage は `:apps:mypage-api:bootRun`。Web は `apps/{アプリ}-web` で `npm run dev`）。Gradle のデーモンを使わないのは、アプリのプロセスを dashboard の子孫にして、停止で残さないため。`npm` は dashboard の api を起動した端末の `PATH` から探す
- 子の環境からは `LOCAL_SLOT`・`CORE_*`・`MYPAGE_*`・`ADMIN_*`・`SPRING_*`・`SERVER_*`・`DASHBOARD_*` を外すので、相手の worktree の `.env` がそのまま使われる
- 端末など dashboard の外で起動したものは「dashboard の外で起動」と出て、停止・再起動しない。起動した端末で止める
- 同じ slot に同じアプリの worktree が 2 つある・ディレクトリが無い・`LOCAL_SLOT` が不正なときは操作できない。画面を開いたあとに worktree が変わっていたら、要求は断られる（読み直してからやり直す）
- 待ち受けまでの上限は API 240 秒・Web 90 秒、停止の猶予は 15 秒。越えたら子孫まで強制で止める（`dashboard.process.api-start-timeout` などのプロパティで変えられる）
- dashboard の api を止めると、dashboard が起動したプロセスも止まる。ログはメモリにだけ持ち、dashboard を起動し直すと消える
- ログはパスワード・トークン・メールアドレス・ホームのパスなどを伏せてから溜める。伏せ字は完全ではないので、人に渡す前に確かめる
- 要求は 127.0.0.1 の dashboard だけが受け、Host と Origin がこの dashboard のもので、`Content-Type: application/json` のものだけを受け付ける

## 決めごと

- 画面からプロセスの起動や停止はしない。コマンドはクリップボードに入れるだけ
- ログインは無い。Host が自分の slot のホスト名（ポートなし。`:443` 付きも断る）か、127.0.0.1・localhost の自分の slot の 830N・530N でない要求は 403（`FORBIDDEN_HOST`）。JSON でない POST は 415（別のサイトから `db reset` を呼ばれないように）
- HMR は Vite の既定のまま。開いたページの場所に繋ぐので、Caddy 越しは wss の 443 番、直接は ws の 530N になる
- CLI はシェルを通さず、引数を配列で渡す。同時に 1 つだけで、実行中のときは 409（`CLI_BUSY`）。60 秒で打ち切る
- CLI には `CORE_DB_PATH`（選んだ対象の core.db。既定は `.env` の core.db）と `CORE_APP_ID=3` を環境変数で渡す
- API の形と失敗のコードは `openspec/specs/dashboard-*/spec.md`

## Caddy とホスト名

Kotlin 試作の 3 つのアプリを、ポートではなくホスト名で分ける（ADR 0007）。Cookie がアプリごと・slot ごとに分かれ、worktree ごとに別の slot で立ち上げられる。Caddy の設定は dashboard のリポジトリだけが持ち、3 つのアプリの 15 個のホスト名と、Mailpit の画面のホスト名 `mail.kotlin-dashboard.yamashita109.com` の 16 個を受ける。

| アプリ（番号） | ホスト名 | api | web |
| --- | --- | --- | --- |
| mypage（1） | `local{N}.kotlin-mypage.yamashita109.com` | 810N | 510N |
| admin（2） | `local{N}.kotlin-admin.yamashita109.com` | 820N | 520N |
| dashboard（3） | `local{N}.kotlin-dashboard.yamashita109.com` | 830N | 530N |
| Mailpit | `mail.kotlin-dashboard.yamashita109.com` | — | 8025 |

- Caddy は `ops/compose.yaml` のコンテナ（`caddy:2.11.9-alpine`）で動く。Mac の側に公開するのは `127.0.0.1` の 80・443 だけで、http は https に転送する。HTTP/3（UDP の 443）は使わない
- `/api/*` は api に、それ以外は web（Vite）に中継する。アプリは今のまま Mac の `127.0.0.1` だけで待ち受け、Caddy はコンテナから `host.docker.internal` で繋ぐ。Host はそのまま（ポートなし）渡す。起動していない slot は 502
- 証明書は Caddy の内部 CA（`tls internal`）。CA と証明書は `~/Library/Application Support/kotlin-caddy` に置き、コンテナの `/data/caddy` に mount する。この場所が無いと、Caddy は起動しない（写し忘れたときに、新しい CA を黙って作らないように）
- compose の project 名は `kotlin-local` に固定している。**dashboard の主の worktree の根で** 動かす（別の worktree から `up` すると、その worktree の `ops/` と `var/mailpit` で作り直される）

### 初めて使うとき（1 回だけ）

1. Docker Desktop を起動する
2. CA を用意する。前に `sudo caddy run` で使っていた CA（`/Library/Application Support/kotlin-caddy`、キーチェーンに `sudo caddy trust` で入れたもの）を、自分の持ち物の場所に写す。同じ CA なので、キーチェーンの登録はやり直さない:

   ```sh
   D="$HOME/Library/Application Support/kotlin-caddy"
   [ -e "$D" ] && echo "もうあります: $D" || {
     sudo cp -Rp "/Library/Application Support/kotlin-caddy" "$D" &&
     sudo chown -R "$(id -u):$(id -g)" "$D" &&
     chmod 700 "$D" &&
     ls -l "$D/pki/authorities/local"
   }
   ```

   前の CA が無い（初めての Mac）ときは、`mkdir -p -m 700 "$D"` で空の場所を作り、`up -d` の後に、Caddy が作った CA をキーチェーンに入れる:

   ```sh
   sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain \
     "$HOME/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt"
   ```

3. `/etc/hosts` を書く。`ops/hosts.sh` が `# BEGIN kotlin-local`〜`# END kotlin-local` の区間だけを、`ops/Caddyfile` のホスト名で書き直す。区間の外は変えない。ただし区間の外に同じホスト名の行（前の README の手順で手で足したもの）があれば、表示してから区間に移す。書く前に `/etc/hosts.kotlin-local.{日時}.bak` に写す:

   ```sh
   ops/hosts.sh --check     # 合うかだけを見る（sudo なし。合えば 0、違えば違いを出して 1）
   sudo ops/hosts.sh        # 書き直す（同じなら書かない。何度実行しても同じ）
   ```

   区間の印が壊れていると（`BEGIN` が 2 つ、`END` が無いなど）、何も書かずに行の番号を出して 2 で終わる。区間を手で直してから、もう一度実行する

4. 起動する（主の worktree の根で）:

   ```sh
   docker compose -f ops/compose.yaml up -d
   docker compose -f ops/compose.yaml ps   # caddy と mailpit が running になる
   ```

   caddy が `Created` のままなら、127.0.0.1 の 80・443 をほかのものが使っている（[80・443 がぶつかるとき](#80443-がぶつかるとき)）

### 起動・停止・ログ

どれも dashboard の主の worktree の根で実行する。

```sh
docker compose -f ops/compose.yaml up -d          # 起動（Docker Desktop を起動し直したときも、止めていなければ自分で戻る）
docker compose -f ops/compose.yaml ps             # 状態
docker compose -f ops/compose.yaml logs -f caddy  # ログ（mailpit も同じ）
docker compose -f ops/compose.yaml stop           # 停止（消すときは down。CA と Mailpit のメールは Mac の側に残る）

# Caddyfile を直したとき: 確かめてから読み直す
docker compose -f ops/compose.yaml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile   # Valid configuration と出る
docker compose -f ops/compose.yaml exec -w /etc/caddy caddy caddy reload
```

- サイトを足したときは、`sudo ops/hosts.sh` も実行する（ホスト名の一覧は Caddyfile から作る）
- slot を 6 個以上にするときは、`ops/Caddyfile` にサイトを足し、`sudo ops/hosts.sh` を実行する
- 80・443・1025・8025 をほかのもの（brew の Caddy・Mailpit、ほかの compose）が使っていると、そのコンテナが起動しない（[80・443 がぶつかるとき](#80443-がぶつかるとき)、brew のものは [古い手順から移る](#古い手順から移る)）
- Mac で `lsof -nP -iTCP:443 -sTCP:LISTEN` を見ると、待ち受けているのは `caddy` ではなく Docker Desktop の `com.docker.backend`。dashboard の画面の「Caddy の待ち受け」もこの TCP を見ている

### 80・443 がぶつかるとき

127.0.0.1 の 80 と 443 をほかの Caddy などが使っていると、`up -d` で `Bind for 127.0.0.1:80 failed: port is already allocated` が出て、caddy のコンテナは `Created` のまま起動しない（mailpit は起動する）。同時には動かさず、Kotlin の Caddy を使う間はそちらを止める。

```sh
lsof -nP -iTCP:443 -sTCP:LISTEN                   # 待ち受けているもの（Docker なら com.docker.backend）
docker ps --format '{{.Names}}\t{{.Ports}}'        # どのコンテナが 127.0.0.1:80・443 を公開しているか
```

例: ほかの compose の Caddy のコンテナ（ここでは `other-caddy`）とぶつかるときは、`docker stop other-caddy` で止めてから `docker compose -f ops/compose.yaml up -d`、戻すときは `docker compose -f ops/compose.yaml stop caddy` の後に `docker start other-caddy`。

ほかのものも `restart: unless-stopped` なら、`docker stop` で止めたままにしておけば、Docker Desktop を起動し直しても戻らない。

### 試すとき

```sh
CA="$HOME/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt"
curl --cacert "$CA" https://local1.kotlin-dashboard.yamashita109.com/api/settings
NODE_EXTRA_CA_CERTS="$CA" node script.mjs        # Node（Playwright なども同じ）
```

- Safari と Chrome はキーチェーンの CA を使うので、そのまま開ける
- Firefox・Node・Java はキーチェーンを使わない。Node は `NODE_EXTRA_CA_CERTS`、curl は `--cacert` にルート証明書を渡す。Firefox は設定で証明書を読み込むか、`security.enterprise_roots.enabled` を true にする
- `~/Library/Application Support/kotlin-caddy` は消さない。消すと Caddy は起動せず、空で作り直すと新しい CA になり、キーチェーンへの登録が要る（上の 2 の後半）

### 古い手順から移る

前は Caddy を `sudo caddy run`、Mailpit を brew の `mailpit` で、端末で起動していた。compose に移るときは、先にそれを止める:

1. `sudo caddy run --config ops/Caddyfile` の端末で Ctrl-C。brew の Mailpit の端末で Ctrl-C
2. `brew services list` に caddy か mailpit が `started` で出たら、`brew services stop caddy`・`brew services stop mailpit`
3. `lsof -nP -iTCP:80 -iTCP:443 -iTCP:1025 -iTCP:8025 -sTCP:LISTEN` で、何も出ないことを確かめる
4. [初めて使うとき](#初めて使うとき1-回だけ) の 1〜4。前の Mailpit の `var/mailpit/mailpit.db` はそのまま compose の Mailpit が読む

brew の caddy・mailpit は消さなくてよい（消すなら `brew uninstall mailpit`）。前の CA の場所（`/Library/Application Support/kotlin-caddy`）も、戻すときのために残しておく。

## Mailpit（手元のメール）

アプリ（mypage など）が送るメールは、手元の SMTP の Mailpit が受ける。実際のメールは送らない。Mailpit は `ops/compose.yaml` のコンテナ（`axllent/mailpit:v1.34.0`）で、3 つのアプリ × 5 つの slot で **1 つだけ** 動かし、どのアプリのどの slot から来たかは `X-Tags` のタグで見分ける。起動と停止は Caddy と一緒（[起動・停止・ログ](#起動停止ログ)）。

| | Mac の側の公開 | 中身 |
| --- | --- | --- |
| SMTP | `127.0.0.1:1025` | アプリの送り先。認証も TLS も無し |
| Web の画面と API | `127.0.0.1:8025` | Caddy 越しは `https://mail.kotlin-dashboard.yamashita109.com/` |

- 送る側は、全てのメールに `X-Tags: {アプリ}, slot-{N}` を付ける（例: `X-Tags: mypage, slot-1`）。アプリは `mypage`・`admin`・`dashboard`、N は `LOCAL_SLOT`。画面や API では `tag:mypage tag:slot-1` で絞る。タグの無いものは `!is:tagged` で探せる
- アドレスの `+`（`taro+test@example.com`）からはタグを付けない（`MP_TAGS_DISABLE=plus-addresses`）
- メールは dashboard の主の worktree の `var/mailpit/mailpit.db` に保存し、コンテナを作り直しても残る。500 件を超えたら古いものから消える。`var/` は git に入らない
- Host が `mail.kotlin-dashboard.yamashita109.com` でも `127.0.0.1`・`localhost` でもない要求は 403（`MP_ALLOWED_HOSTS`。別のサイトから DNS rebinding で読まれないように）
- 外へ通信しない: 版の確かめ・接続元の逆引き・メールの中の外の CSS とフォントを止めている（`ops/compose.yaml` の `MP_*`）。relay・forward・webhook は設定しない。ただし画面の Link check・HTML check・Screenshot を押すと、メールの中の URL へ通信する。試しのメールの URL は `example.com` だけにする
- アプリの側の設定の名前は `SMTP_HOST`（既定 `127.0.0.1`）・`SMTP_PORT`（既定 `1025`）・`MAIL_FROM`。既定のままで Mailpit に届く

### 試しのメールを送って見る

宛先・送り元は `example.com` の架空のものだけにする。

```sh
# SMTP で送る（Mac から、アプリと同じ 127.0.0.1:1025 へ）
printf 'From: no-reply@mypage.example.com\r\nTo: taro@example.com\r\nSubject: test-smtp\r\nX-Tags: mypage, slot-1\r\n\r\nThis is a test.\r\n' \
  | curl -sS --url smtp://127.0.0.1:1025 --mail-from no-reply@mypage.example.com --mail-rcpt taro@example.com --upload-file -

# HTTP の API で送る
curl -sS -X POST http://127.0.0.1:8025/api/v1/send -H 'Content-Type: application/json' \
  -d '{"From":{"Email":"no-reply@admin.example.com"},"To":[{"Email":"hanako@example.com"}],"Subject":"test-api","Text":"This is a test.","Tags":["admin","slot-2"]}'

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
sh ops/hosts_test.sh                             # ops/hosts.sh。/etc/hosts の代わりに一時ファイルを使う
cd apps/dashboard-web && npm test && npm run build   # web（Vitest と型の確認）
```
