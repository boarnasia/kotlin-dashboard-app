# Design

## Context

- 依頼は Asana「Kotlin sample プロジェクト」の 003.01（`/tmp/kotlin-host/mailpit-003-01.md`、2026-11-23）。送り先を Mailpit にすることは上原が決めた。003.02 でメールを足し、003.03 で dashboard に組み込む
- ADR 0007: アプリごとに 5 つの slot、ポートは api `8{アプリ}0N`・web `5{アプリ}0N`（mypage 1・admin 2・dashboard 3）。Caddy は dashboard の `ops/Caddyfile` が持ち、`127.0.0.1` だけで待ち受け、`tls internal` で https にする。`var/` は worktree ごとに別
- Mailpit はこの Mac に入っていない（`which mailpit` で見つからない、2026-11-23）。そのため `mailpit --help` は見られず、引数・API は公式のドキュメント（https://mailpit.axllent.org/docs/ の install・runtime-options・email-storage・smtp・tagging・proxy・api-v1・install/sendmail）と、GitHub の swagger.json（`server/ui/api/v1/swagger.json`）で確かめた（2026-11-23）。最新の版は v1.34.0（2026-11-17）
- ドキュメントで確かめた Mailpit の既定:
  - Web の画面と API は `--listen`（既定 `0.0.0.0:8025`）、SMTP は `--smtp`（既定 `0.0.0.0:1025`）。**どちらも既定は全てのアドレスで待ち受ける**
  - POP3 は `--pop3-auth-file`（か環境変数の資格情報）が無ければ動かない
  - SMTP は既定で認証も暗号化も無し。認証を使うときは、既定では TLS と組で設定しなければならない（`--smtp-auth-allow-insecure` で平文も許せる）
  - 保存は SQLite。`--database` を省くと一時ファイルに置き、終わると消える（メモリだけの保存は無い）。`--database` を指せば、起動し直しても残る。`--max`（既定 500、0 で無制限）を超えた古いものから消す。`--max-age` もある
  - 外への通信: 新しい版の確かめ（GitHub。`--disable-version-check` で止まる）、SMTP の接続元の逆引き（`--smtp-disable-rdns` で止まる）、画面での Link check・HTML check・Screenshot（使ったときだけ）、メールの中の外の CSS とフォント（`--block-remote-css-and-fonts` で止まる。画像と外へのリンクは止まらない）。relay・forward・webhook・SpamAssassin・Rspamd は設定しなければ動かない
  - タグ: `X-Tags` ヘッダー（カンマ区切り）と、宛先・送り元の plus addressing（`name+tag@domain`）で付く。どちらも既定で有効。`--tags-disable plus-addresses,x-tags` で止められる。タグに使える文字は英数字・`-`・`.`・空白・`_`・`@`、1〜100 文字
  - 画面は WebSocket（`/api/events`）で新着を受ける。v1.29.0 からは `Origin` が接続先のホスト名と合わない要求を断るので、逆プロキシは `Host` をそのまま渡す必要がある。Caddy の例は `reverse_proxy` だけ（WebSocket は Caddy が設定なしで中継する）
  - `--allowed-hosts`（v1.31.1 から）: 未設定なら全ての `Host` を受ける
  - API: `GET /api/v1/messages`（`start`・`limit`）、`GET /api/v1/search?query=…`（`tag:`・`from:`・`to:`・`subject:` など）、`GET /api/v1/message/{ID}`、`DELETE /api/v1/messages`（`IDs` を省くと全て消す）、`POST /api/v1/send`（JSON。`From`・`To`・`Subject`・`Text`・`HTML`・`Tags`・`Headers` など）、`GET /api/v1/info`
  - `mailpit sendmail [flags] [recipients] < message`。`-S` は SMTP の宛先（既定 `localhost:1025`）、`-f` は envelope の送り元
- `.gitignore` に `/var/`・`*.db`・`*.db-wal`・`*.db-shm` がある

## Goals / Non-Goals

**Goals:**

- どの worktree・どの slot のアプリも、同じ宛先（`127.0.0.1:1025`）に送れば Mailpit に届き、どのアプリのどの slot から来たかを画面と API で見分けられる
- Mailpit がこの Mac の外から届かず、外へも通信しない
- 003.03 で dashboard が Mailpit の API を 1 か所だけ見ればよい形にする

**Non-Goals:**

- アプリの送信の実装・メールの文面（003.02）
- dashboard の画面・API への組み込み（003.03）。スロットの画面で Mailpit の待ち受けを確かめることも 003.03 で決める
- dashboard からの Mailpit の起動と停止（ADR 0007 の決めごとと同じく、しない）
- 外への中継（relay・forward）

## Decisions

### 1. slot との関係: 1 つの Mailpit を共有する（推奨）

| | A. slot ごとに 1 つずつ | B. 1 つを共有（推奨） |
|---|---|---|
| ポート | 新しい帯が要る。例: アプリの番号 9 を当て、SMTP `190N`・Web `890N`（`8{アプリ}0N`・`5{アプリ}0N` と重ならない） | `1025`・`8025` の 2 つだけ（Mailpit の既定。ADR 0007 の帯と重ならない） |
| 起動の手間 | 使う slot の数だけ起動する。slot を変えるたびに、どれを起動したかを気にする | 1 回起動すれば、全ての slot とアプリが使える |
| hosts と Caddy | 5 つのホスト名と 5 行 | 1 つのホスト名と 1 行 |
| dashboard（003.03）からの見え方 | slot ごとに別の API を呼んで並べる。止まっている slot の扱いが要る | 1 つの API を `tag:slot-N` で絞る。全ての slot を並べて見るのも 1 回の呼び出し |
| データの分かれ方 | DB が slot ごとに分かれる。消すときも slot ごと | 1 つの DB に混ざる。分けるのはタグ。消すときは `DELETE /api/v1/search?query=tag:slot-2` のように絞る |
| 見分けの誤り | 起こらない（ポートで分かれる） | 送る側がタグを付け忘れると、どこからか分からない（下の決まりで防ぐ） |

推奨は B。試作の手元の環境で、メールは確かめのためにだけ見る。起動の手間と hosts・Caddy の行が少なく、003.03 でも 1 か所を見ればよい。データが混ざる点は、タグで十分に分けられる。

**見分け方**: 送る側（アプリ）は、全てのメールに `X-Tags: {アプリ}, slot-{N}` を付ける（例: `X-Tags: mypage, slot-1`）。アプリは `mypage`・`admin`・`dashboard`、N は `LOCAL_SLOT`。`.env` で別に受け取らず、アプリが自分の名前と `LOCAL_SLOT` から作る（slot とずれないように）。検索は `tag:mypage tag:slot-1`。

- 代わりに考えたもの: 送り元のアドレス（`no-reply+mypage+slot-1@example.com` の plus addressing でもタグになる）。送り元を見る人に slot が見えてしまい、文面の確かめの邪魔になる。また、宛先の plus addressing（試しの会員のアドレスに `+` が入る）でも意図しないタグが付く。そこで `--tags-disable plus-addresses` で plus addressing のタグを止め、タグは `X-Tags` だけから付くようにする
- 代わりに考えたもの: 独自のヘッダー（`X-Kotlin-Slot` など）と `--tags-config` のフィルター。フィルターはヘッダーにも当たるが、決まりが 2 か所（アプリと Mailpit の設定）に分かれる。`X-Tags` なら送る側だけで決まる
- `--label kotlin-local` を付け、画面に共有の Mailpit であることを出す

### 2. 待ち受け・認証・TLS

- `--listen 127.0.0.1:8025`・`--smtp 127.0.0.1:1025` を必ず付ける。既定は `0.0.0.0` なので、省くと LAN から届く
- POP3 は資格情報を渡さないので動かない（何も付けない）
- SMTP の認証と TLS は使わない。理由: 待ち受けは `127.0.0.1` だけで、届くのはこの Mac の中だけ。中身は架空の試しのメールだけ。Mailpit の既定も認証と暗号化なし。アプリの側も、認証と TLS の設定が要らない（`spring.mail` などの既定のまま送れる）
- `--allowed-hosts mail.kotlin-dashboard.yamashita109.com` を付ける。未設定だと全ての `Host` を受けるので、ブラウザで開いた別のサイトから DNS rebinding で `127.0.0.1:8025` の API を読まれうる（dashboard の api が Host を確かめるのと同じ理由）。ドキュメント（configuration/http の「DNS rebinding mitigation」、2026-11-23 に確認）では、値はカンマ区切りの `Host` の一覧で、ポートの無い項目はどのポートにも当たり、一覧の外の `Host` は API と WebSocket で 403 になる。`localhost`・`127.0.0.1`・`::1` と IP アドレスの `Host` は常に許されるので、直接の接続（`127.0.0.1:8025`）のための項目は要らない。`mailpit --help` での確かめは Mailpit が入ってから行う

### 3. Caddy

- ホスト名は `mail.kotlin-dashboard.yamashita109.com`（推奨）。Caddy と Mailpit の起動の手順を持つのが dashboard のリポジトリなので、dashboard の名前の下に置く。slot に属さないので `local{N}` は付けない。代わりの案: `local.kotlin-mail.yamashita109.com`（アプリと同じ `kotlin-{名前}` の形にそろう）
- hosts に足す行: `127.0.0.1 mail.kotlin-dashboard.yamashita109.com`
- Caddyfile に足すもの:

  ```caddyfile
  # Mailpit（003.01。slot によらず 1 つ）: Web の画面と API 8025
  mail.kotlin-dashboard.yamashita109.com {
  	tls internal
  	reverse_proxy 127.0.0.1:8025
  }
  ```

- `reverse_proxy` は `Host` を変えずに渡し、WebSocket の upgrade も設定なしで中継する（Caddy のドキュメント、Mailpit の proxy の頁の Caddy の例も同じ）。Mailpit の `Origin` の確かめは、ブラウザの `Origin`（`https://mail.kotlin-dashboard.yamashita109.com`）と、渡された `Host` が合うので通るはず。実装のときに、画面を開いたまま試しのメールを送り、再読み込みなしで一覧に出ること（`/api/events` が 101 になること）を確かめる
- `--webroot` は既定の `/` のまま（ホスト名を分けるので、パスの下に置かない）
- `default_bind 127.0.0.1`・`tls internal` は今の全体の設定がそのまま当たる
- Mailpit が止まっているときは 502 になる（今の slot と同じ）

### 4. データ

- 保存する。`--database ./var/mailpit/mailpit.db`（dashboard の主の worktree の根から起動する）。理由: Mailpit を起動し直しても、003.02 で送ったメールを見直せる。代わりに考えたもの: `--database` を省く（一時ファイルで、止めると消える。毎回まっさらにしたいならこちら）
- 件数の上限は `--max 500`（Mailpit の既定と同じ。引数に書いて、読めばわかるようにする）。日数の上限（`--max-age`）は付けない
- 置き場所は `var/mailpit/`。`.gitignore` の `/var/` と `*.db*` で git に入らない。DB の WAL のファイル（`-wal`・`-shm`）も同じディレクトリにできるので、ディレクトリを分ける
- 主の worktree に固定する理由: `var/` は worktree ごとに別なので、別の worktree から起動すると別の DB になる。共有の Mailpit は 1 つなので、置き場所も 1 つにそろえる

### 5. 起動と停止

- 導入: `brew install mailpit`。`brew services start mailpit` は使わない（既定の `0.0.0.0` で待ち受け、この change の引数が付かないため）
- 起動（端末を 1 つ使う。dashboard の主の worktree の根で）:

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

- 止め方: その端末で Ctrl-C。sudo は要らない（1025・8025 は 1024 より上）
- Orca のターミナルでの例（meta の手順書に写す）: Orca でターミナルを 1 つ開き、`cd ~/dev/github.com/boarnasia/kotlin-dashboard-app`（dashboard の主の worktree）に移ってから、上と同じコマンドを実行する。止めるときはそのターミナルで Ctrl-C。Caddy（sudo）とは別のターミナルにする
- コマンドは README に書くだけにし、スクリプトは置かない。代わりに考えたもの: `ops/mailpit.sh`（引数が 1 か所にまとまるが、Caddy の起動もコマンドを README に書く形なので、そろえる）

### 6. アプリの側の設定（案。実装は 003.02）

| 名前 | 既定 | 中身 |
|---|---|---|
| `SMTP_HOST` | `127.0.0.1` | SMTP の宛先のホスト |
| `SMTP_PORT` | `1025` | SMTP の宛先のポート |
| `MAIL_FROM` | `no-reply@{アプリ}.example.com`（例: `no-reply@mypage.example.com`） | 送り元のアドレス |

- 認証と TLS の設定は持たない（2 のとおり）。Spring Boot のアプリなら `spring.mail.host=${SMTP_HOST:127.0.0.1}` のように写す
- `X-Tags` はアプリが `LOCAL_SLOT` から作る（1 のとおり）。`.env` には置かない
- 既定値だけで Mailpit に届くので、`.env` に書かなくても動く

### 7. 確かめ方

宛先・送り元・本文は試し用の架空のもの（`example.com`）だけにする。

1. 待ち受け: `lsof -nP -iTCP -sTCP:LISTEN | grep -i mailpit` で `127.0.0.1:1025` と `127.0.0.1:8025` だけ
2. SMTP で送る（`mailpit sendmail`）:

   ```sh
   printf 'From: no-reply@mypage.example.com\nTo: taro@example.com\nSubject: 試しのメール（SMTP）\nX-Tags: mypage, slot-1\n\nこれは試しのメールです。\n' \
     | mailpit sendmail -S 127.0.0.1:1025 -f no-reply@mypage.example.com taro@example.com
   ```

3. HTTP の API で送る:

   ```sh
   curl -sS -X POST http://127.0.0.1:8025/api/v1/send -H 'Content-Type: application/json' \
     -d '{"From":{"Email":"no-reply@admin.example.com"},"To":[{"Email":"hanako@example.com"}],"Subject":"試しのメール（API）","Text":"これは試しのメールです。","Tags":["admin","slot-2"]}'
   ```

4. API で見る: `curl -sS 'http://127.0.0.1:8025/api/v1/search?query=tag:slot-1'` で 2 の 1 通だけ、`tag:admin` で 3 の 1 通だけが返る
5. 画面で見る: `https://mail.kotlin-dashboard.yamashita109.com/` を開き、2 通とタグが見える。開いたまま 2 をもう一度実行し、再読み込みせずに一覧に増える（WebSocket が Caddy を通る）
6. 後片付け: `curl -sS -X DELETE http://127.0.0.1:8025/api/v1/messages`（`IDs` を省くと全て消える）

## Risks / Trade-offs

- [送る側がタグを付け忘れると、どの slot からか分からない] → 003.02 の spec に「全てのメールに `X-Tags` を付ける」を入れる。Mailpit の画面でタグの無いものは `!is:tagged` で探せる
- [1025・8025 は Mailpit の既定なので、ほかの用途の Mailpit や `brew services` の Mailpit とぶつかる] → README に、ぶつかったら先に動いている方を止めることと、`brew services` を使わないことを書く
- [`--allowed-hosts` は v1.31.1 から。それより古い版では起動しない] → README に、v1.31.1 以上が要ることを書く
- [Link check・HTML check・Screenshot を画面で押すと、メールの中の URL へ通信する] → 試しのメールの URL は `example.com` だけにする。README に、押すと外へ通信することを書く
- [主の worktree 以外から起動すると、別の DB ができる] → README に、主の worktree の根で起動することを書く
- [WebSocket が Caddy 越しに通らない] → 実装のときに確かめ、通らなければ報告する

## Migration Plan

1. 上原が `brew install mailpit` をし、hosts に 1 行足す
2. この change を入れる（`ops/Caddyfile` と README）。Caddy は起動し直すか `caddy reload` する
3. README の手順で Mailpit を起動し、7 の手順で確かめる
4. 戻すときは、この change の commit を戻し、hosts の行と `var/mailpit/` を消す

## 決まったこと（2026-11-23、上原）

1. Mailpit は 1 つだけ動かし、全ての slot とアプリで共有する。slot とアプリは `X-Tags`（例: `mypage, slot-1`）で見分ける
2. ホスト名は `mail.kotlin-dashboard.yamashita109.com`。hosts の行は `127.0.0.1 mail.kotlin-dashboard.yamashita109.com`
3. 保存する。dashboard の主の worktree の `var/mailpit/mailpit.db`、上限 500 件。git に入れない
4. ポートは既定の 1025（SMTP）と 8025（Web）
