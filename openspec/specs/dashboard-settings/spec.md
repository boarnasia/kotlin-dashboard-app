# dashboard-settings Specification

## Purpose
dashboard の api と web が手元の機械だけで動き、CLI・core.db・seed の定義の場所を `.env` から受け取り、設定が足りないときに何が足りないかを示すようにする。

## Requirements

### Requirement: api と web は 127.0.0.1 だけで待ち受ける
api は 127.0.0.1 のポート 8090、web の開発サーバーは 127.0.0.1 のポート 5190 だけで待ち受けなければならない（MUST）。ほかのアドレス（0.0.0.0 や LAN のアドレス）で待ち受けてはならない（MUST NOT）。web の開発サーバーは /api で始まるパスを api へ転送しなければならない（MUST）。

#### Scenario: api を起動する
- **WHEN** api を起動する
- **THEN** 127.0.0.1:8090 で応答し、LAN のアドレスの 8090 には接続できない

#### Scenario: web から api を呼ぶ
- **WHEN** http://127.0.0.1:5190/api/settings を開く
- **THEN** api の /api/settings の結果が返る

### Requirement: 設定は .env と環境変数から読む
api は起動したディレクトリ（リポジトリの根）の .env を読み、CORE_CLI_PATH（installDist した core-cli の bin のファイル）・CORE_DB_PATH（core.db）・CORE_SEED_DIR（seed の定義のディレクトリ）を受け取らなければならない（MUST）。同じ名前の環境変数があれば環境変数を優先しなければならない（MUST）。.env が無くても起動しなければならない（MUST）。CORE_SEED_DIR は省けて、省いたら ../kotlin-cli-app/apps/cli/src/main/resources/seed を使う。

#### Scenario: .env が無い
- **WHEN** .env も環境変数も無しに api を起動する
- **THEN** api は起動し、/api/settings は CORE_CLI_PATH と CORE_DB_PATH が未設定であることを返す

#### Scenario: 環境変数が優先される
- **WHEN** .env に CORE_DB_PATH=a.db があり、環境変数で CORE_DB_PATH=b.db を指定して起動する
- **THEN** b.db が使われる

### Requirement: /api/settings は設定の状態を返す
GET /api/settings は、各設定について値（絶対パス）と状態を返さなければならない（MUST）。状態は、未設定（missing）・見つからない（not_found）・使える（ok）のどれかとする。CLI は実行できるファイルであるとき、core.db はファイルがあるとき、seed の定義はディレクトリがあるときだけ ok とする。この API は core.db を作ってはならない（MUST NOT）。

#### Scenario: CLI のパスが誤っている
- **WHEN** CORE_CLI_PATH に存在しないパスを設定して GET /api/settings を呼ぶ
- **THEN** CLI の状態は not_found になる

#### Scenario: core.db がまだ無い
- **WHEN** CORE_DB_PATH のファイルが無い状態で GET /api/settings を呼ぶ
- **THEN** core.db の状態は not_found で、そのパスにファイルは作られない

### Requirement: dashboard の API のエラーは決まった形で返す
dashboard の API が自分で失敗を返すときは、HTTP の状態コードと、本文 {"error":{"code","message"}} を返さなければならない（MUST）。設定が未設定のときは 503 と SETTINGS_MISSING、設定したファイルやディレクトリが無いときは 503 と、それぞれ CLI_NOT_FOUND・CORE_DB_NOT_FOUND・SEED_NOT_FOUND を返さなければならない（MUST）。message には、どの設定を直せばよいかを書く。

#### Scenario: CLI が未設定のまま実行する
- **WHEN** CORE_CLI_PATH が未設定のまま CLI の実行を呼ぶ
- **THEN** 503 で error.code は SETTINGS_MISSING、message に CORE_CLI_PATH が出る

### Requirement: 別のサイトからの呼び出しを断る
api は、Host ヘッダーが 127.0.0.1 か localhost の 8090 か 5190 でない要求を 403 と FORBIDDEN_HOST で断らなければならない（MUST）。状態を変える POST は Content-Type が application/json でなければ 415 で断らなければならない（MUST）。CORS のヘッダーは返してはならない（MUST NOT）。ログインが無いので、ブラウザで開いた別のサイトから core.db を作り直されないようにするため。

#### Scenario: 別の名前で届いた要求
- **WHEN** Host が evil.example:8090 の要求を api に送る
- **THEN** 403 で error.code は FORBIDDEN_HOST になり、何も実行されない

#### Scenario: フォームの形で送られた POST
- **WHEN** Content-Type が application/x-www-form-urlencoded の POST で db reset の実行を呼ぶ
- **THEN** 415 で断られ、CLI は実行されない
