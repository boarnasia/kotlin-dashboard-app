# dashboard-slots Specification

## Purpose
mypage・admin・dashboard の 3 つのリポジトリの worktree が、どの slot にあり、何が起動しているかを、dashboard から読むだけで一覧できるようにする。

## Requirements

### Requirement: 3 つのリポジトリの worktree を探す
GET /api/slots は、dashboard のリポジトリの隣にある kotlin-mypage-app・kotlin-admin-app・kotlin-dashboard-app の worktree を、それぞれの git worktree list --porcelain から探して返さなければならない（MUST）。隣は、dashboard の主の worktree（git の共通のディレクトリを持つもの）の親のディレクトリとする。dashboard を別の worktree で動かしても同じリポジトリを見るため。リポジトリが無いか git が失敗したときは、そのアプリの worktree を空にし、警告に理由を入れる。

#### Scenario: 3 つの主の worktree だけがある
- **WHEN** 3 つのリポジトリにそれぞれ主の worktree だけがある状態で GET /api/slots を呼ぶ
- **THEN** mypage・admin・dashboard の worktree が 1 つずつ返る

#### Scenario: dashboard を worktree で動かす
- **WHEN** kotlin-dashboard-app の主の worktree と別の場所にある worktree から api を起動して GET /api/slots を呼ぶ
- **THEN** 主の worktree の隣の kotlin-mypage-app と kotlin-admin-app の worktree が返る

#### Scenario: admin のリポジトリが無い
- **WHEN** 隣に kotlin-admin-app が無い状態で GET /api/slots を呼ぶ
- **THEN** admin の worktree は空で、警告に REPO_NOT_FOUND と探したパスが入り、ほかのアプリの worktree は返る

### Requirement: worktree ごとにパス・ブランチ・slot を返す
GET /api/slots は、worktree ごとに、アプリ・パス（絶対パス）・ブランチ（detached なら null と HEAD の commit）・slot を返さなければならない（MUST）。slot は、その worktree の .env の LOCAL_SLOT から、アプリと同じ規則（前後の空白を外し、無いか空なら 1）で求める。1〜5 の 1 文字でない値は、slot を null とし、元の値を「不正」として返さなければならない（MUST）。worktree のディレクトリが無いもの（git が prunable とするもの）も、無いとわかる形で返す。

#### Scenario: feature のブランチの worktree
- **WHEN** kotlin-mypage-app の worktree が feature/points のブランチで、その .env に LOCAL_SLOT=2 がある
- **THEN** その worktree は branch が feature/points、slot が 2 で返る

#### Scenario: LOCAL_SLOT が無い
- **WHEN** worktree に .env が無い
- **THEN** その worktree の slot は 1 で返る

#### Scenario: 不正な値
- **WHEN** worktree の .env に LOCAL_SLOT=6 がある
- **THEN** その worktree の slot は null で、不正な値として "6" が返る

### Requirement: ポートの待ち受けを確かめる
slot が決まった worktree ごとに、api のポート 8{アプリの番号}0{N} と web のポート 5{アプリの番号}0{N}（mypage 1・admin 2・dashboard 3）が待ち受けているかを、127.0.0.1 への TCP の接続で確かめて返さなければならない（MUST）。接続は短い時間（200ms）で打ち切り、待ち受けていないものとする。slot が不正な worktree は確かめない。

#### Scenario: admin の slot 2 の api だけが起動している
- **WHEN** 127.0.0.1:8202 だけが待ち受けている状態で、slot 2 の admin の worktree がある
- **THEN** その worktree の api は待ち受け中、web は待ち受けていないで返る

#### Scenario: 応答しないポート
- **WHEN** 接続しても応答が返らないポートを確かめる
- **THEN** 打ち切りの時間ほどで待ち受けていないとして返り、一覧の応答は待たされ続けない

### Requirement: Caddy の待ち受けを確かめる
GET /api/slots は、127.0.0.1:443 が待ち受けているかを、ポートと同じ TCP の接続で確かめ、確かめた時刻とともに返さなければならない（MUST）。

#### Scenario: Caddy を起動していない
- **WHEN** 127.0.0.1:443 が待ち受けていない状態で GET /api/slots を呼ぶ
- **THEN** Caddy は待ち受けていないで返り、確かめた時刻が入る

### Requirement: 同じ slot の重なりを警告する
同じアプリで、同じ slot の worktree が 2 つ以上あるときは、警告 DUPLICATE_SLOT として、アプリ・slot・その worktree を返さなければならない（MUST）。ポートがぶつかり、待ち受けがどちらの worktree のものかわからないため。

#### Scenario: mypage の 2 つの worktree が slot 1
- **WHEN** kotlin-mypage-app の 2 つの worktree の .env がどちらも LOCAL_SLOT=1
- **THEN** 警告に DUPLICATE_SLOT・mypage・slot 1・その 2 つの worktree が入る

#### Scenario: 別のアプリの同じ slot
- **WHEN** mypage と admin の worktree がどちらも slot 1
- **THEN** DUPLICATE_SLOT の警告は出ない

### Requirement: worktree ごとの DB を返す
GET /api/slots は、worktree ごとに、見せる DB（ID・種類・パス・実体のパス・パスの出どころ・ファイルがあるか・更新時刻）を返さなければならない（MUST）。種類は、mypage が core と mypage、admin が core と admin、dashboard が core（CLI が使う core.db）とする。パスは、その worktree の .env の CORE_DB_PATH・MYPAGE_DB_PATH・ADMIN_DB_PATH を worktree の根から解いて求め、無ければ各リポジトリの既定（./var/core.db・./var/mypage.db・./var/admin.db）とする。実体のパスは、シンボリックリンクを解いた絶対パスとし、ファイルが無ければ、あるところまでの親を解いてファイルの名前を足したものとする。画面が、同じファイルを指す DB を 1 つにまとめるため。

#### Scenario: .env に書いていない
- **WHEN** kotlin-admin-app の worktree の .env に ADMIN_DB_PATH が無い
- **THEN** admin の DB のパスはその worktree の var/admin.db で、出どころは既定になる

#### Scenario: dashboard 自身
- **WHEN** 環境変数で CORE_DB_PATH を指定して dashboard の api を起動する
- **THEN** 動いている dashboard の worktree の core の DB のパスは、その環境変数の値になる

#### Scenario: シンボリックリンクで同じファイルを指す
- **WHEN** mypage の .env の CORE_DB_PATH がシンボリックリンクのパスで、admin の .env がその実体のパスを指す
- **THEN** 2 つの core の DB のパスは違い、実体のパスは同じになる

### Requirement: DB の ID は API が決める
DB の ID は、API が worktree のパスと種類から決め、同じ worktree と種類なら api を起動し直しても同じ値でなければならない（MUST）。ID はパスを含んではならない（MUST NOT）。画面の URL に残しても、パスを書き換えて別のファイルを指せないようにするため。

#### Scenario: 起動し直す
- **WHEN** GET /api/slots で DB の ID を得てから api を起動し直し、もう一度呼ぶ
- **THEN** 同じ DB の ID が返る

### Requirement: 読むだけにする
GET /api/slots は、git の worktree・.env・DB のファイルを読むだけで、書き換えてはならない（MUST NOT）。プロセスの起動や停止をしてはならない（MUST NOT）。git の結果は短い時間（10 秒まで）使い回してよい（MAY）。DB のファイルが無くても作ってはならない（MUST NOT）。

#### Scenario: DB のファイルが無い worktree
- **WHEN** var/core.db が無い worktree がある状態で GET /api/slots を呼ぶ
- **THEN** その DB はファイルが無いとして返り、ファイルは作られない

### Requirement: Mailpit の待ち受けを確かめる
GET /api/slots は、Mailpit の SMTP（127.0.0.1:1025）と画面・API（127.0.0.1:8025）が待ち受けているかを、Caddy と同じ TCP の接続で確かめて返さなければならない（MUST）。HTTP で叩いてはならない（MUST NOT）。

#### Scenario: Mailpit を止めている
- **WHEN** 127.0.0.1:1025 と 8025 が待ち受けていない状態で GET /api/slots を呼ぶ
- **THEN** Mailpit の 2 つのポートは待ち受けていないで返る
