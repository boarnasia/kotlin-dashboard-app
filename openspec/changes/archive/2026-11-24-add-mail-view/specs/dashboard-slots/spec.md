# Spec Delta

## ADDED Requirements

### Requirement: Mailpit の待ち受けを確かめる
GET /api/slots は、Mailpit の SMTP（127.0.0.1:1025）と画面・API（127.0.0.1:8025）が待ち受けているかを、Caddy と同じ TCP の接続で確かめて返さなければならない（MUST）。HTTP で叩いてはならない（MUST NOT）。

#### Scenario: Mailpit を止めている
- **WHEN** 127.0.0.1:1025 と 8025 が待ち受けていない状態で GET /api/slots を呼ぶ
- **THEN** Mailpit の 2 つのポートは待ち受けていないで返る

## MODIFIED Requirements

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
