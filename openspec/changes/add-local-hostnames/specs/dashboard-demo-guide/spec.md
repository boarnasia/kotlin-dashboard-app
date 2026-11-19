## ADDED Requirements

### Requirement: デモの手順に 3 アプリの URL の表を載せる
docs/kotlin-demo.md は、mypage・admin・dashboard の slot 1 の URL の表を持たなければならない（MUST）。表には、Caddy を通した https のホスト名（local1.kotlin-{アプリ}.yamashita109.com）と、直接の接続の http://127.0.0.1:{web のポート}/（5101・5201・5301）を載せる。前のポート（8081・8082・8090・5181・5182・5190）を書いてはならない（MUST NOT）。デモでブラウザから 3 つのアプリを開くときに、URL を探さずに済むようにするため。

#### Scenario: 手順のタブで URL を見る
- **WHEN** 画面のデモの手順のタブを開く
- **THEN** https://local1.kotlin-mypage.yamashita109.com/・https://local1.kotlin-admin.yamashita109.com/・https://local1.kotlin-dashboard.yamashita109.com/ と、直接の接続の URL が表で出る

#### Scenario: 前のポートが残っていない
- **WHEN** docs/kotlin-demo.md で 8081・8082・8090・5181・5182・5190 を探す
- **THEN** 1 つも見つからない
