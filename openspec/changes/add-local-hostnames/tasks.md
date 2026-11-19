# Tasks

実装は上原の承認の後に始める。design.md の「上原の判断が要る点」が決まってから、その答えを design.md に書き込んで進める。

各組はテストを先に書き、実装して通す。api と web は、提案のときには起動しない。

## 1. api の slot とポート（dashboard-settings）

- [ ] 1.1 `LOCAL_SLOT` から slot を求める処理を作り、未設定・空・`3`・`0`・`6`・`abc`・`1.5` の例を単体テストで確かめる（範囲の外は例外で、message に値と「1〜5」が出る）
- [ ] 1.2 `application.properties` から `server.port` を外し、slot から `8300 + N` を入れる。`./gradlew bootRun` を `LOCAL_SLOT` なしと `LOCAL_SLOT=6` で起動し、前者は `127.0.0.1:8301` だけで待ち受け（`lsof` で確かめる）、後者は待ち受けずに理由を出して終わることを確かめる
- [ ] 1.3 `HostCheckFilter` の許す組を slot から作り、`FORBIDDEN_HOST` の message を直す。`ApiTest`・`UnconfiguredApiTest` の `Host` を slot 1 に直し、slot 1 のホスト名が通ること、ほかの slot・ほかのアプリ・8090・5190・`:443` 付きが 403 になることを足し、`LOCAL_SLOT=2` のテストで 8302・5302・`local2` を確かめる。`./gradlew test` が通る

## 2. web の slot とポート（dashboard-settings）

- [ ] 2.1 slot・ポート・api の URL・ホスト名を求める関数を作り、1.1 と同じ例を Vitest で確かめる
- [ ] 2.2 `vite.config.ts` を `loadEnv` でリポジトリの根の `LOCAL_SLOT` を読む形にし、`server`・`preview` のポート・`/api` の中継先・`allowedHosts`・`server.ws.clientPort` を関数から決める。設定のテストを足し、`npm test`・`npm run typecheck`・`npm run build` が通る
- [ ] 2.3 `LOCAL_SLOT=2` と `LOCAL_SLOT=abc` で `npm run dev` を起動し、前者は `127.0.0.1:5302` で待ち受けて `/api` が 8302 へ行くこと、後者は理由を出して起動しないことを確かめる

## 3. Caddy（dashboard-local-proxy）

- [ ] 3.1 `ops/Caddyfile` を design のとおりに書き（15 個のサイト、`default_bind`・`skip_install_trust`・空の `http://`）、`caddy fmt` で整え、`caddy validate --config ops/Caddyfile` が通る。15 個のホスト名と中継先のポートが表のとおりであることを、ファイルから抜き出して確かめる
- [ ] 3.2 判断が要る点の 1 で決めたしかたで Caddy を起動し、待ち受けが `127.0.0.1:80`・`127.0.0.1:443` だけであること（`lsof`）、http が https に転送されること、起動していない slot が 502 になることを curl（`--cacert` にルート証明書）で確かめる
- [ ] 3.3 slot 1 の dashboard の api と web を起動し、Caddy を通した `https://local1.kotlin-dashboard.yamashita109.com/api/settings` と画面が返ること、api に届く `Host` がポートなしのホスト名であることを確かめる
- [ ] 3.4 Caddy を通した画面と `http://127.0.0.1:5301/` の両方で、web のソースを保存して画面が再読み込みなしで更新されることを確かめる（Caddy を通したほうは、ブラウザの開発者ツールで HMR の接続が `wss://local1.kotlin-dashboard.yamashita109.com` であること）。動かなければ `server.ws` の設定と design を直す

## 4. 文書

- [ ] 4.1 README の「動かす」「決めごと」を新しいポート・ホスト名・`LOCAL_SLOT` に直し、「Caddy とホスト名」の節（表・hosts の 15 行・`caddy trust`・起動・curl と Node のルート証明書・Firefox と Java・502）を足す。`.env.example` に `LOCAL_SLOT` を足す。`grep -rn -E '8081|8082|8090|5181|5182|5190'` で、archive の外に前のポートが残っていないことを確かめる
- [ ] 4.2 判断が要る点の 2 の答えに合わせて、`docs/kotlin-demo.md` と画面の URL・ポート（admin・mypage・dashboard）を slot 1 のホスト名に直し、`grep` で前のポートと `127.0.0.1` の URL が残っていないことを確かめる

## Workflow follow-up

- `openspec validate add-local-hostnames --strict` を通してから archive する
- archive の後、`openspec/specs/dashboard-settings` と `openspec/specs/dashboard-local-proxy` に差分が入ったことを確かめる
