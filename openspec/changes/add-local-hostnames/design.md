# Design

## Context

- 決まっていることは ADR 0007（2026-11-20、採用）と、3 リポジトリ共通の作りのメモ（`/tmp/kotlin-host/common.md`）にある。ポートの表は ADR 0005 のものを置き換える
- 今の dashboard: api は `application.properties` で `server.address=127.0.0.1`・`server.port=8090`、`.env` は `spring.config.import=optional:file:./.env[.properties]` で読む。`HostCheckFilter` は 4 つの決めた `Host`（`127.0.0.1`・`localhost` の 8090・5190）だけを許す。Vite は `127.0.0.1:5190`・`strictPort`・`/api` を `http://127.0.0.1:8090` に中継（`changeOrigin` なし）
- dashboard にはログインが無く、Cookie を使わない。共通のメモの Cookie の Secure の決めごとは、dashboard には当たらない
- `docs/kotlin-demo.md`（デモの手順の写し）と画面には、今は admin・mypage・dashboard の URL もポートも出ていない。原本の `/tmp/kotlin-dashboard/kotlin-demo.md` は手元に無い（2026-11-19 に確認）。URL とポートが出ているのは README と、`FORBIDDEN_HOST` の message だけ
- 2026-11-19 に Homebrew の Caddy v2.11.9 で、この change の Caddyfile の案を試した（ポートを 18080・18443 にずらし、`admin off`・`skip_install_trust`・保存先をスクラッチの場所にして起動）。`caddy validate` が通り、待ち受けは `127.0.0.1:18080`・`127.0.0.1:18443` だけ、http は 308 で https に転送、止まっている中継先は 502、内部 CA のルート証明書で curl の確かめが通った
- 同じ日に、macOS 27.2.1 で `127.0.0.1` の 81 番を一般のユーザーで bind すると `Permission denied` になり、`0.0.0.0` の 81 番は通ることを確かめた。Caddy を `127.0.0.1` の 80・443 番で待ち受けさせるには root が要る（「上原の判断が要る点」の 1）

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

### slot の求め方

- api: `LOCAL_SLOT` を Spring の `Environment` から読む（`.env` は今の `spring.config.import` で入り、環境変数が優先されるので、ほかの設定と同じ順になる）。未設定か空は 1、それ以外は 1〜5 の整数でなければ起動を止める。止め方は、起動の途中で例外を投げ、message に `LOCAL_SLOT` の値と「1〜5 にする」ことを書く
- api のポート: `server.port` を `application.properties` から外し、`WebServerFactoryCustomizer` で `8300 + N` を入れる。プロパティの式では足し算ができず、`LOCAL_SLOT` の確かめと同じ所で決めたいため。`server.address=127.0.0.1` は今のまま。代わりに考えたもの: `EnvironmentPostProcessor` で `server.port` を足す（`spring.factories` への登録と順序の指定が要り、Boot 4 で置き場所が変わっているので重い）
- 許す `Host` の組は、slot から 5 つ（`local{N}.kotlin-dashboard.yamashita109.com`、`127.0.0.1:830N`、`localhost:830N`、`127.0.0.1:530N`、`localhost:530N`）を作り、`HostCheckFilter` に渡す。`FORBIDDEN_HOST` の message には、自分の slot のホスト名とポートを入れる
- web: `apps/dashboard-web/localSlot.ts`（名前は実装で決める）に、`LOCAL_SLOT` の文字列から slot・ポート・api の URL・ホスト名を求める関数を置き、`vite.config.ts` から使い、Vitest で確かめる。`vite.config.ts` は `defineConfig(({ mode }) => …)` の形にし、`loadEnv(mode, リポジトリの根, 'LOCAL_')` で `LOCAL_SLOT` を読む（`loadEnv` は `process.env` の同じ名前も混ぜるので、環境変数で上書きできる。Vite 8 のドキュメント `config/` と `guide/api-javascript` で確認）。範囲の外は設定の読み込みで例外を投げ、Vite を起動させない
- 範囲の確かめの決まり（未設定・空は 1、`1`〜`5` の整数だけ、前後の空白は外す）は api と web で同じにし、両方のテストに同じ例（未設定・空・`3`・`0`・`6`・`abc`・`1.5`）を置く

### Vite

- `server`: `host: '127.0.0.1'`・`port: 5300 + N`・`strictPort: true`（今のまま）・`allowedHosts: [自分のホスト名]`・`proxy: { '/api': { target: 'http://127.0.0.1:830N' } }`（`changeOrigin` を付けないのは今のまま。直接 `127.0.0.1:530N` を開いたときの経路）。`preview` も同じポートと `allowedHosts`
- `allowedHosts` は、`localhost` とすべての IP アドレスを既定で許す（Vite 8 の `server.allowedHosts` のドキュメント）。直接の接続のために足すものは無い。ほかの slot のホスト名は入れないので、Vite が断る
- HMR: `server.ws.clientPort: 443` だけを指定し、`protocol` は指定しない。Vite 8 では WebSocket の設定は `server.hmr` から `server.ws` に移り、`server.hmr` の `protocol`・`clientPort` などは非推奨（ドキュメント `config/server-options`）。`protocol` を省くと HMR のクライアントはページに合わせる（https のページなら wss）ので、Caddy を通したときは `wss://local{N}…:443`、Caddy の後ろの Vite へは Caddy が WebSocket を中継する。`127.0.0.1:530N` を直接開いたときは、`ws://127.0.0.1:443` への接続が失敗し、Vite のクライアントが Vite のサーバーへ直接つなぎ直す（ドキュメントにある fallback）。代わりに考えたもの: `protocol: 'wss'` も指定する（直接の接続で wss を試してから fallback になり、意味のない失敗が 1 つ増える）。この組み合わせで本当に動くかは、実装のときに両方の経路で確かめる（tasks の 3.4）

### Caddyfile

```caddyfile
{
	default_bind 127.0.0.1
	skip_install_trust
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

# 自動の http→https の転送の待ち受けは default_bind を継がないと、Caddy のドキュメントにあるため
http:// {
}

local1.kotlin-mypage.yamashita109.com {
	import slot 8101 5101
}
# … 15 個（mypage・admin・dashboard × 1〜5）
```

- 1 つのホスト名に 1 つのサイトの区画を書き、中身は引数つきの snippet にまとめる。15 個の区画は表のとおりに並べ、読めば中継先がわかるようにする。代わりに考えたもの: ワイルドカードの名前と `{labels.*}` でポートを組み立てる（短いが、読んで中継先がわからず、ほかの名前まで受けてしまう）
- `default_bind 127.0.0.1` で全てのサイトを `127.0.0.1` に限る。Caddy のドキュメントでは、自動の転送のための http の待ち受けは `default_bind` を継がず、空の `http://` の区画を置けば継ぐとある。v2.11.9 では空の区画が無くても `127.0.0.1:80` になったが、ドキュメントのとおりに区画を置く
- `/api/*` は `/api` そのものに当たらない（Caddy の matchers のドキュメント）。api のパスは全て `/api/` の下なので、そのままにする
- `reverse_proxy` は `Host` を変えずに渡し、`X-Forwarded-For`・`X-Forwarded-Proto`・`X-Forwarded-Host` を足す。WebSocket の upgrade も設定なしで中継する（`reverse_proxy` のドキュメント）。api は `X-Forwarded-*` を使わない
- `skip_install_trust` を入れる。入れないと、初めて起動したときに Caddy がキーチェーンへの登録を試み、sudo のパスワードを求める。登録は README の手順の `caddy trust` で、上原が明示して行う
- `admin` は既定（`localhost:2019`）のまま。`caddy trust` と `caddy reload` が使うため
- 確かめ: `caddy validate --config ops/Caddyfile`（名前が `Caddyfile` なので `--adapter` は要らない）

### README

- 「動かす」の手順を、`LOCAL_SLOT`・api の 830N・web の 530N・`https://local1.kotlin-dashboard.yamashita109.com/` に直す
- 「Caddy とホスト名」の節を足す: ADR 0007 の表、hosts の 15 行（そのまま貼れる形）、`caddy trust`、Caddy の起動、curl の `--cacert "$HOME/Library/Application Support/Caddy/pki/authorities/local/root.crt"`、Node（Playwright）の `NODE_EXTRA_CA_CERTS`、Firefox と Java はキーチェーンを使わないこと、起動していない slot は 502 になること
- 起動の命令とルート証明書の場所は、「上原の判断が要る点」の 1 の答えで決まる

### テスト

- api: 今の `ApiTest`・`UnconfiguredApiTest` の `Host` を slot 1 のもの（`127.0.0.1:5301`・`localhost:8301`）に直す。`Host` の確認に、slot 1 のホスト名が通ること、ほかの slot・ほかのアプリ・前のポート・`:443` 付きが 403 になることを足す。`LOCAL_SLOT=2` を `@DynamicPropertySource` で入れたテストで、許す組が 8302・5302・`local2` になること。slot の求め方は単体テストで範囲の外の例外まで
- web: slot を求める関数を Vitest で。`vite.config.ts` が返す設定（ポート・中継先・`allowedHosts`・`server.ws.clientPort`）も、関数から作ったものとして確かめる
- Caddy: `caddy validate` と、slot 1 の dashboard を起動しての curl（https・http の転送・止まっている slot の 502・待ち受けのアドレス）。admin・mypage の中継は、それぞれのリポジトリの実装が済んでから確かめる

## Risks / Trade-offs

- [`127.0.0.1` の 80・443 番は root でないと bind できない（macOS で確かめた）] → 起動のしかたを上原に決めてもらう（判断が要る点の 1）。決まるまで README の起動の命令は書かない
- [`sudo` で起動すると、Caddy のデータの場所（内部 CA のルート証明書）が上原の `$HOME` の下にならないかもしれない] → 実装のときに `sudo caddy environ` で `caddy.AppDataDir` を見て、README のパスをそれに合わせる
- [ほかに Caddy が動いていると、`localhost:2019`・80・443 がぶつかる] → README に、ぶつかったときは先に動いている Caddy を止めることを書く
- [HMR の fallback の動き方は Vite の内部の振る舞いで、ドキュメントに例が無い] → 実装のときに Caddy を通した経路と直接の経路の両方で、保存して画面が更新されることを確かめる。動かなければ `server.ws` の設定を見直し、design を直す
- [8090・5190 を前提にしたブックマークや手元のメモが使えなくなる] → README とデモの手順を直す。ADR 0007 で 8090・5190 は使わないと決まっている
- [http の転送は、受けていないホスト名にも https への 308 を返す（試して確かめた）] → https 側に、そのホスト名のサイトも証明書も無いので、中身は返らない。害は無いのでそのままにする

## Migration Plan

1. 上原が hosts の 15 行を足し、`caddy trust` を済ませる
2. この change を入れ、`.env` に `LOCAL_SLOT=1` を書く（書かなくても 1）
3. Caddy・api・web を起動し、`https://local1.kotlin-dashboard.yamashita109.com/` を開く
4. 戻すときは、この change の commit を戻す（`.env` の `LOCAL_SLOT` は残っていても前の版は読まない）

## 上原の判断が要る点

1. **Caddy の起動のしかた**: macOS では `127.0.0.1` の 80・443 番に root が要る。案は 3 つ
   - (a) `sudo caddy run --config ops/Caddyfile`（勧める）。ADR 0007 のとおり `127.0.0.1`・443・ポートなしの URL のまま。ルート証明書の場所は `sudo caddy environ` で確かめて README に書く
   - (b) `0.0.0.0` で待ち受ける（sudo が要らない）。LAN から 80・443 に届くので、ADR 0007 の「`127.0.0.1` だけ」と食い違う
   - (c) 8443 などの大きな番号で待ち受ける（sudo が要らない）。URL と `Host` にポートが付くので、ADR 0007・共通の作り（Host はポートなし）と 3 つのアプリの Host の確認を変えることになる
2. **デモの手順と画面の URL**: 今の `docs/kotlin-demo.md` と画面には、admin・mypage・dashboard の URL もポートも無い。原本の `/tmp/kotlin-dashboard/kotlin-demo.md` も手元に無い。URL の入った新しい原本があれば、それを写し直してこの change に入れる。無ければ、この change で直すのは README と `FORBIDDEN_HOST` の message だけになる（デモの手順に URL を書き足すかどうかも含めて決めてほしい）
