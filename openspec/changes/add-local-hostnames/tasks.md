# Tasks

2026-11-20 に上原の承認を得た（判断が要る点は design.md の「決まったこと」のとおり）。

各組はテストを先に書き、実装して通す。

## 1. api の slot とポート（dashboard-settings）

- [x] 1.1 `LOCAL_SLOT` から slot を求める処理を作り、未設定・空・前後の空白・`3`・`0`・`6`・`01`・`abc`・`1.5` の例を単体テストで確かめる（範囲の外は例外で、message は「LOCAL_SLOT は 1〜5 にしてください（今の値: …）」）
- [x] 1.2 `application.properties` から `server.port` を外し、slot から `8300 + N` を入れる。`./gradlew bootRun` を `LOCAL_SLOT` なし・`LOCAL_SLOT=2`・`0`・`6`・`01`・`abc` で起動し、前の 2 つは `127.0.0.1:8301`・`127.0.0.1:8302` だけで待ち受け（`lsof` で確かめる）、残りは待ち受けずに message を出して終わることを確かめる
- [x] 1.3 `HostCheckFilter` の許す組を slot から作り、`FORBIDDEN_HOST` の message を直す。`ApiTest`・`UnconfiguredApiTest` の `Host` を slot 1 に直し、slot 1 のホスト名が通ること、ほかの slot・ほかのアプリ・8090・5190・`:443` 付きが 403 になることを足し、`LOCAL_SLOT=2` のテストで 8302・5302・`local2` を確かめる。`./gradlew test` が通る

## 2. web の slot とポート（dashboard-settings）

- [x] 2.1 slot・ポート・api の URL・ホスト名を求める関数を作り、1.1 と同じ例を Vitest で確かめる
- [x] 2.2 `vite.config.ts` を `loadEnv` でリポジトリの根の `LOCAL_SLOT` を読む形にし、`server`・`preview` のポート・`/api` の中継先・`allowedHosts` を関数から決める（`server.ws` は設定しない）。設定のテストを足し、`npm test`・`npm run typecheck`・`npm run build` が通る
- [x] 2.3 `LOCAL_SLOT=2` と `LOCAL_SLOT=abc` で `npm run dev` を起動し、前者は `127.0.0.1:5302` で待ち受けて `/api` が 8302 へ行くこと、後者は message を出して起動しないことを確かめる。slot 1 で、ほかの slot のホスト名の要求を Vite が断ることを curl で確かめる

## 3. Caddy（dashboard-local-proxy）

- [x] 3.1 `ops/Caddyfile` を design のとおりに書き（15 個のサイト、`default_bind`・`skip_install_trust`・`storage`・空の `http://`）、`caddy fmt` で整え、`caddy adapt` で保存先・待ち受け・15 個の経路を確かめる。`caddy validate` は CA を保存先に作るので一般のユーザーでは通らない。ポートと保存先だけを差し替えた写しで通し、本物は `sudo caddy validate --config ops/Caddyfile` を上原に渡す（sudo が使えればここで通す）。15 個のホスト名と中継先のポートが表のとおりであることを、ファイルから抜き出して確かめる
- [x] 3.2 ポートと保存先だけを差し替えた写し（18080・18443・スクラッチの場所）で Caddy を起動し、待ち受けが `127.0.0.1` だけであること（`lsof`）、http が https に転送されること、起動していない slot が 502 になることを curl（`--cacert` にルート証明書）で確かめる。README の root.crt の権限の手順を同じ保存先で試し、root.crt が読めて鍵が 0600 のままであること、起動し直しても権限が戻らないことを確かめる
- [x] 3.3 slot 1 の dashboard の api と web を起動し、Caddy を通した `/api/settings` と画面が返ること、api に届く `Host` がポートなしのホスト名であることを確かめる。sudo が使えれば `sudo caddy run --config ops/Caddyfile` の 443 番で、使えなければ 3.2 の写しで確かめ、443 番の手順を報告に書く
- [x] 3.4 Caddy を通した画面と `http://127.0.0.1:5301/` の両方で、HMR の接続が張られること（Caddy 越しは wss、直接は ws）と、ソースを保存して画面が更新されることを確かめる。動かなければ報告する

2026-11-20 の確かめ: sudo はパスワードが要って使えなかったので、3.1〜3.4 はポートと保存先だけを差し替えた写し（18080・18443）で行った。Caddy 越しは curl の `--connect-to` で、URL と Host をポートなしのまま 18443 に繋いだ。HMR は、Caddy 越しの wss と直接の ws の両方で WebSocket が 101 になり、ソースの保存で update が届くことを Node のスクリプトで確かめた（ブラウザの画面の更新は 443 番が要るので見ていない）。443 番での `sudo caddy validate`・`sudo caddy run` とブラウザでの確かめは上原に渡す。

## 4. 文書

- [x] 4.1 README の「動かす」「決めごと」を新しいポート・ホスト名・`LOCAL_SLOT` に直し、「Caddy とホスト名」の節（表・hosts の 15 行・`sudo caddy run`・`sudo caddy trust`・root.crt を読めるようにする手順とパス・curl と Node・Firefox と Java・502・ほかの Caddy とぶつかるとき）を足す。`.env.example` に `LOCAL_SLOT` を足す
- [x] 4.2 `docs/kotlin-demo.md` に 3 アプリの slot 1 の URL の表を足し、`DemoTab` のテストで表が出ることを確かめる。`grep -rn -E '8081|8082|8090|5181|5182|5190'` で、archive の外に前のポートが残っていないことを確かめる

## Workflow follow-up

- `openspec validate add-local-hostnames --strict` を通してから archive する
- archive の後、`openspec validate --all --strict` を通し、`openspec/specs/dashboard-settings`・`dashboard-local-proxy`・`dashboard-demo-guide` に差分が入ったことを確かめる
