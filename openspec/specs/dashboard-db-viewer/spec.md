# dashboard-db-viewer Specification

## Purpose
core.db の表と行を、書き換える心配なしに dashboard から見られるようにする。CLI の --json に出ない列（状態の履歴の内部の値など）を確かめるのに使う。

## Requirements

### Requirement: core.db は読み取り専用で開く
api は core.db を SQLite の読み取り専用の接続で開き、書き込みの文を実行できない状態で読まなければならない（MUST）。core.db のファイルが無ければ作らずに 404 と CORE_DB_NOT_FOUND を返さなければならない（MUST）。

#### Scenario: core.db が無い
- **WHEN** CORE_DB_PATH のファイルが無い状態で GET /api/db/tables を呼ぶ
- **THEN** 404 で error.code は CORE_DB_NOT_FOUND になり、そのパスにファイルは作られない

#### Scenario: 見ても変わらない
- **WHEN** 表の一覧と全ての表の行を読む
- **THEN** core.db の中身と更新時刻は変わらない

### Requirement: 表の一覧を返す
GET /api/db/tables は、core.db の表（sqlite_ で始まる SQLite の内部の表を除く）を名前の順に、表ごとの名前・行数・列（名前と型）とともに返さなければならない（MUST）。

#### Scenario: seed の後に一覧を見る
- **WHEN** seed all の後に GET /api/db/tables を呼ぶ
- **THEN** member・staff・item・orders・notice などの表が行数とともに返り、sqlite_sequence は含まれない

### Requirement: 表の行を上限つきで返す
GET /api/db/tables/{name}/rows は limit（1〜500、既定 100）と offset（0 以上、既定 0）を受け取り、{table, columns, rows, total, limit, offset} を返さなければならない（MUST）。rows は rowid の昇順で、各行は列の順の値の配列とする。表の一覧に無い名前は 404 と TABLE_NOT_FOUND、範囲の外は 400 と BAD_PARAMS で断らなければならない（MUST）。

#### Scenario: 会員を 2 ページ目から見る
- **WHEN** 会員が 10 人の core.db で GET /api/db/tables/member/rows?limit=3&offset=3 を呼ぶ
- **THEN** 4〜6 人目の行が返り、total は 10 になる

#### Scenario: 表の名前に SQL を混ぜる
- **WHEN** GET /api/db/tables/member;DROP TABLE member/rows を呼ぶ
- **THEN** 404 で error.code は TABLE_NOT_FOUND になり、表は消えない

### Requirement: パスワードのハッシュの列は隠す
名前に password を含むか _hash で終わる列（member と staff の password_hash など）は、列の一覧には masked として出し、値は全ての行で null にして返さなければならない（MUST）。ハッシュはデモに要らず、画面に写したものから漏らさないため。

#### Scenario: 管理者の行を見る
- **WHEN** GET /api/db/tables/staff/rows を呼ぶ
- **THEN** password_hash の列は masked が true で、どの行の値も null になる

### Requirement: 画面に出しにくい値は置き換える
BLOB の値は、中身を返さず、バイト数を示す文字列（例 "<BLOB 16 バイト>"）に置き換えなければならない（MUST）。整数は桁あふれを避けるため、内部 ID のような 2^53 を超えうる値を含めて文字列で返さなければならない（MUST）。

#### Scenario: 内部 ID を見る
- **WHEN** GET /api/db/tables/member/rows を呼ぶ
- **THEN** id の列の値は CLI の --json と同じ数字の文字列になる
