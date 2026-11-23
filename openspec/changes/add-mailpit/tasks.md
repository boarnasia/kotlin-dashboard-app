# Tasks

2026-11-23 に上原の承認を得た（判断が要る点は design.md の「決まったこと」のとおり）。

Mailpit の導入（`brew install mailpit`）と hosts の行は上原が行う。Mailpit を使う確かめは、入った後に行う。

## 1. Mailpit の引数を確かめる（dashboard-local-mail）

- [ ] 1.1 `mailpit version` と `mailpit --help` で、design の引数（`--listen`・`--smtp`・`--database`・`--max`・`--label`・`--allowed-hosts`・`--tags-disable`・`--disable-version-check`・`--smtp-disable-rdns`・`--block-remote-css-and-fonts`）があることと、`--allowed-hosts` の書き方を確かめる。違えば design を直して報告する
- [ ] 1.2 `mailpit sendmail -h` で `-S`・`-f` を確かめる

## 2. Caddy（dashboard-local-proxy）

- [x] 2.1 `ops/Caddyfile` に `mail.kotlin-dashboard.yamashita109.com` のサイトを design のとおりに足し、`caddy fmt`・`caddy adapt` で経路と待ち受けを確かめる。本物の `sudo caddy validate --config ops/Caddyfile` は sudo が使えれば通し、使えなければ上原に渡す
- [x] 2.2 Mailpit を止めたまま、ポートと保存先だけを差し替えた Caddyfile の写し（18080・18443）で、Mailpit のホスト名が 502 になることを確かめる

2026-11-23 の確かめ: `caddy fmt` は差分なし。`caddy adapt` で、`mail.kotlin-dashboard.yamashita109.com` が `127.0.0.1:8025` への `reverse_proxy` になり、待ち受けは `127.0.0.1:443`・`127.0.0.1:80` だけ。一般のユーザーの `caddy validate --config ops/Caddyfile` は、保存先の `root.key` を読めずに失敗する（`permission denied`。今の仕様のとおり root が要る）。sudo は使わず、保存先とポートだけを差し替えた写しで `Valid configuration`。写しを起動し、`--connect-to` で Mailpit のホスト名を開くと、Mailpit が止まっている状態で https は 502、http は 308 で https に転送。`sudo caddy validate --config ops/Caddyfile` と 443 番での確かめは上原に渡す。

## 3. Mailpit の起動と確かめ（dashboard-local-mail）

- [ ] 3.1 主の worktree の根で `mkdir -p var/mailpit` をし、design の起動のコマンドで Mailpit を起動する。`lsof` で `127.0.0.1:1025`・`127.0.0.1:8025` だけで待ち受けていることを確かめる
- [ ] 3.2 design の 7 の手順で、`mailpit sendmail` と `POST /api/v1/send` で試しのメールを送り、`GET /api/v1/messages`・`GET /api/v1/search?query=tag:slot-1` で見える。宛先 `taro+test@example.com` のメールに `test` のタグが付かないことを確かめる
- [ ] 3.3 Caddy を通して `https://mail.kotlin-dashboard.yamashita109.com/` が開き、`/api/events` の WebSocket が 101 になり、新着が再読み込みなしで出ることを確かめる（443 番が使えなければ 2.2 の写しと curl の `--connect-to`、Node のスクリプトで確かめ、ブラウザでの確かめは上原に渡す）
- [ ] 3.4 `--allowed-hosts` で、`Host: evil.example.com` の要求を Mailpit が断ることを curl で確かめる
- [ ] 3.5 Mailpit を止めて起動し直し、メールが残っていることと、`git status` に `var/mailpit/` が出ないことを確かめる。最後に `DELETE /api/v1/messages` で試しのメールを消す

## 4. 文書

- [x] 4.1 README に「Mailpit（手元のメール）」の節を足す: 共有の 1 つであること、ポートとホスト名、タグの決まり（`X-Tags: {アプリ}, slot-{N}`）、`brew install mailpit`（`brew services` は使わない）、起動のコマンド（主の worktree の根で）、Orca のターミナルでの例、止め方、試しのメールの送り方と見方、画面の Link check などは外へ通信すること、ぶつかったとき
- [x] 4.2 README の Caddy の節の hosts に `mail.kotlin-dashboard.yamashita109.com` の行を足し、「15 個のホスト名」の書き方を直す。冒頭のファイルの一覧の `ops/Caddyfile` の説明に Mailpit を足す

2026-11-23 の確かめ: README の hosts の行は 16 行。`var/mailpit/mailpit.db` と `-wal` は `.gitignore` の `/var/` で git に入らない（`git check-ignore` で確かめた）ので、`.gitignore` は変えていない。

## Workflow follow-up

- `openspec validate add-mailpit --strict` を通してから archive する
- archive の後、`openspec validate --all --strict` を通し、`openspec/specs/dashboard-local-mail`・`dashboard-local-proxy` に差分が入ったことを確かめる
