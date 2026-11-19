# Proposal

## Why

ADR 0007 で、Kotlin 試作の 3 つのアプリ（mypage・admin・dashboard）を、ポートではなくホスト名で分けることに決まった（`127.0.0.1` だけでポートを分けていると、Cookie が 3 つのアプリで混ざり、worktree で同じアプリを 2 つ立ち上げるとポートがぶつかる）。dashboard は、自分のポートとホスト名を slot から決めるのに加えて、3 つのアプリの入口になる Caddy の設定を持つ。

## What Changes

- **BREAKING** api と web のポートを、`.env` の `LOCAL_SLOT`（1〜5、既定 1）から決める。api は `830N`、web（Vite）は `530N`。8090・5190 は使わない。範囲の外の `LOCAL_SLOT` では、api も web も起動しないで理由を出す
- **BREAKING** api の Host の確認で許すのを、自分の slot のホスト名 `local{N}.kotlin-dashboard.yamashita109.com`（ポートなし）と、自分の slot のポートでの直接の接続（`127.0.0.1`・`localhost` の `830N`・`530N`）だけにする。ほかの slot のホスト名と、今の 8090・5190 は断る
- Vite は、`LOCAL_SLOT` からポート・`/api` の中継先・`server.allowedHosts`（自分のホスト名）を決める。HMR は Vite の既定のまま、Caddy を通したときは wss の 443 番で動く
- `ops/Caddyfile` を足す。3 アプリ × 5 slot の 15 個のホスト名を `tls internal` で受け、`/api/*` を api に、それ以外を Vite に中継する。`127.0.0.1` だけで待ち受け、http は https に転送する。CA の保存場所は `/Library/Application Support/kotlin-caddy` に固定する。起動は `sudo caddy run --config ops/Caddyfile`（macOS では `127.0.0.1` の 80・443 に root が要る）
- README に、hosts の 15 行・Caddy の起動のしかた・`sudo caddy trust`・ルート証明書を一般のユーザーが読めるようにする手順・curl と Node で https を試すときのルート証明書の渡し方を書く。README・`.env.example`・テストのポートと URL を新しいものに直す
- デモの手順（`docs/kotlin-demo.md`、画面のデモの手順のタブに出る）に、3 アプリの slot 1 の URL の表を足す。`FORBIDDEN_HOST` の message を新しいホスト名とポートに直す

入れないもの: dashboard からの admin・mypage の起動と停止。hosts の編集・`sudo caddy run`・`sudo caddy trust` の実行（上原が行う。手順は README に書く）。admin・mypage のリポジトリの変更（それぞれの change で行う）。

## Capabilities

### New Capabilities

- `dashboard-local-proxy`: `ops/Caddyfile` が受けるホスト名、中継の決まり（`/api/*` と、それ以外）、待ち受けるアドレス、http から https への転送、起動していない slot の扱い、CA の保存場所とルート証明書の読み取り

### Modified Capabilities

- `dashboard-demo-guide`: デモの手順に 3 アプリの slot 1 の URL の表を載せる
- `dashboard-settings`: 待ち受けるポートを `LOCAL_SLOT` から決める（「api と web は 127.0.0.1 だけで待ち受ける」）。Host の確認で許す名前を slot のホスト名と slot のポートにする（「別のサイトからの呼び出しを断る」）。`LOCAL_SLOT` の読み込みと範囲の確認を足す

## Impact

- コード: `apps/dashboard-api`（ポートの決め方、`HostCheckFilter`、`application.properties`、テストの Host）、`apps/dashboard-web/vite.config.ts`（と slot を求める小さなモジュール・テスト）
- 新しいファイル: `ops/Caddyfile`
- 文書: `README.md`・`.env.example`・`docs/kotlin-demo.md`（URL の表）
- 手元の環境: Caddy（Homebrew の `caddy`、2026-11-19 時点で v2.11.9）、`/etc/hosts` の 15 行、Caddy の内部 CA をキーチェーンに入れること。どれも上原が用意する
- 関係するリポジトリ: kotlin-admin-app・kotlin-mypage-app は、それぞれの change `add-local-hostnames` で `820N`/`520N`・`810N`/`510N` と自分のホスト名に合わせる。この change の Caddyfile は、それらのポートへ中継する
