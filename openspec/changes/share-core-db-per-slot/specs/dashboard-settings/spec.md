## ADDED Requirements

### Requirement: 起動したときに core.db のパスをログに出す
api は起動したときに、使う core.db の解決した絶対パス（`~/` を展開し、相対パスはリポジトリの根から解決したもの）を INFO のログに 1 行出さなければならない（MUST）。このパスは CLI に渡す既定の CORE_DB_PATH と同じでなければならない（MUST）。CORE_DB_PATH が未設定なら、未設定であることを 1 行出さなければならない（MUST）。同じ slot のアプリが同じ core.db を共有しているかを、起動のログで確かめられるようにするため。

#### Scenario: 共有の core.db を指す
- **WHEN** .env に `CORE_DB_PATH=~/Library/Application Support/kotlin-sample/slot1/core.db` を書いて api を起動する
- **THEN** 起動のログに、ホームのディレクトリから始まる `.../Library/Application Support/kotlin-sample/slot1/core.db` の絶対パスが 1 行出る

#### Scenario: CORE_DB_PATH が未設定
- **WHEN** .env にも環境変数にも CORE_DB_PATH が無い状態で api を起動する
- **THEN** api は起動し、起動のログに CORE_DB_PATH が未設定であることが 1 行出る
