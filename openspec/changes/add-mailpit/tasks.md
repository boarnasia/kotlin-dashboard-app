# Tasks

2026-11-23 に、Caddy と Mailpit を compose に、hosts をスクリプトに広げた（`/tmp/kotlin-host/compose-hosts.md`）。広げた版も同じ日に上原の承認を得た（design.md の「決まったこと」の 5〜11）。

前の版（brew の Mailpit と `sudo caddy run`）で済ませたこと（c393ccd）: `ops/Caddyfile` に Mailpit のサイトを足した（中継先は `127.0.0.1:8025`）。README に brew の Mailpit の節と hosts の 16 行を書いた。保存先とポートを差し替えた Caddy の写しで、Mailpit のホスト名が止まっているときに 502、http が 308 で https に転送されることを確かめた。下の tasks で、これらを compose の形に書き直す。

Docker Desktop の起動・コンテナの起動・sudo・hosts の書き換えは、上原が行うか、改めて指示があってから行う。それが要る tasks には「（上原）」か「（指示の後）」と書く。

## 1. 前提を確かめる（実装の前に。届かなければ止めて報告）

- [x] 1.1 （指示の後）Docker Desktop を起動した状態で、Mac の `127.0.0.1` だけで待ち受ける試しのサーバー（`python3 -m http.server --bind 127.0.0.1 18999` を一時ディレクトリで）を立て、`docker run --rm caddy:2.11.9-alpine wget -qO- http://host.docker.internal:18999/` で届くかを確かめる。終わったら試しのサーバーを止める。届かなければ止めて、design の 7 の「届かないとき」の案を報告する
- [x] 1.2 （上原）README の手順で、今の CA を `~/Library/Application Support/kotlin-caddy` に写し、持ち主を自分にする。`ls -l "$HOME/Library/Application Support/kotlin-caddy/pki/authorities/local"` で、root.crt と root.key が自分の持ち物になっていることを確かめる
- [x] 1.3 `docker compose -f ops/compose.yaml config` で、bind mount の相対パス（`./`・`../var/mailpit`）が主の worktree の `ops/` と `var/mailpit` の絶対パスに解かれ、project 名が `kotlin-local` になることを確かめる（Docker Desktop が止まっていても動く）

## 2. compose と Caddyfile（dashboard-local-proxy・dashboard-local-mail）

- [x] 2.1 `ops/compose.yaml` を design の 1 のとおりに書く（版の固定、`127.0.0.1` だけの公開、Mailpit の `MP_*`、`../var/mailpit` の bind mount、CA は `${HOME}/Library/Application Support/kotlin-caddy` の bind mount、`name: kotlin-local`）。`docker compose config` で、公開のアドレスが全て `127.0.0.1`、Mailpit に relay・forward・webhook・SpamAssassin・Rspamd の設定が無いことを確かめる
- [x] 2.2 `ops/Caddyfile` を design の 2 のとおりに直す（`default_bind` と空の `http://` を外す、`storage file_system /data/caddy`、`protocols h1 h2`、15 個の中継先を `host.docker.internal`、Mailpit を `mailpit:8025`、頭のコメント）。`caddy fmt` で整え、`caddy adapt` で 16 個の経路・中継先・HTTP/3 を広告しないことを確かめる
- [x] 2.3 （指示の後）`docker compose -f ops/compose.yaml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile` が `Valid configuration` で 0 になる
- [x] 2.4 （指示の後）`up -d` で起動し、`lsof -nP -iTCP:80 -iTCP:443 -iTCP:1025 -iTCP:8025 -iTCP:2019 -sTCP:LISTEN` で `127.0.0.1` の 4 つだけで、2019 番が無いことを確かめる。`stop` の後に `127.0.0.1:443` に繋がらないことを確かめる。（中の Caddy が起動し直しを繰り返す間の見え方は、下の「確かめていないこと」に移した）

2026-11-23 の確かめ（Docker Desktop は止まったまま）: `docker compose -f ops/compose.yaml config` が 0 で通り、project 名は `kotlin-local`、bind mount は主の worktree の `ops`・`var/mailpit` と `~/Library/Application Support/kotlin-caddy`（`create_host_path: false`）の絶対パスに解かれ、公開は全て `host_ip: 127.0.0.1`、Mailpit の環境変数に relay・forward・webhook・SpamAssassin・Rspamd は無い。手元の Caddy v2.11.9（イメージと同じ版）で `caddy fmt` は差分なし、`caddy adapt` で、storage が `/data/caddy`、待ち受けは `:443`（コンテナの中）、protocols は `h1`・`h2`、16 個の経路の中継先は 15 個が `host.docker.internal:{api}`・`host.docker.internal:{web}`、Mailpit が `mailpit:8025`。2.3・2.4 は上原が行う。

## 3. Mailpit の確かめ（dashboard-local-mail）

- [x] 3.1 （指示の後）`docker compose -f ops/compose.yaml exec mailpit /mailpit --help` で、`MP_*` の名前と版（v1.34.0）を確かめる。`MP_ALLOWED_HOSTS` の書き方がドキュメントのとおりかも見る
- [x] 3.2 （指示の後）README の手順で、SMTP（コンテナの `mailpit sendmail` か Mac の上からの SMTP）と `POST /api/v1/send` で試しのメール（`example.com`、`X-Tags: mypage, slot-1` と `admin, slot-2`）を送り、`GET /api/v1/messages`・`GET /api/v1/search?query=tag:slot-1` で見える。宛先 `taro+test@example.com` に `test` のタグが付かない
- [x] 3.3 （指示の後）`Host: evil.example.com` の API の要求が 403、`127.0.0.1:8025` の直接の要求が 200 になる
- [x] 3.4 （指示の後）外へ通信しないこと: `docker compose config` の環境変数と、起動のログに版の確かめが出ないことで示す
- [x] 3.5 （指示の後）`down` と `up -d` の後もメールが残り、`git status` に `var/mailpit/` が出ない。最後に `DELETE /api/v1/messages` で試しのメールを消す

## 4. hosts のスクリプト（dashboard-local-hosts）

テストを先に書き、実装して通す。`/etc/hosts` には触れない。

- [x] 4.1 `ops/hosts_test.sh` を書く（design の 4 のテストの例: 区間が無い・古い・壊れた 4 つの形・区間の外の行と見出し・一覧に無い `kotlin-` の行・2 回目・`--check`・バックアップ・書けないとき・一覧が 16 個）。`HOSTS_FILE` に一時ファイルを渡す
- [x] 4.2 `ops/hosts.sh` を `/bin/sh` と標準の `awk`・`grep` で書く（一覧を Caddyfile から作る、区間の書き直し、移す行の表示、警告、バックアップ、流し込みで書く、壊れた区間は 2、`--check`、書けないときに sudo を促す）。`sh ops/hosts_test.sh` が通る
- [x] 4.3 一般のユーザーで `ops/hosts.sh --check` を本物の `/etc/hosts` に実行し、今の 16 行が区間の外にあるので 1 で終わり、違いが出て、`/etc/hosts` が変わらないことを確かめる（読むだけ）
- [x] 4.4 DNS の cache を消すことが要るかを確かめる。上原の確かめで、`sudo ops/hosts.sh` の直後に `dscacheutil -q host -a name mail.kotlin-dashboard.yamashita109.com` で 127.0.0.1 が引けたので、`ops/hosts.sh` に cache を消す処理は足さない（Apple の文書は見ていない）

2026-11-23 の確かめ: `sh ops/hosts_test.sh` は 47 個が通った。本物の `/etc/hosts` に一般のユーザーで `ops/hosts.sh --check` を実行し、区間の外の見出しと 16 行を「区間に移す行」として出し、違い（見出しが区間の印に、最後に `# END kotlin-local`）を出して 1 で終わった。前後で `/etc/hosts` の shasum は同じ、バックアップはできていない。ほかの区間（`# <<< wp-dev-env <<<` など）は違いに出ない。4.4 は外へ通信しない指示のため Apple の文書を見ていない。上原の確かめで、書き直した後に名前が引けるか（`dscacheutil -q host -a name …`）を見る。

## 5. 文書

- [x] 5.1 README を書き直す: 「必要なもの」（Docker Desktop 4.97 以上。brew の Caddy と Mailpit は要らない）、「Caddy とホスト名」（compose の起動・状態・ログ・reload・validate・停止、主の worktree の根で動かすこと、CA の案のとおりのルート証明書のパスと curl・Node・Firefox・Java、`sudo ops/hosts.sh` と `--check`、`lsof` では `com.docker.backend` が待ち受けること、502、ぶつかるとき）、「Mailpit（手元のメール）」（compose での起動、タグの決まり、試しのメールの送り方と見方、Link check などは外へ通信すること）、「古いものから移る」（`sudo caddy run` と brew の Mailpit を止める、`brew services stop`、CA を写す手順）、「テスト」（`sh ops/hosts_test.sh`）。`sudo caddy run`・`sudo caddy trust`・root.crt の権限・brew の Mailpit の起動の手順は消す
- [x] 5.2 `docs/kotlin-demo.md` の Caddy の起動の 1 行を compose の形に直す（原本は上原が直す）。`git grep -n -E 'caddy run|caddy trust|brew install mailpit'` で、archive の外に古い手順が残っていないことを確かめる

2026-11-23 の確かめ: `git grep -n -E 'caddy run|caddy trust|brew install mailpit'` で、archive と openspec の外に残るのは README の「古い手順から移る」と CA を写す説明だけ。`docs/kotlin-demo.md` を直した後に web の `npm test` は 62 個が通った。

## 6. 上原の確かめ（上原）

- [x] 6.1 （上原）README の「古いものから移る」の手順、`sudo ops/hosts.sh`、`up -d` の後、Safari で `https://local1.kotlin-dashboard.yamashita109.com/` と `https://mail.kotlin-dashboard.yamashita109.com/` が証明書の警告なしで開き、Mailpit の画面に新着が再読み込みなしで出る。dashboard の画面のヘッダーで Caddy が待ち受け中と出る。HMR が Caddy 越しで動く

## 確かめの結果（2026-11-23、`/tmp/kotlin-host/verify-compose.md` の手順）

- 1〜6（古いものを止める・Docker Desktop・CA を写す・hosts・起動と validate・公開のアドレス）: 上原が手で確かめて OK
- 7〜12: meta で確かめて、全て期待どおり
  - 7: コンテナから `host.docker.internal:18999`（Mac の 127.0.0.1 だけで待ち受ける試しのサーバー）に届き、`kotlin-ok` が返った（1.1）
  - 8: 写した CA の root.crt の SHA-256 が、キーチェーンの Caddy Local Authority と同じ（1.2）
  - 9: mail 200・slot 1 200・slot 3（止めている）502・http 308
  - 10: Mailpit は v1.34.0。SMTP（Mac から curl）と API の 2 通が届き、`taro+test@example.com` 宛てのタグは `mypage`・`slot-1` だけ。`tag:slot-1` は SMTP の 1 通だけ。`Host: evil.example.com` は 403、直接は 200。`MP_*` の設定は、この振る舞いで効いていることを確かめた（`mailpit --help` そのものは見ていない）（3.1〜3.4）
  - 11: `down` と `up -d` の後もメールが残り、`git status` に `var/mailpit/` は出ない（3.5）
  - 12: `stop caddy` の後は `127.0.0.1:443` に繋がらない（2.4）
- 13: 上原がブラウザで確かめて OK（Mailpit の画面の新着、local1 の dashboard を証明書の警告なしで開ける、ヘッダーで Caddy が待ち受け中、HMR）（6.1）

見つかったこと: 5 で caddy のコンテナが `Created` のまま起動しなかった（`Bind for 127.0.0.1:80 failed: port is already allocated`）。別のプロジェクトの compose の Caddy（`restart: unless-stopped`）が `127.0.0.1:80`・`443`・`443/udp` を公開していたため。上原の決定で、同時には動かさず、Kotlin の Caddy を使う間はそちらを `docker stop` で止める。README の「80・443 がぶつかるとき」に、調べ方と手元の例を書いた。

確かめていないこと:

- 中の Caddy が設定の誤りで起動し直しを繰り返している間に、Mac の `127.0.0.1:443` の TCP が「待ち受け中」に見えるか（design の 5）。dashboard の画面の Caddy の待ち受けの表示に関わる。003.03 で https の応答を見る確かめを考えるときに合わせて確かめる

## Workflow follow-up

- `openspec validate add-mailpit --strict` を通してから archive する
- archive の後、`openspec validate --all --strict` を通し、`openspec/specs/dashboard-local-mail`・`dashboard-local-hosts`・`dashboard-local-proxy` に差分が入ったことを確かめる
