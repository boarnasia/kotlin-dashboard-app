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
