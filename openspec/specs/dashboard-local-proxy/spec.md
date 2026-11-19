# dashboard-local-proxy Specification

## Purpose
手元の Mac で、Kotlin 試作の 3 つのアプリ（mypage・admin・dashboard）の 5 つの slot を、https のホスト名で開けるようにする逆プロキシ（Caddy）の設定を、dashboard のリポジトリの ops/Caddyfile に持つ。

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
/api/ で始まるパスは同じ slot の api に、それ以外のパスは同じ slot の web の開発サーバーに中継しなければならない（MUST）。Host ヘッダーは届いたまま（ポートなしのホスト名）で渡さなければならない（MUST）。WebSocket の接続（Vite の HMR）も中継しなければならない（MUST）。

#### Scenario: api を呼ぶ
- **WHEN** slot 1 の dashboard の api と web を起動して https://local1.kotlin-dashboard.yamashita109.com/api/settings を開く
- **THEN** 127.0.0.1:8301 の api に Host が local1.kotlin-dashboard.yamashita109.com の要求が届き、その結果が返る

#### Scenario: 画面を開く
- **WHEN** https://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 127.0.0.1:5301 の web の応答が返る

### Requirement: 証明書は Caddy の内部 CA で作る
https の証明書は、Caddy の内部 CA で作らなければならない（MUST）。公開の CA（ACME）に証明書を求めてはならない（MUST NOT）。ホスト名を外に出さないため。

#### Scenario: ルート証明書で確かめる
- **WHEN** Caddy の内部 CA のルート証明書を --cacert に渡して curl で https://local1.kotlin-dashboard.yamashita109.com/ を呼ぶ
- **THEN** 証明書の確かめが通る

### Requirement: 127.0.0.1 だけで待ち受け、http は https に転送する
Caddy は 127.0.0.1 の 443 番（https）と 80 番（http）だけで待ち受けなければならない（MUST）。ほかのアドレス（0.0.0.0 や LAN のアドレス）で待ち受けてはならない（MUST NOT）。http で届いた要求は、同じホスト名とパスの https に転送しなければならない（MUST）。

#### Scenario: http で開く
- **WHEN** http://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** https://local1.kotlin-dashboard.yamashita109.com/ への転送が返る

#### Scenario: 待ち受けるアドレス
- **WHEN** Caddy を起動して、待ち受けているソケットを見る
- **THEN** 127.0.0.1:443 と 127.0.0.1:80 だけで、*:443 や *:80 は無い

### Requirement: 起動していない slot は 502 を返す
中継先の api や web が起動していないときは、502 を返さなければならない（MUST）。ほかの slot やほかのアプリに中継してはならない（MUST NOT）。

#### Scenario: slot 3 を起動していない
- **WHEN** slot 3 の dashboard を起動せずに https://local3.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 502 が返る

### Requirement: 設定は caddy validate を通る
ops/Caddyfile は、sudo caddy validate --config ops/Caddyfile で誤りなく通らなければならない（MUST）。validate は内部 CA を固定の保存場所に用意するので、起動と同じく root が要る。

#### Scenario: 設定を確かめる
- **WHEN** リポジトリの根で sudo caddy validate --config ops/Caddyfile を実行する
- **THEN** Valid configuration と出て、終了コードは 0 になる

### Requirement: CA の保存場所は固定し、ルート証明書は誰でも読める
Caddy の内部 CA と証明書は、起動したユーザーの HOME によらず、/Library/Application Support/kotlin-caddy に保存しなければならない（MUST）。README の手順を済ませた後は、ルート証明書 /Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt を一般のユーザーが読めなければならない（MUST）。CA の鍵は一般のユーザーが読めてはならない（MUST NOT）。sudo で起動しても、curl の --cacert と Node の NODE_EXTRA_CA_CERTS に同じパスを渡せるようにするため。

#### Scenario: sudo で起動した後に読む
- **WHEN** sudo caddy run --config ops/Caddyfile で起動し、README の手順でルート証明書を読めるようにした後、一般のユーザーで root.crt を読む
- **THEN** 読めて、同じディレクトリの root.key は読めない

#### Scenario: 起動し直す
- **WHEN** 読めるようにした後に Caddy を止めて起動し直す
- **THEN** root.crt は一般のユーザーが読めるままで、CA は作り直されない
