# Spec Delta

## MODIFIED Requirements

### Requirement: dashboard の API のエラーは決まった形で返す
dashboard の API が自分で失敗を返すときは、HTTP の状態コードと、本文 {"error":{"code","message"}} を返さなければならない（MUST）。設定が未設定のときは 503 と SETTINGS_MISSING、設定したファイルやディレクトリが無いときは 503 と、それぞれ CLI_NOT_FOUND・SEED_NOT_FOUND を返さなければならない（MUST）。DB のファイルが無いときは、DB のビューワーの決まり（404 と DB_FILE_NOT_FOUND）に従う。message には、どの設定を直せばよいかを書く。

#### Scenario: CLI が未設定のまま実行する
- **WHEN** CORE_CLI_PATH が未設定のまま CLI の実行を呼ぶ
- **THEN** 503 で error.code は SETTINGS_MISSING、message に CORE_CLI_PATH が出る
