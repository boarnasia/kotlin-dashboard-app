# dashboard-local-proxy Specification

## Purpose
手元の Mac で、Kotlin 試作の 3 つのアプリ（mypage・admin・dashboard）の 5 つの slot と Mailpit の画面を、https のホスト名で開けるようにする逆プロキシ（Caddy）の設定を、dashboard のリポジトリの ops/Caddyfile に持ち、ops/compose.yaml のコンテナで動かす。

## Requirements

### Requirement: 15 個のホスト名を受ける
ops/Caddyfile は、local{N}.kotlin-{アプリ}.yamashita109.com（アプリは mypage・admin・dashboard、N は 1〜5）の 15 個のホスト名を受けなければならない（MUST）。アプリの番号は mypage 1・admin 2・dashboard 3 とし、ホスト名ごとに api のポート 8{アプリの番号}0{N} と web のポート 5{アプリの番号}0{N} に中継する。ほかのホスト名で届いた https の要求に、どのアプリの中身も返してはならない（MUST NOT）。

#### Scenario: admin の slot 2
- **WHEN** https://local2.kotlin-admin.yamashita109.com/ を開く
- **THEN** 127.0.0.1:5202 の web の応答が返る

#### Scenario: 15 個がそろっている
- **WHEN** ops/Caddyfile のサイトのアドレスを数える
- **THEN** 3 アプリ × 5 slot の 15 個のホスト名があり、それぞれの中継先のポートは表のとおりになる

### Requirement: /api/* は api に、それ以外は web に中継する
/api/ で始まるパスは同じ slot の api に、それ以外のパスは同じ slot の web の開発サーバーに中継しなければならない（MUST）。中継先は、Mac の 127.0.0.1 だけで待ち受けるアプリに、Caddy のコンテナから host.docker.internal の名前で届かなければならない（MUST）。アプリの待ち受けを 127.0.0.1 の外に広げてはならない（MUST NOT）。Host ヘッダーは届いたまま（ポートなしのホスト名）で渡さなければならない（MUST）。WebSocket の接続（Vite の HMR）も中継しなければならない（MUST）。

#### Scenario: api を呼ぶ
- **WHEN** slot 1 の dashboard の api と web を Mac の上で起動して https://local1.kotlin-dashboard.yamashita109.com/api/settings を開く
- **THEN** 127.0.0.1:8301 の api に Host が local1.kotlin-dashboard.yamashita109.com の要求が届き、その結果が返る

#### Scenario: 画面を開く
- **WHEN** https://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 127.0.0.1:5301 の web の応答が返る

#### Scenario: HMR
- **WHEN** Caddy 越しに dashboard の画面を開き、web のソースを保存する
- **THEN** wss の接続が張られたまま、画面に更新が届く

### Requirement: 証明書は Caddy の内部 CA で作る
https の証明書は、Caddy の内部 CA で作らなければならない（MUST）。公開の CA（ACME）に証明書を求めてはならない（MUST NOT）。ホスト名を外に出さないため。

#### Scenario: ルート証明書で確かめる
- **WHEN** Caddy の内部 CA のルート証明書を --cacert に渡して curl で https://local1.kotlin-dashboard.yamashita109.com/ を呼ぶ
- **THEN** 証明書の確かめが通る

### Requirement: 127.0.0.1 だけで待ち受け、http は https に転送する
Caddy は ops/compose.yaml のコンテナで動かし、Mac の側には 127.0.0.1 の 443 番（https）と 80 番（http）だけを公開しなければならない（MUST）。Mac のほかのアドレス（0.0.0.0 や LAN のアドレス）に公開してはならない（MUST NOT）。Caddy の admin の API（2019 番）は Mac の側に公開してはならない（MUST NOT）。イメージの版は固定しなければならない（MUST）。http で届いた要求は、同じホスト名とパスの https に転送しなければならない（MUST）。

#### Scenario: http で開く
- **WHEN** http://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** https://local1.kotlin-dashboard.yamashita109.com/ への転送が返る

#### Scenario: 待ち受けるアドレス
- **WHEN** docker compose -f ops/compose.yaml up -d で起動して、Mac で待ち受けているソケットを見る
- **THEN** 127.0.0.1:443 と 127.0.0.1:80 だけで、*:443・*:80・2019 番は無い

#### Scenario: 止める
- **WHEN** docker compose -f ops/compose.yaml stop の後に、Mac の 127.0.0.1:443 に TCP で繋ぐ
- **THEN** 繋がらない

### Requirement: 起動していない slot は 502 を返す
中継先の api や web が起動していないときは、502 を返さなければならない（MUST）。ほかの slot やほかのアプリに中継してはならない（MUST NOT）。

#### Scenario: slot 3 を起動していない
- **WHEN** slot 3 の dashboard を起動せずに https://local3.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 502 が返る

### Requirement: 設定は caddy validate を通る
ops/Caddyfile は、compose の Caddy のイメージの中の caddy validate（docker compose -f ops/compose.yaml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile）で誤りなく通らなければならない（MUST）。sudo は要らない。

#### Scenario: 設定を確かめる
- **WHEN** リポジトリの根で docker compose -f ops/compose.yaml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile を実行する
- **THEN** Valid configuration と出て、終了コードは 0 になる

### Requirement: Mailpit の画面のホスト名を受ける
ops/Caddyfile は、mail.kotlin-dashboard.yamashita109.com を受け、compose の Mailpit のサービス（mailpit:8025）に中継しなければならない（MUST）。Host ヘッダーは届いたまま渡し、WebSocket の接続（Mailpit の画面の新着の通知）も中継しなければならない（MUST）。証明書・公開するアドレス・http から https への転送は、ほかのホスト名と同じ決まりに従う。Mailpit が動いていないときは 502 を返す。

#### Scenario: 画面を開く
- **WHEN** compose を起動して https://mail.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** Mailpit の画面が返る

#### Scenario: 新着が画面に出る
- **WHEN** その画面を開いたまま、127.0.0.1:1025 へ試しのメールを送る
- **THEN** 再読み込みせずに、そのメールが一覧に出る

#### Scenario: Mailpit を止めている
- **WHEN** docker compose -f ops/compose.yaml stop mailpit の後に https://mail.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 502 が返る

### Requirement: CA は bind mount した場所に保存し、今の CA を使い続ける
Caddy の内部 CA と証明書は、コンテナを作り直しても同じものを使い続けるように、Mac の決めた場所を bind mount して保存しなければならない（MUST）。キーチェーンに入れた今の CA（/Library/Application Support/kotlin-caddy の CA）を使い続け、作り直してはならない（MUST NOT）。ルート証明書は、Mac の一般のユーザーが、README に書いたパスで読めなければならない（MUST）。CA の鍵は、ほかのユーザーが読めてはならない（MUST NOT）。curl の --cacert と Node の NODE_EXTRA_CA_CERTS に同じパスを渡せるようにするため。

#### Scenario: コンテナを作り直す
- **WHEN** docker compose -f ops/compose.yaml down の後に up -d で起動し直して、Safari で https://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 証明書の警告は出ず、ルート証明書は前と同じものになる

#### Scenario: ルート証明書を読む
- **WHEN** 一般のユーザーで README のパスのルート証明書を curl の --cacert に渡して https://local1.kotlin-dashboard.yamashita109.com/ を呼ぶ
- **THEN** 証明書の確かめが通る
