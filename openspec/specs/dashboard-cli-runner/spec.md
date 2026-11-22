# dashboard-cli-runner Specification

## Purpose
dashboard から core-cli を、決めたコマンドの一覧だけに限って安全に実行し、CLI の --json の結果に終了コードなどを足して画面に返せるようにする。

## Requirements

### Requirement: 実行できるのは決めたコマンドだけ
api は、決めたコマンドの一覧だけを実行しなければならない（MUST）。GET /api/cli/commands は一覧（id・表示名・受け取る引数・確認が要るか・書き込むか）を返し、POST /api/cli/commands/{id}/runs で 1 つを実行する。一覧に無い id は 404 と UNKNOWN_COMMAND で断り、CLI を実行してはならない（MUST NOT）。画面や要求から、コマンドの名前や引数の文字列を自由に渡せてはならない（MUST NOT）。

#### Scenario: 一覧に無いコマンド
- **WHEN** POST /api/cli/commands/user-suspend/runs を呼ぶ
- **THEN** 404 で error.code は UNKNOWN_COMMAND になり、CLI は実行されない

#### Scenario: 管理者の一覧は実行できない
- **WHEN** POST /api/cli/commands/staff-list/runs を呼ぶ
- **THEN** 404 で error.code は UNKNOWN_COMMAND になる

#### Scenario: 一覧を見る
- **WHEN** GET /api/cli/commands を呼ぶ
- **THEN** db-reset-seed・db-migrate・db-status・db-reset・seed-all・user-list・item-list・order-list・notice-list・notice-visible・stock-history の 11 個が返り、db-reset-seed と db-reset だけが確認が要る

### Requirement: DB と seed のコマンド
db-migrate・db-status・db-reset・seed-all は、それぞれ core-cli の db migrate --json・db status --json・db reset --yes --json・seed all --json を実行しなければならない（MUST）。db-reset-seed は db reset --yes --json と seed all --json を、この順に続けて実行しなければならない（MUST）。どれも引数を受け取らず、--actor を付けない。

#### Scenario: seed を入れる
- **WHEN** POST /api/cli/commands/seed-all/runs を呼ぶ
- **THEN** core-cli に seed・all・--json の 3 つの引数が渡される

#### Scenario: 作り直して seed を入れる
- **WHEN** 本文 {"confirm": true} で db-reset-seed を実行する
- **THEN** core-cli が db・reset・--yes・--json で実行され、その後に seed・all・--json で実行される

#### Scenario: 作り直しが失敗する
- **WHEN** db-reset-seed を実行し、db reset が終了コード 0 以外で終わる
- **THEN** seed all は実行されず、結果に db reset の終了コードと output が出る

### Requirement: 一覧のコマンドは dashboard 用の管理者で読む
user-list・item-list・order-list・notice-list は core-cli の各 list を、notice-visible は notice visible を、stock-history は stock history を実行しなければならない（MUST）。どれも --actor S-000006（seed の dashboard 用の管理者）と --json を付けなければならない（MUST）。list と stock-history は limit（1〜500、既定 50）と offset（0 以上、既定 0）を、stock-history は商品の番号（I- と 6 桁の数字）を必須で受け取る。管理者の一覧（staff list）は staff:admin が要り S-000006 では読めないので、一覧に入れてはならない（MUST NOT）。

#### Scenario: 会員の一覧の 2 ページ目
- **WHEN** user-list を limit 10・offset 10 で実行する
- **THEN** core-cli に user・list・--actor・S-000006・--limit・10・--offset・10・--json が渡される

#### Scenario: 在庫の履歴
- **WHEN** stock-history を商品 I-000001 で実行する
- **THEN** core-cli に stock・history・I-000001・--actor・S-000006・--limit・50・--offset・0・--json が渡される

### Requirement: 引数は確かめてから配列で渡す
api は、受け取った引数を形と範囲で確かめ、誤りや知らない引数があれば 400 と BAD_PARAMS で断り、CLI を実行してはならない（MUST NOT）。CLI はシェルを通さずに起動し、引数は 1 つずつ配列の要素として渡さなければならない（MUST）。

#### Scenario: 番号の形が違う
- **WHEN** stock-history を商品 "I-000001; rm -rf ~" で実行する
- **THEN** 400 で error.code は BAD_PARAMS になり、CLI は実行されない

#### Scenario: 範囲の外
- **WHEN** user-list を limit 501 で実行する
- **THEN** 400 で error.code は BAD_PARAMS になる

### Requirement: CLI には core.db の場所と app-id を環境変数で渡す
api は CLI を起動するとき、環境変数 CORE_DB_PATH に対象の core.db の絶対パスを、CORE_APP_ID に 3（CLI に割り当てた app-id）を渡し、作業ディレクトリを core.db のあるディレクトリにしなければならない（MUST）。対象は要求の本文の target（GET /api/slots の core の DB の ID）で選び、省いたら設定の CORE_DB_PATH とする。CLI は .env より環境変数を優先するので、作業ディレクトリに別の .env があっても対象の core.db が使われる。

#### Scenario: 作業ディレクトリに別の .env がある
- **WHEN** core.db のディレクトリに CORE_DB_PATH=other.db の .env がある状態で db-status を実行する
- **THEN** 対象の core.db の状況が返る

#### Scenario: mypage の core.db を対象にする
- **WHEN** 本文の target に slot 2 の mypage の worktree の core の DB の ID を入れて seed-all を実行する
- **THEN** CLI に CORE_DB_PATH としてその worktree の core.db の絶対パスが、CORE_APP_ID として 3 が渡される

#### Scenario: target を省く
- **WHEN** target を入れずに db-status を実行する
- **THEN** CLI に CORE_DB_PATH として設定の CORE_DB_PATH が渡される

### Requirement: 結果は CLI の --json を包んで返す
CLI が終了したら、終了コードによらず 200 で {commandId, target, args, exitCode, durationMs, output, stderr, steps} を返さなければならない（MUST）。output は CLI の標準出力の JSON をそのまま入れ、args は CLI のパスを除いた引数の配列とする。target は対象の DB の ID・slot・アプリ・ブランチ・パスとする。steps は実行した CLI ごとの {args, exitCode, durationMs, output, stderr} の並びで、ほかの欄は最後に実行したものとする（durationMs は合計）。終了コードが 0 以外でも 200 とし、失敗は exitCode と output.error で示す。

#### Scenario: 権限が無くて失敗する
- **WHEN** S-000006 が停止中の core.db で user-list を実行し、CLI が終了コード 7 で終わる
- **THEN** 200 で exitCode は 7、output.ok は false、output.error.code は FORBIDDEN になる

#### Scenario: core.db が無い
- **WHEN** core.db が無い状態で db-status を実行する
- **THEN** 200 で exitCode は 3、output.error.code は DB_NOT_FOUND になる

#### Scenario: 対象が結果に出る
- **WHEN** slot 1 の admin の worktree の core.db を対象に db-status を実行する
- **THEN** 結果の target に slot 1・admin・その worktree のブランチと core.db のパスが入り、steps は 1 つになる

### Requirement: 標準出力が JSON でなければ失敗にする
CLI の標準出力が 1 つの JSON オブジェクトとして読めないときは、502 と CLI_BAD_OUTPUT を返し、終了コード・標準出力の先頭・標準エラーの先頭を一緒に返さなければならない（MUST）。

#### Scenario: CLI が JSON 以外を出す
- **WHEN** 標準出力に JSON でない文字列を出して終わる CLI を設定して db-status を実行する
- **THEN** 502 で error.code は CLI_BAD_OUTPUT になり、その文字列の先頭が返る

### Requirement: 実行は時間で打ち切る
api は、CLI が CORE_CLI_TIMEOUT_SECONDS 秒（省いたら 60 秒）で終わらなければ、そのプロセスと子のプロセスを止め、504 と CLI_TIMEOUT を返さなければならない（MUST）。

#### Scenario: 終わらない CLI
- **WHEN** タイムアウトを 1 秒にし、終わらない CLI を設定して db-status を実行する
- **THEN** 1 秒ほどで 504 と CLI_TIMEOUT が返り、CLI のプロセスは残らない

### Requirement: 同時に実行するのは 1 つだけ
api は、CLI を同時に 1 つだけ実行しなければならない（MUST）。db-reset-seed は、db reset の開始から seed all の終了までを 1 つの実行とする。実行中に別の実行を求められたら、待たせずに 409 と CLI_BUSY で断り、実行中のコマンドの id を返さなければならない（MUST）。db reset や seed all の途中に別の書き込みが混ざらないようにするため。

#### Scenario: seed の途中にもう 1 つ実行する
- **WHEN** seed-all の実行中に db-status を実行する
- **THEN** db-status は 409 で error.code は CLI_BUSY になり、seed-all はそのまま終わる

#### Scenario: 作り直しと seed の間に実行する
- **WHEN** db-reset-seed の db reset が終わり seed all が始まる前に db-status を実行する
- **THEN** db-status は 409 で error.code は CLI_BUSY になり、runningCommandId は db-reset-seed になる

### Requirement: db reset は確認を求める
db-reset と db-reset-seed は、要求の本文に "confirm": true が無ければ 400 と CONFIRM_REQUIRED で断り、CLI を実行してはならない（MUST NOT）。

#### Scenario: 確認が無い
- **WHEN** 本文 {} で POST /api/cli/commands/db-reset/runs を呼ぶ
- **THEN** 400 で error.code は CONFIRM_REQUIRED になり、core.db は変わらない

#### Scenario: 確認がある
- **WHEN** 本文 {"confirm": true} で db-reset を実行する
- **THEN** core-cli に db・reset・--yes・--json が渡される

#### Scenario: 作り直して seed を入れるのに確認が無い
- **WHEN** 本文 {} で db-reset-seed を実行する
- **THEN** 400 で error.code は CONFIRM_REQUIRED になり、CLI は 1 度も実行されない

### Requirement: 対象は core の DB の ID だけで選ぶ
本文の target は、GET /api/slots が返す DB の ID のうち、種類が core のものでなければならない（MUST）。パスを受け取ってはならない（MUST NOT）。知らない ID は 400 と UNKNOWN_TARGET、core でない DB（mypage.db・admin.db）は 400 と BAD_TARGET で断り、CLI を実行してはならない（MUST NOT）。core.db のディレクトリが無いときは 409 と TARGET_DIR_NOT_FOUND で断り、ディレクトリを作ってはならない（MUST NOT）。

#### Scenario: mypage.db を対象にする
- **WHEN** target に mypage の DB の ID を入れて db-status を実行する
- **THEN** 400 で error.code は BAD_TARGET になり、CLI は実行されない

#### Scenario: 知らない ID
- **WHEN** target に "/tmp/other.db" を入れて db-status を実行する
- **THEN** 400 で error.code は UNKNOWN_TARGET になり、CLI は実行されない

#### Scenario: var のディレクトリが無い worktree
- **WHEN** var のディレクトリが無い worktree の core の DB の ID を target にして db-migrate を実行する
- **THEN** 409 で error.code は TARGET_DIR_NOT_FOUND になり、ディレクトリは作られない
