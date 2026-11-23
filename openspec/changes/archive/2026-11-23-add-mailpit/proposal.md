# Proposal

## Why

次のメールの送信を足す作業で、mypage の会員登録完了メールと注文確認メールを足す。送り先は、手元の SMTP の Mailpit にすると決まった（上原）。実際のメールは送らない。Caddy の設定と手元の開発環境の手順は dashboard のリポジトリが持っているので（ADR 0007）、Mailpit も、このリポジトリで決めて README に書く。

この change は、最初は Mailpit を brew で入れ、Caddy と同じく端末で手で起動する形で実装した（c393ccd）。その後、上原が次のように決めた（2026-11-23）:

- Caddy と Mailpit を docker compose（Docker Desktop）で動かす。端末を 2 つ使い、片方で `sudo caddy run` を続ける手間と、引数の多い Mailpit の起動のコマンドを無くすため
- `/etc/hosts` の行を、スクリプトで印を付けた区間の中だけ書き直す。手で 16 行を足す手順を無くし、Caddyfile との食い違いを防ぐため

この change を取り下げずに広げる。

## What Changes

- **Mailpit**: 3 つのアプリ × 5 つの slot で 1 つだけ動かす（共有）。どのアプリのどの slot から届いたかは、送る側が付ける `X-Tags`（`mypage, slot-1` のように、アプリと slot）で見分ける。SMTP は `1025`、Web の画面と API は `8025`。認証と TLS は使わない。外へ通信しない（relay・forward・webhook を設定せず、版の確かめ・逆引き・外の CSS とフォントを止める）。メールは dashboard の主の worktree の `var/mailpit/mailpit.db` に、上限 500 件で保存する
- **compose**: `ops/compose.yaml` を足す。Caddy（`caddy:2.11.9-alpine`）と Mailpit（`axllent/mailpit:v1.34.0`）の 2 つ。Mac の側に公開するのは `127.0.0.1` の 80・443・1025・8025 だけ。起動は `docker compose -f ops/compose.yaml up -d`
- **BREAKING** Caddy を Mac の上の `sudo caddy run` から、compose のコンテナに移す。各アプリへの中継先を `127.0.0.1:{ポート}` から `host.docker.internal:{ポート}` に変える。アプリは今のまま Mac の `127.0.0.1` だけで待ち受ける。Mailpit へは compose のサービス名（`mailpit:8025`）で繋ぐ。コンテナの中では全てのアドレスで待ち受け、公開を `127.0.0.1` に絞るので、`default_bind 127.0.0.1` と空の `http://` の区画を外す
- **BREAKING** Caddy の CA の置き場所: 今の `/Library/Application Support/kotlin-caddy` の CA を使い続ける（キーチェーンの登録をやり直さない）。1 回だけ sudo で `~/Library/Application Support/kotlin-caddy` に写して持ち主を自分にし、そこを mount する。ルート証明書のパスが変わる
- `ops/Caddyfile` に、Mailpit の画面のホスト名 `mail.kotlin-dashboard.yamashita109.com` を足す
- **hosts**: `ops/hosts.sh` を足す。`ops/Caddyfile` のサイトのアドレスからホスト名の一覧を作り、`/etc/hosts` の `# BEGIN kotlin-local`〜`# END kotlin-local` の区間だけを書き直す。何度実行しても同じになる。`--check` は一般のユーザーで、合うかだけを見る。区間の外の Kotlin 試作の行は、表示してから区間に移す。書く前にバックアップを取る。テストは一時ファイルで行う
- README とデモの手順の写し（`docs/kotlin-demo.md`）の Caddy と Mailpit の手順を、compose と `ops/hosts.sh` の形に書き直す。brew の mailpit と `sudo caddy run`・`sudo caddy trust`・root.crt の権限の手順は消し、古いものを止める手順だけを残す
- アプリの側が `.env` で受け取る SMTP の設定の名前と既定値の案（`SMTP_HOST=127.0.0.1`・`SMTP_PORT=1025`・`MAIL_FROM`）を design に書く。実装はメールの送信を足す作業

入れないもの: アプリからの送信の実装（メールの送信を足す作業）。dashboard の画面・API への Mailpit の組み込み（dashboard にメールの画面を足す作業）。dashboard の画面からのコンテナの起動と停止。Docker Desktop の導入と起動・コンテナの起動・sudo・hosts の書き換えの実行（上原が行う。手順は README に書く）。admin・mypage のリポジトリの変更。

## Capabilities

### New Capabilities

- `dashboard-local-mail`: 手元の Mailpit の決まり（compose のサービス、公開するアドレスとポート、外へ通信しないこと、認証と TLS を使わないこと、保存場所と件数の上限）、送り元のアプリと slot の見分け方（タグ）、README の手順と確かめ方
- `dashboard-local-hosts`: `ops/hosts.sh` の決まり（ホスト名の一覧の出どころ、印を付けた区間だけを書き直すこと、何度実行しても同じになること、`--check`、区間の外の行の移し方、バックアップ、壊れた区間の扱い）

### Modified Capabilities

- `dashboard-local-proxy`: Caddy を compose で動かす（公開は `127.0.0.1` の 80・443 だけ）、アプリへの中継先を `host.docker.internal` にする、確かめのコマンド、CA の置き場所、Mailpit の画面のホスト名を足す

## Impact

- 新しいファイル: `ops/compose.yaml`・`ops/hosts.sh`・`ops/hosts_test.sh`
- 設定: `ops/Caddyfile`（全体の設定、15 個の中継先、Mailpit のサイト）
- 文書: `README.md`（Caddy・hosts・Mailpit の節、必要なもの、テスト）、`docs/kotlin-demo.md`（Caddy の起動の 1 行。原本は上原が直す）
- コード: なし（api・web は変えない）。dashboard の slot の画面は今のまま `127.0.0.1:443` の TCP の待ち受けを見る（design の「dashboard の slot の画面」）
- 手元の環境: Docker Desktop 4.98.0（`docker compose` v5.6.1、2026-11-23 に確認）。brew の mailpit と `sudo caddy run` は使わなくなる。CA を写すのに sudo が 1 回要る
- 関係するもの: ADR 0007 の「Caddy」と「帰結」（`sudo`・`caddy trust`・hosts を手で編集）は、この change と合わなくなる。meta で ADR 0008 を作り、その部分を置き換える（上原）。kotlin-mypage-app はメールの送信を足す作業で、この change の SMTP の宛先と `X-Tags` の決まりに合わせる
