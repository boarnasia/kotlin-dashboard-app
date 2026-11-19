# Design

## Context

- 決まっていることは ADR 0007（2026-11-20、採用）と、3 リポジトリ共通の作りのメモ（`/tmp/kotlin-host/common.md`）・そろえる決めごと（`/tmp/kotlin-host/align.md`）にある。ポートの表は ADR 0005 のものを置き換える
- 今の dashboard: api は `application.properties` で `server.address=127.0.0.1`・`server.port=8090`、`.env` は `spring.config.import=optional:file:./.env[.properties]` で読む。`HostCheckFilter` は 4 つの決めた `Host`（`127.0.0.1`・`localhost` の 8090・5190）だけを許す。Vite は `127.0.0.1:5190`・`strictPort`・`/api` を `http://127.0.0.1:8090` に中継（`changeOrigin` なし）
- dashboard にはログインが無く、Cookie を使わない。共通の決めごとの Cookie の Secure は、dashboard には当たらない
- `docs/kotlin-demo.md`（デモの手順の写し）と画面には、今は admin・mypage・dashboard の URL もポートも出ていない。原本の `/tmp/kotlin-dashboard/kotlin-demo.md` は手元に無い（2026-11-19 に確認）
- 2026-11-19 に Homebrew の Caddy v2.11.9 で、この change の Caddyfile の案を試した（ポートを 18080・18443 にずらし、`admin off`・`skip_install_trust`・保存先をスクラッチの場所にして起動）。`caddy validate` が通り、待ち受けは `127.0.0.1:18080`・`127.0.0.1:18443` だけ、http は 308 で https に転送、止まっている中継先は 502、内部 CA のルート証明書で curl の確かめが通った
- 同じ日に、macOS 27.2.1 で `127.0.0.1` の 81 番を一般のユーザーで bind すると `Permission denied` になり、`0.0.0.0` の 81 番は通ることを確かめた。Caddy を `127.0.0.1` の 80・443 番で待ち受けさせるには root が要る
- Caddy は保存先のディレクトリを 0700、証明書と鍵のファイルを 0600 で作る（同じ試しで確かめた）。root で起動すると、一般のユーザーは root.crt を読めない

## Goals / Non-Goals

**Goals:**

- `LOCAL_SLOT` を 1 つ変えるだけで、api・web・Host の確認・Vite の中継先がそろって変わる
- slot と Host の決まりを、api は Kotlin のテスト、web は Vitest で確かめられる形にする
- Caddy を起動すれば、3 アプリ × 5 slot のどれでも https のホスト名で開ける

**Non-Goals:**

- dashboard から admin・mypage・Caddy を起動・停止すること
- `/api/settings` や画面に slot の番号を出すこと（要るとわかったら別の change）
- 6 個目以上の slot。足すときは hosts と Caddyfile に行を足す（ADR 0007 の帰結）
- `Host` に `:443` を付けた要求を許すこと（ブラウザも Caddy も付けないので、許す名前を増やさない）

## Decisions

### slot の求め方（3 つのリポジトリでそろえる）

- 未設定と空は 1。前後の空白は外す。`1`〜`5` の 1 文字だけを受け付け、それ以外（`01`・`0`・`6`・`abc`・`1.5`）は起動を止めて「LOCAL_SLOT は 1〜5 にしてください（今の値: …）」を出す。環境変数は `.env` より優先する
- api: `LOCAL_SLOT` を Spring の `Environment` から読む（`.env` は今の `spring.config.import` で入り、環境変数が優先されるので、ほかの設定と同じ順になる）。slot は 1 つの bean にし、作るときに範囲の外なら例外を投げる。bean が作れないので、Spring の起動が止まる
- api のポート: `server.port` を `application.properties` から外し、`WebServerFactoryCustomizer` で `8300 + N` を入れる。プロパティの式では足し算ができず、`LOCAL_SLOT` の確かめと同じ所で決めたいため。`server.address=127.0.0.1` は今のまま。代わりに考えたもの: `EnvironmentPostProcessor` で `server.port` を足す（`spring.factories` への登録と順序の指定が要り、Boot 4 で置き場所が変わっているので重い）
- 許す `Host` の組は、slot から 5 つ（`local{N}.kotlin-dashboard.yamashita109.com`、`127.0.0.1:830N`、`localhost:830N`、`127.0.0.1:530N`、`localhost:530N`）を作り、`HostCheckFilter` に渡す。`FORBIDDEN_HOST` の message には、自分の slot のホスト名とポートを入れる
- web: `apps/dashboard-web/localSlot.ts` に、`LOCAL_SLOT` の文字列から slot・ポート・api の URL・ホスト名を求める関数を置き、`vite.config.ts` から使い、Vitest で確かめる。`vite.config.ts` は `defineConfig(({ mode }) => …)` の形にし、`loadEnv(mode, リポジトリの根, 'LOCAL_')` で `LOCAL_SLOT` を読む（`loadEnv` は `process.env` の同じ名前も混ぜ、そちらが勝つ。Vite 8 のドキュメント `config/` と `guide/api-javascript` で確認）。範囲の外は設定の読み込みで例外を投げ、Vite を起動させない
- api と web の両方のテストに同じ例（未設定・空・前後の空白・`3`・`0`・`6`・`01`・`abc`・`1.5`）を置く

### Vite

- `server`: `host: '127.0.0.1'`・`port: 5300 + N`・`strictPort: true`（今のまま）・`allowedHosts: [自分のホスト名]`・`proxy: { '/api': { target: 'http://127.0.0.1:830N' } }`（`changeOrigin` を付けないのは今のまま。直接 `127.0.0.1:530N` を開いたときの経路）。`preview` も同じポートと `allowedHosts`
- `allowedHosts` は、`localhost` とすべての IP アドレスを既定で許す（Vite 8 の `server.allowedHosts` のドキュメント）。直接の接続のために足すものは無い。ほかの slot のホスト名は入れないので、Vite が断る
- HMR: `server.ws` も `server.hmr` の接続の設定もせず、Vite の既定にする（3 つのリポジトリでそろえる）。既定では HMR のクライアントはページの場所に繋ぐので、Caddy 越しは `wss://local{N}…:443`（Caddy が WebSocket を Vite に中継する）、直接は `ws://127.0.0.1:530N` になる。代わりに考えたもの: `server.ws.clientPort: 443`（直接の接続で一度失敗してから fallback するので、要らない）。動かなければ実装のときに報告する

### Caddyfile

```caddyfile
{
	default_bind 127.0.0.1
	skip_install_trust
	storage file_system "/Library/Application Support/kotlin-caddy"
}

(slot) {
	tls internal
	handle /api/* {
		reverse_proxy 127.0.0.1:{args[0]}
	}
	handle {
		reverse_proxy 127.0.0.1:{args[1]}
	}
}

http:// {
}

local1.kotlin-mypage.yamashita109.com {
	import slot 8101 5101
}
# … 15 個（mypage・admin・dashboard × 1〜5）
```

- 1 つのホスト名に 1 つのサイトの区画を書き、中身は引数つきの snippet にまとめる。15 個の区画は表のとおりに並べ、読めば中継先がわかるようにする。代わりに考えたもの: ワイルドカードの名前と `{labels.*}` でポートを組み立てる（短いが、読んで中継先がわからず、ほかの名前まで受けてしまう）
- `default_bind 127.0.0.1` で全てのサイトを `127.0.0.1` に限る。Caddy のドキュメントでは、自動の転送のための http の待ち受けは `default_bind` を継がず、空の `http://` の区画を置けば継ぐとある。v2.11.9 では空の区画が無くても `127.0.0.1:80` になったが、ドキュメントのとおりに区画を置く
- `storage` を `/Library/Application Support/kotlin-caddy` に固定する。`sudo` で起動すると HOME が変わりうるので、HOME の下の既定の場所（`~/Library/Application Support/Caddy`）に頼らない。`/Library/Application Support` は macOS で全体のアプリのデータを置く所で、Homebrew の場所（Apple シリコンと Intel で違う）にもよらない。代わりに考えたもの: リポジトリの `var/` の下（worktree ごとに CA が分かれ、起動したディレクトリで場所が変わる）
- ルート証明書の読み取り: Caddy は保存先を 0700・0600 で作るので、初めて起動した後に、README の手順で保存先から `pki/authorities/local` までのディレクトリに `a+x`（一覧は出さず通るだけ）、`root.crt` に `a+r` を付ける。鍵（`*.key`）は 0600 のまま。curl の `--cacert` と `NODE_EXTRA_CA_CERTS` には `/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt` を渡す。代わりに考えたもの: root.crt を別の場所に写す（CA を作り直したときに古い写しが残る）。一度付けた権限を Caddy が起動し直しても戻さないことは、一般のユーザーの権限で同じ手順を試して確かめる
- `skip_install_trust` を入れる。入れないと、初めて起動したときに Caddy がキーチェーンへの登録を試みる。登録は、Caddy が起動している間に `sudo caddy trust` を 1 回実行して行う（`caddy trust` は admin の API（`localhost:2019`）から CA を取るので、Caddy が止まっていると失敗する）
- `admin` は既定（`localhost:2019`）のまま。`caddy trust` と `caddy reload` が使うため
- `/api/*` は `/api` そのものに当たらない（Caddy の matchers のドキュメント）。api のパスは全て `/api/` の下なので、そのままにする
- `reverse_proxy` は `Host` を変えずに渡し、`X-Forwarded-For`・`X-Forwarded-Proto`・`X-Forwarded-Host` を足す。WebSocket の upgrade も設定なしで中継する（`reverse_proxy` のドキュメント）。api は `X-Forwarded-*` を使わない
- 起動: リポジトリの根で `sudo caddy run --config ops/Caddyfile`（macOS では `127.0.0.1` の 80・443 に root が要るため）。確かめ: `sudo caddy validate --config ops/Caddyfile`（名前が `Caddyfile` なので `--adapter` は要らない）。validate は内部 CA を保存先に用意するので、一般のユーザーでは保存先を作れずに失敗する（2026-11-20 に確かめた）

### デモの手順と README

- `docs/kotlin-demo.md` に「アプリの URL（slot 1）」の表を足す。mypage・admin・dashboard の https のホスト名と、直接の接続の `http://127.0.0.1:{web のポート}/` を並べる。原本は手元に無いので、表は写しの側に足し、原本に入れるのは上原に任せる（デモの手順のタブに、そのまま表で出る）
- README: 「動かす」の手順を `LOCAL_SLOT`・api の 830N・web の 530N・`https://local1.kotlin-dashboard.yamashita109.com/` に直す。「Caddy とホスト名」の節を足す: ADR 0007 の表、hosts の 15 行、Caddy の起動、`sudo caddy trust`、root.crt を読めるようにする手順、curl の `--cacert` と Node（Playwright）の `NODE_EXTRA_CA_CERTS`、Firefox と Java はキーチェーンを使わないこと、起動していない slot は 502 になること、ほかの Caddy が動いているとぶつかること

### テスト

- api: 今の `ApiTest`・`UnconfiguredApiTest` の `Host` を slot 1 のもの（`127.0.0.1:5301`・`localhost:8301`）に直す。`Host` の確認に、slot 1 のホスト名が通ること、ほかの slot・ほかのアプリ・前のポート・`:443` 付きが 403 になることを足す。`LOCAL_SLOT=2` を `@DynamicPropertySource` で入れたテストで、許す組が 8302・5302・`local2` になること。slot の求め方は単体テストで範囲の外の例外まで
- web: slot を求める関数を Vitest で。`vite.config.ts` が返す設定（ポート・中継先・`allowedHosts`・`server.ws` を持たないこと）も確かめる
- Caddy: `caddy validate` と、slot 1 の dashboard を起動しての curl（https・http の転送・止まっている slot の 502・待ち受けのアドレス）。443 番は sudo が要るので、sudo を使えないときは、ポートと保存先だけを差し替えた写しで 18080・18443 で確かめ、443 番での手順は上原に渡す。admin・mypage の中継は、それぞれのリポジトリの実装が済んでから確かめる（meta の側でまとめて）

## Risks / Trade-offs

- [ほかに Caddy が動いていると、`localhost:2019`・80・443 がぶつかる] → README に、ぶつかったときは先に動いている Caddy を止めることを書く
- [HMR の既定の動きが Caddy 越しで動かないかもしれない] → 実装のときに Caddy を通した経路と直接の経路の両方で確かめ、動かなければ報告する
- [8090・5190 を前提にしたブックマークや手元のメモが使えなくなる] → README とデモの手順を直す。ADR 0007 で 8090・5190 は使わないと決まっている
- [http の転送は、受けていないホスト名にも https への 308 を返す（試して確かめた）] → https 側に、そのホスト名のサイトも証明書も無いので、中身は返らない。害は無いのでそのままにする
- [root.crt の権限は手で付ける] → 一度付ければよい。README に手順と、読めるかの確かめ（`cat` が通ること）を書く

## Migration Plan

1. 上原が hosts の 15 行を足す（済み）
2. この change を入れ、`.env` に `LOCAL_SLOT=1` を書く（書かなくても 1）
3. `sudo caddy run --config ops/Caddyfile` を起動し、別の端末で `sudo caddy trust` を 1 回、root.crt を読めるようにする手順を 1 回
4. api・web を起動し、`https://local1.kotlin-dashboard.yamashita109.com/` を開く
5. 戻すときは、この change の commit を戻す（`.env` の `LOCAL_SLOT` は残っていても前の版は読まない）

## 決まったこと（2026-11-20、上原）

1. Caddy の起動は `sudo caddy run --config ops/Caddyfile`。CA の保存場所を Caddyfile の `storage` で固定し、root.crt を一般のユーザーが読めるようにして、そのパスを README に書く。`sudo caddy trust` は Caddy が起動している間に 1 回
2. デモの手順に、3 アプリの slot 1 の URL の表を足す。README と `FORBIDDEN_HOST` の message も直す
3. HMR は `server.ws` を設定せず、Vite の既定にする
