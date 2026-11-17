# dashboard-screens Specification

## Purpose
dashboard の画面を 1 ページのタブにまとめ、各タブが API の結果と失敗を、何を直せばよいかわかる形で見せるようにする。

## Requirements

### Requirement: 画面は 1 ページの 4 つのタブ
画面は 1 ページで、デモの手順・CLI・core.db・seed のアカウントの 4 つのタブを持たなければならない（MUST）。選んだタブは URL のハッシュ（#demo・#cli・#db・#accounts）に残し、再読み込みしても同じタブを開かなければならない（MUST）。ハッシュが無いか知らないときはデモの手順を開く。

#### Scenario: CLI のタブで再読み込みする
- **WHEN** CLI のタブを選び、ページを再読み込みする
- **THEN** URL は #cli のままで、CLI のタブが開く

### Requirement: 設定の問題を画面の上に出す
画面は開いたときに GET /api/settings を読み、ok でない設定があれば、その設定の名前・状態・パスを全てのタブの上に出さなければならない（MUST）。api に接続できないときは、api が起動していないことを出さなければならない（MUST）。

#### Scenario: CLI のパスが誤っている
- **WHEN** CORE_CLI_PATH が not_found の状態で画面を開く
- **THEN** 画面の上に CORE_CLI_PATH とそのパスが「見つからない」として出る

### Requirement: CLI のタブは一覧のコマンドをボタンで実行する
CLI のタブは、GET /api/cli/commands の一覧を、DB・seed・一覧の組に分けてボタンで出さなければならない（MUST）。引数のあるコマンドは入力欄を出す。実行中は全てのボタンを押せなくする。結果には、実行した引数・終了コード・実行時間を出し、成功なら data を、失敗なら error.code と message を出さなければならない（MUST）。data に items の並びがあれば表で、ほかは整形した JSON で出す。

#### Scenario: 会員の一覧を実行する
- **WHEN** user-list のボタンを押す
- **THEN** 会員が番号・メールアドレス・名前・状態などの列の表で出て、終了コード 0 が出る

#### Scenario: 権限で止まる
- **WHEN** S-000006 がいない core.db で user-list のボタンを押し、CLI が終了コード 7 で終わる
- **THEN** 終了コード 7 と FORBIDDEN とその message が出る

### Requirement: db reset は画面でも確認する
db-reset のボタンを押したら、core.db の全てのデータが消えることと core.db のパスを示して確認を求め、承認したときだけ "confirm": true を付けて実行しなければならない（MUST）。取り消したら API を呼んではならない（MUST NOT）。

#### Scenario: 確認を取り消す
- **WHEN** db-reset のボタンを押し、確認で取り消す
- **THEN** API は呼ばれず、core.db は変わらない

### Requirement: core.db のタブは表を選んで行を見る
core.db のタブは表の一覧（名前と行数）を出し、選んだ表の行を表で出し、前後のページに移れなければならない（MUST）。隠した列は値の代わりに「（隠す）」と出す。

#### Scenario: 管理者の表を開く
- **WHEN** core.db のタブで staff を選ぶ
- **THEN** 管理者の行が出て、password_hash の列は「（隠す）」になる

### Requirement: seed のアカウントのタブは管理者と会員の表を出す
seed のアカウントのタブは、管理者と会員を別々の表で出し、番号の前提の注記と、定義はソースから読むので CLI を作り直していないと実際の seed とずれうることの注記を、表の上に出さなければならない（MUST）。停止中のアカウントは停止中とわかるように出す。

#### Scenario: タブを開く
- **WHEN** seed のアカウントのタブを開く
- **THEN** 管理者 7 人と会員 10 人の表が出て、S-000007 と M-000010 は停止中と出る

### Requirement: API の失敗は error.code と message を出す
どのタブでも、dashboard の API が失敗を返したら、HTTP の状態コード・error.code・message を出さなければならない（MUST）。

#### Scenario: 実行中にもう 1 つ押す
- **WHEN** 別の画面で実行中のときに db-status を実行し、409 が返る
- **THEN** 409・CLI_BUSY・その message が出る
