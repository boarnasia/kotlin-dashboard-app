# dashboard-db-viewer Specification

## Purpose
core.db の表と行を、書き換える心配なしに dashboard から見られるようにする。CLI の --json に出ない列（状態の履歴の内部の値など）を確かめるのに使う。

## Requirements

### Requirement: DB は読み取り専用で開く
api は、DB の ID が指す SQLite のファイルを読み取り専用の接続で開き、書き込みの文を実行できない状態で読まなければならない（MUST）。ファイルが無ければ作らずに 404 と DB_FILE_NOT_FOUND を返し、message にそのパスを書かなければならない（MUST）。mypage・admin の api が動いていて WAL のファイルがあっても読めなければならない（MUST）。ファイルはあるが開けないときは、503 と DB_OPEN_FAILED を返し、message に理由を書く。

#### Scenario: 開けない
- **WHEN** SQLite のファイルでない中身のファイルを指す DB の ID で表の一覧を呼ぶ
- **THEN** 503 で error.code は DB_OPEN_FAILED になる

#### Scenario: core.db が無い
- **WHEN** var/core.db が無い worktree の core の DB の ID で GET /api/db/sources/{dbId}/tables を呼ぶ
- **THEN** 404 で error.code は DB_FILE_NOT_FOUND になり、そのパスにファイルは作られない

#### Scenario: 見ても変わらない
- **WHEN** 表の一覧と全ての表の行を読む
- **THEN** DB のファイルの中身と更新時刻は変わらない

#### Scenario: mypage の api が動いている
- **WHEN** slot 1 の mypage の api が動いている状態で、その worktree の mypage.db の表の一覧を読む
- **THEN** 表の一覧が返り、mypage の api は止まらずに動き続ける

### Requirement: 表の一覧を返す
GET /api/db/sources/{dbId}/tables は、その DB の表（sqlite_ で始まる SQLite の内部の表を除く）を名前の順に、表ごとの名前・行数・列（名前と型と隠すか）とともに返さなければならない（MUST）。応答には、DB の ID・アプリ・種類・パス・ファイルの大きさ・更新時刻も含める。

#### Scenario: seed の後に一覧を見る
- **WHEN** seed all の後に、dashboard の core の DB の ID で GET /api/db/sources/{dbId}/tables を呼ぶ
- **THEN** member・staff・item・orders・notice などの表が行数とともに返り、sqlite_sequence は含まれない

#### Scenario: admin.db の一覧を見る
- **WHEN** admin の worktree の admin の DB の ID で呼ぶ
- **THEN** audit_log・flyway_schema_history・session の表が返る

### Requirement: 表の行を上限つきで返す
GET /api/db/sources/{dbId}/tables/{name}/rows は limit（1〜500、既定 100）と offset（0 以上、既定 0）を受け取り、{table, columns, rows, total, limit, offset, sort} を返さなければならない（MUST）。並べ替えを指定しないときの rows は rowid の昇順（rowid の無い表は主キーの順）で、各行は列の順の値の配列とする。表の一覧に無い名前は 404 と TABLE_NOT_FOUND、範囲の外は 400 と BAD_PARAMS で断らなければならない（MUST）。

#### Scenario: 会員を 2 ページ目から見る
- **WHEN** 会員が 10 人の core.db で GET /api/db/sources/{dbId}/tables/member/rows?limit=3&offset=3 を呼ぶ
- **THEN** 4〜6 人目の行が返り、total は 10 になる

#### Scenario: 表の名前に SQL を混ぜる
- **WHEN** GET /api/db/sources/{dbId}/tables/member;DROP TABLE member/rows を呼ぶ
- **THEN** 404 で error.code は TABLE_NOT_FOUND になり、表は消えない

### Requirement: パスワードのハッシュの列は隠す
どの DB でも、名前に password を含むか _hash で終わる列（member と staff の password_hash、mypage と admin の session の token_hash など）は、列の一覧には masked として出し、値は全ての行で null にして返さなければならない（MUST）。ハッシュはデモに要らず、画面に写したものから漏らさないため。

#### Scenario: 管理者の行を見る
- **WHEN** core.db の staff の行を読む
- **THEN** password_hash の列は masked が true で、どの行の値も null になる

#### Scenario: mypage のセッションを見る
- **WHEN** mypage.db の session の行を読む
- **THEN** token_hash の列は masked が true で、どの行の値も null になる

#### Scenario: admin のセッションを見る
- **WHEN** admin.db の session の行を読む
- **THEN** token_hash の列は masked が true で、どの行の値も null になる

### Requirement: 画面に出しにくい値は置き換える
BLOB の値は、中身を返さず、バイト数を示す文字列（例 "<BLOB 16 バイト>"）に置き換えなければならない（MUST）。整数は桁あふれを避けるため、内部 ID のような 2^53 を超えうる値を含めて文字列で返さなければならない（MUST）。

#### Scenario: 内部 ID を見る
- **WHEN** GET /api/db/tables/member/rows を呼ぶ
- **THEN** id の列の値は CLI の --json と同じ数字の文字列になる

### Requirement: DB は API が決めた ID だけで選ぶ
DB のビューワーの要求は、GET /api/slots が返す DB の ID だけで DB を選ばなければならない（MUST）。パスやファイルの名前を要求で受け取ってはならない（MUST NOT）。知らない ID は 404 と UNKNOWN_DB で断り、どのファイルも開いてはならない（MUST NOT）。

#### Scenario: 知らない ID
- **WHEN** GET /api/db/sources/no-such-db/tables を呼ぶ
- **THEN** 404 で error.code は UNKNOWN_DB になる

#### Scenario: パスを渡そうとする
- **WHEN** GET /api/db/sources/..%2F..%2Fetc%2Fpasswd/tables を呼ぶ
- **THEN** 404 で error.code は UNKNOWN_DB になり、そのパスのファイルは開かれない

### Requirement: 実在する列だけで並べ替える
行の要求は、sort（列の名前）と order（asc か desc、既定 asc）で並べ替えられなければならない（MUST）。sort は、その表に実在し、隠していない列の名前と一致するときだけ使い、ほかは 400 と BAD_PARAMS で断らなければならない（MUST）。並べ替えは表の全ての行にかけてから limit と offset で切り、同じ値の行は rowid の順にする。応答の sort に、使った列と向きを返す。

#### Scenario: 名前の降順
- **WHEN** member の行を sort=name&order=desc で読む
- **THEN** 表の全ての会員を名前の降順にした先頭の行が返り、sort は name と desc になる

#### Scenario: 無い列
- **WHEN** member の行を sort=name;DROP TABLE member で読む
- **THEN** 400 で error.code は BAD_PARAMS になり、表は消えない

#### Scenario: 隠した列
- **WHEN** member の行を sort=password_hash で読む
- **THEN** 400 で error.code は BAD_PARAMS になる

### Requirement: ファイルの更新時刻を返す
表の一覧の応答のファイルの更新時刻は、DB のファイルと、あれば同じ名前の -wal のファイルのうち新しいほうでなければならない（MUST）。WAL では書き込みが先に -wal のファイルに入り、DB のファイルの時刻が変わらないため。

#### Scenario: api が書き込んだ直後
- **WHEN** mypage の api が mypage.db に書き込み、-wal のファイルだけが新しくなった
- **THEN** 更新時刻は -wal のファイルの時刻になる
