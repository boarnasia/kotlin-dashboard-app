# Proposal

## Why

003.02 で、mypage の会員登録完了メールと注文確認メールを足す。送り先は、手元の SMTP の Mailpit にすると決まった（上原）。実際のメールは送らない。Caddy の設定と手元の開発環境の手順は dashboard のリポジトリが持っているので（ADR 0007）、Mailpit の起動のしかた・待ち受け・Caddy の入口・データの置き場所も、このリポジトリで決めて README に書く。アプリの側の送信（003.02）と dashboard への組み込み（003.03）の前に、受け口を先に用意する。

## What Changes

- Mailpit を、3 つのアプリ × 5 つの slot で **1 つだけ** 動かす（共有）。どのアプリのどの slot から届いたかは、送る側が付ける `X-Tags` ヘッダーのタグ（`mypage`・`slot-1` のように、アプリと slot の 2 つ）で見分ける
- Mailpit の待ち受けは `127.0.0.1` だけにする。SMTP は `127.0.0.1:1025`、Web の画面と API は `127.0.0.1:8025`（どちらも Mailpit の既定のポート。ADR 0007 の `8{アプリ}0N`・`5{アプリ}0N` と重ならない）。SMTP の認証と TLS は使わない。POP3 は使わない
- 外へ通信しない: relay・forward・webhook・SpamAssassin・Rspamd を設定せず、新しい版の確かめ（GitHub への通信）を `--disable-version-check` で止め、SMTP の接続元の逆引きを `--smtp-disable-rdns` で止め、メールの中の外の CSS とフォントを `--block-remote-css-and-fonts` で読まない
- メールは、dashboard の主の worktree の `var/mailpit/mailpit.db`（SQLite。git に入れない）に保存し、起動し直しても残す。件数の上限は 500（Mailpit の既定と同じ値を引数で明示する）
- `ops/Caddyfile` に、Mailpit の Web の画面のホスト名 `mail.kotlin-dashboard.yamashita109.com` を足し、`127.0.0.1:8025` に中継する（WebSocket の `/api/events` も中継する）。hosts に 1 行足す
- README に、brew での導入、起動のコマンド（Orca のターミナルでの例も）、止め方、hosts の行、試しのメールを送って画面と API で見る手順を書く
- アプリの側が `.env` で受け取る SMTP の設定の名前と既定値の案（`SMTP_HOST=127.0.0.1`・`SMTP_PORT=1025`・`MAIL_FROM`）を design に書く。実装は 003.02

入れないもの: アプリ（mypage など）からの送信の実装（003.02）。dashboard の画面・API への Mailpit の組み込み（003.03）。Mailpit の導入（`brew install`）と起動（上原が slot 1 で行う）。Mailpit から外への中継（relay）。

## Capabilities

### New Capabilities

- `dashboard-local-mail`: 手元の Mailpit の起動の決まり（待ち受けるアドレスとポート、外へ通信しないこと、認証と TLS を使わないこと、保存場所と件数の上限）、送り元のアプリと slot の見分け方（タグ）、README の手順と確かめ方

### Modified Capabilities

- `dashboard-local-proxy`: Mailpit の Web の画面のホスト名を受け、`127.0.0.1:8025` に中継する要件を足す

## Impact

- 文書: `README.md`（Mailpit の節、hosts の 16 行目、「15 個のホスト名」の書き方）
- 設定: `ops/Caddyfile`（サイトを 1 つ足す）
- 新しいファイル: なし（起動は README のコマンドで行う。`var/mailpit/` は起動の前に作る）
- コード: なし（api・web は変えない）
- 手元の環境: Homebrew の `mailpit`（2026-11-23 時点の最新は v1.34.0、2026-11-17 公開）、hosts の 1 行。どちらも上原が用意する
- 関係するリポジトリ: kotlin-mypage-app（003.02 で送信を足すときに、この change の SMTP の宛先と `X-Tags` の決まりに合わせる）。admin も送るなら同じ決まりにする
