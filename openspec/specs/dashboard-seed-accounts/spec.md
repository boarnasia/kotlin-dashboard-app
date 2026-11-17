# dashboard-seed-accounts Specification

## Purpose
seed で入る管理者と会員のログインに使う値（番号・メールアドレス・パスワード・権限）を、定義ファイルを開かずに dashboard で見られるようにする。

## Requirements

### Requirement: アカウントは seed の定義ファイルから読む
GET /api/seed-accounts は、CORE_SEED_DIR の staff.json と user.json を読み、CLI を実行せずに管理者と会員の一覧を返さなければならない（MUST）。CLI の --json はパスワードを出さないので、定義ファイルを正とする。ディレクトリかファイルが無いときは 503 と SEED_NOT_FOUND、JSON として読めないときは 500 と SEED_INVALID を返さなければならない（MUST）。

#### Scenario: 同梱の定義を読む
- **WHEN** CORE_SEED_DIR を省いて GET /api/seed-accounts を呼ぶ
- **THEN** ../kotlin-cli-app/apps/cli/src/main/resources/seed の定義から、管理者 7 人と会員 10 人が返る

#### Scenario: 定義のディレクトリが無い
- **WHEN** CORE_SEED_DIR に存在しないディレクトリを設定して呼ぶ
- **THEN** 503 で error.code は SEED_NOT_FOUND になる

### Requirement: 番号は定義の順に振る
管理者の番号は、staff.json の bootstrap を S-000001 とし、staff の並びの順に S-000002 から振らなければならない（MUST）。会員の番号は user.json の users の並びの順に M-000001 から振らなければならない（MUST）。空の core.db に seed all を入れたときの番号と一致する。応答には、この前提（空の core.db に seed all を入れたときの番号であること）と、CLI を作り直していないと実際の seed とずれうることを示す注記を含めなければならない（MUST）。

#### Scenario: dashboard 用の管理者
- **WHEN** 同梱の定義で GET /api/seed-accounts を呼ぶ
- **THEN** 6 番目の管理者は S-000006・dashboard@example.com・権限 member:read と order:read になる

### Requirement: 出す項目
管理者は番号・メールアドレス・名前・パスワード・権限・状態（active か suspended）・停止の理由を、会員は番号・メールアドレス・名前・パスワード・状態・停止の理由を返さなければならない（MUST）。bootstrap の管理者の権限は 8 種類の全てとし、status を省いた定義は active とする。

#### Scenario: 停止中の会員
- **WHEN** 同梱の定義で GET /api/seed-accounts を呼ぶ
- **THEN** M-000010 は status が suspended で、停止の理由に「テスト用に停止」が出る

#### Scenario: 最初の管理者
- **WHEN** 同梱の定義で GET /api/seed-accounts を呼ぶ
- **THEN** S-000001 は admin@example.com・demo-pass-001 で、権限は 8 種類の決めた順の全てになる
