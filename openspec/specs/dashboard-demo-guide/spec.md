# dashboard-demo-guide Specification

## Purpose
CLI のデモの手順を dashboard の画面で読めるようにする。手順の原本は上原の管理するメモで、dashboard のリポジトリにはその写しを置く。

## Requirements

### Requirement: デモの手順はリポジトリの写しを表示する
dashboard は、リポジトリの docs/kotlin-demo.md を表示しなければならない（MUST）。この文書は原本（/tmp/kotlin-dashboard/kotlin-demo.md）の写しで、原本が変わったら写し直す。dashboard が原本を直接読んではならない（MUST NOT）。原本は手元の一時的な場所にあり、リポジトリだけで画面を再現できるようにするため。

#### Scenario: 手順のタブを開く
- **WHEN** 画面のデモの手順のタブを開く
- **THEN** docs/kotlin-demo.md の見出し・表・コードの区画が整形されて表示される

### Requirement: 文書の中のデータは架空のものだけ
docs/kotlin-demo.md に書くアカウント・パスワード・会社の名前は、seed と同じ架空のものだけでなければならない（MUST）。実在の人・会社・パスワードを書いてはならない（MUST NOT）。

#### Scenario: 写し直す
- **WHEN** 原本を docs/kotlin-demo.md に写し直す
- **THEN** 写した中身のアカウントは example.com のメールアドレスと demo-pass- のパスワードだけである

### Requirement: デモの手順に 3 アプリの URL の表を載せる
docs/kotlin-demo.md は、mypage・admin・dashboard の slot 1 の URL の表を持たなければならない（MUST）。表には、Caddy を通した https のホスト名（local1.kotlin-{アプリ}.yamashita109.com）と、直接の接続の http://127.0.0.1:{web のポート}/（5101・5201・5301）を載せる。前のポート（8081・8082・8090・5181・5182・5190）を書いてはならない（MUST NOT）。デモでブラウザから 3 つのアプリを開くときに、URL を探さずに済むようにするため。

#### Scenario: 手順のタブで URL を見る
- **WHEN** 画面のデモの手順のタブを開く
- **THEN** https://local1.kotlin-mypage.yamashita109.com/・https://local1.kotlin-admin.yamashita109.com/・https://local1.kotlin-dashboard.yamashita109.com/ と、直接の接続の URL が表で出る

#### Scenario: 前のポートが残っていない
- **WHEN** docs/kotlin-demo.md で 8081・8082・8090・5181・5182・5190 を探す
- **THEN** 1 つも見つからない
