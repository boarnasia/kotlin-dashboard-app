## ADDED Requirements

### Requirement: slot は LOCAL_SLOT から決める
api と web の開発サーバーは、リポジトリの根の .env か環境変数の LOCAL_SLOT から slot の番号 N を決めなければならない（MUST）。環境変数があれば .env より優先する。前後の空白は外し、未設定か空なら 1 とする。1〜5 の 1 文字でなければ（01・0・6・abc など）、api も web の開発サーバーも待ち受けずに終わり、「LOCAL_SLOT は 1〜5 にしてください（今の値: …）」を出さなければならない（MUST）。worktree ごとに別の slot で立ち上げても、ポートとホスト名がぶつからないようにするため。

#### Scenario: LOCAL_SLOT が無い
- **WHEN** .env にも環境変数にも LOCAL_SLOT が無い状態で api と web を起動する
- **THEN** slot 1 として、api は 8301、web は 5301 で待ち受ける

#### Scenario: 範囲の外
- **WHEN** LOCAL_SLOT=6 で api を起動する
- **THEN** api は待ち受けずに終わり、「LOCAL_SLOT は 1〜5 にしてください（今の値: 6）」が出る

#### Scenario: 0 を付けた数字
- **WHEN** LOCAL_SLOT=01 で api を起動する
- **THEN** api は待ち受けずに終わり、「LOCAL_SLOT は 1〜5 にしてください（今の値: 01）」が出る

#### Scenario: 前後の空白
- **WHEN** LOCAL_SLOT に " 2 " を入れて api を起動する
- **THEN** slot 2 として 8302 で待ち受ける

#### Scenario: 数字でない
- **WHEN** LOCAL_SLOT=abc で web の開発サーバーを起動する
- **THEN** 開発サーバーは待ち受けずに終わり、「LOCAL_SLOT は 1〜5 にしてください（今の値: abc）」が出る

### Requirement: slot のホスト名
slot N の dashboard のホスト名は local{N}.kotlin-dashboard.yamashita109.com でなければならない（MUST）。web の開発サーバーは、このホスト名で届いた要求を受け付けなければならない（MUST）。ほかの slot や、ほかのアプリのホスト名で届いた要求は断らなければならない（MUST）。

#### Scenario: Caddy を通して画面を開く
- **WHEN** slot 1 で起動し、Caddy を通して https://local1.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 画面が出る

#### Scenario: ほかの slot の名前で web に届く
- **WHEN** slot 1 の web の開発サーバーに Host が local2.kotlin-dashboard.yamashita109.com の要求を送る
- **THEN** 開発サーバーは要求を断る

### Requirement: Caddy を通しても HMR が動く
web の開発サーバーは、Caddy を通して https で開いた画面で、HMR の接続を wss の 443 番で張れるようにしなければならない（MUST）。127.0.0.1:530N を直接開いたときも HMR が動かなければならない（MUST）。

#### Scenario: Caddy を通してソースを直す
- **WHEN** https://local1.kotlin-dashboard.yamashita109.com/ を開いたまま、web のソースを直して保存する
- **THEN** 画面が再読み込みなしで更新され、HMR の接続は wss://local1.kotlin-dashboard.yamashita109.com の 443 番に張られている

#### Scenario: 直接開いてソースを直す
- **WHEN** http://127.0.0.1:5301/ を開いたまま、web のソースを直して保存する
- **THEN** 画面が再読み込みなしで更新され、HMR の接続は ws://127.0.0.1:5301 に張られている

## MODIFIED Requirements

### Requirement: api と web は 127.0.0.1 だけで待ち受ける
api は 127.0.0.1 のポート 830N、web の開発サーバーは 127.0.0.1 のポート 530N（N は slot の番号）だけで待ち受けなければならない（MUST）。ほかのアドレス（0.0.0.0 や LAN のアドレス）で待ち受けてはならない（MUST NOT）。ポートが使われているときは、別のポートに移らずに終わらなければならない（MUST）。web の開発サーバーは /api で始まるパスを、同じ slot の api へ転送しなければならない（MUST）。

#### Scenario: api を起動する
- **WHEN** slot 1 で api を起動する
- **THEN** 127.0.0.1:8301 で応答し、LAN のアドレスの 8301 には接続できず、8090 では応答しない

#### Scenario: web から api を呼ぶ
- **WHEN** slot 1 で http://127.0.0.1:5301/api/settings を開く
- **THEN** api の /api/settings の結果が返る

#### Scenario: slot 2 で起動する
- **WHEN** LOCAL_SLOT=2 で api と web を起動し、http://127.0.0.1:5302/api/settings を開く
- **THEN** 127.0.0.1:8302 の api の結果が返る

### Requirement: 別のサイトからの呼び出しを断る
api は、Host ヘッダーが次のどれでもない要求を 403 と FORBIDDEN_HOST で断らなければならない（MUST）: 自分の slot のホスト名 local{N}.kotlin-dashboard.yamashita109.com（ポートなし）、127.0.0.1:830N・localhost:830N・127.0.0.1:530N・localhost:530N。状態を変える POST は Content-Type が application/json でなければ 415 で断らなければならない（MUST）。CORS のヘッダーは返してはならない（MUST NOT）。ログインが無いので、ブラウザで開いた別のサイトから core.db を作り直されないようにするため。

#### Scenario: 別の名前で届いた要求
- **WHEN** Host が evil.example:8301 の要求を slot 1 の api に送る
- **THEN** 403 で error.code は FORBIDDEN_HOST になり、何も実行されない

#### Scenario: Caddy を通した要求
- **WHEN** Host が local1.kotlin-dashboard.yamashita109.com の要求を slot 1 の api に送る
- **THEN** 断られずに応答する

#### Scenario: ほかの slot とほかのアプリの名前
- **WHEN** Host が local2.kotlin-dashboard.yamashita109.com か local1.kotlin-admin.yamashita109.com の要求を slot 1 の api に送る
- **THEN** 403 で error.code は FORBIDDEN_HOST になる

#### Scenario: 前のポート
- **WHEN** Host が 127.0.0.1:5190 か 127.0.0.1:8090 の要求を slot 1 の api に送る
- **THEN** 403 で error.code は FORBIDDEN_HOST になる

#### Scenario: フォームの形で送られた POST
- **WHEN** Content-Type が application/x-www-form-urlencoded の POST で db reset の実行を呼ぶ
- **THEN** 415 で断られ、CLI は実行されない
