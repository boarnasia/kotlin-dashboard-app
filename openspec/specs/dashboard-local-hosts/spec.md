# dashboard-local-hosts Specification

## Purpose
手元の Mac の /etc/hosts に、Kotlin 試作のホスト名（ops/Caddyfile のサイトのアドレス）を 127.0.0.1 に向ける行を、印を付けた区間だけを書き直す ops/hosts.sh で、手を入れずにそろえられるようにする。

## Requirements

### Requirement: ホスト名の一覧は ops/Caddyfile から作る
ops/hosts.sh は、/etc/hosts に書くホスト名の一覧を、ops/Caddyfile のサイトのアドレスから作らなければならない（MUST）。一覧を別に持ってはならない（MUST NOT）。Caddyfile と hosts が食い違わないようにするため。

#### Scenario: 今の Caddyfile
- **WHEN** 今の ops/Caddyfile から一覧を作る
- **THEN** 15 個の local{N}.kotlin-{アプリ}.yamashita109.com と mail.kotlin-dashboard.yamashita109.com の 16 個が、Caddyfile の順に並ぶ

### Requirement: 印を付けた区間だけを書き直す
sudo ops/hosts.sh は、/etc/hosts の # BEGIN kotlin-local の行から # END kotlin-local の行までの区間を、一覧のホスト名を 127.0.0.1 に向ける行で書き直さなければならない（MUST）。区間が無ければ、ファイルの最後に足さなければならない（MUST）。区間の外の行は、次の要件で区間に移す行を除いて、変えてはならない（MUST NOT）。書き直した後の中身が同じなら、書いてはならない（MUST NOT）。

#### Scenario: 区間が無い
- **WHEN** 区間も Kotlin 試作の行も無い hosts のファイルに実行する
- **THEN** 元の行はそのままで、最後に 16 行の区間が足される

#### Scenario: 古い区間
- **WHEN** 区間に古いホスト名の行がある hosts のファイルに実行する
- **THEN** 区間の中だけが一覧の 16 行になり、区間の前後の行は変わらない

#### Scenario: 2 回目
- **WHEN** 書き直した直後に、もう一度実行する
- **THEN** 「変わりなし」を出して 0 で終わり、ファイルは変わらず、バックアップも増えない

### Requirement: 区間の外の Kotlin 試作の行を区間に移す
区間の外に、一覧のホスト名を 127.0.0.1 に向ける行があれば、ops/hosts.sh はその行を全て表示してから、区間の外から消し、区間に入れなければならない（MUST）。README の手順で足した見出しの行（# Kotlin 試作（ADR 0007））も一緒に消す。一覧に無いホスト名で kotlin- を含む行は、動かさずに警告を出さなければならない（MUST）。

#### Scenario: 手で足した 16 行
- **WHEN** 区間が無く、区間の外に見出しの行と 16 行がある hosts のファイルに実行する
- **THEN** 移す 16 行が表示され、見出しの行と 16 行が区間の外から消え、区間に 16 行が入る。localhost などのほかの行は残る

#### Scenario: 一覧に無い kotlin- の行
- **WHEN** 区間の外に 127.0.0.1 local9.kotlin-mypage.yamashita109.com がある
- **THEN** その行は残り、警告が出る

### Requirement: 書く前にバックアップを取る
ops/hosts.sh は、ファイルを書き直す前に、書く前の中身を同じディレクトリの別のファイル（元の名前に .kotlin-local.{日時}.bak を付けたもの）に写さなければならない（MUST）。書き直しは、元のファイルの持ち主と権限を保たなければならない（MUST）。

#### Scenario: 書き直したとき
- **WHEN** 区間が古い hosts のファイルに実行する
- **THEN** 書く前の中身と同じバックアップが 1 つでき、元のファイルの持ち主と権限は変わらない

### Requirement: 壊れた区間では書かない
区間の印が壊れているとき（BEGIN が 2 つ以上、END が無い、END が BEGIN より先、BEGIN が無いのに END がある）は、ops/hosts.sh は何も書かずに、行の番号と理由を出して、0 でも 1 でもない終了コードで終わらなければならない（MUST）。

#### Scenario: END が無い
- **WHEN** # BEGIN kotlin-local だけがあり # END kotlin-local が無い hosts のファイルに実行する
- **THEN** ファイルは変わらず、BEGIN の行の番号と理由が出て、終了コードは 2 になる

### Requirement: --check は合うかだけを見る
ops/hosts.sh --check は、ファイルを書かずに、区間があり、区間の中身が一覧と同じで、区間の外に一覧のホスト名の行が無ければ 0 で、そうでなければ違いを出して 1 で終わらなければならない（MUST）。sudo なしで動かなければならない（MUST）。

#### Scenario: 合っている
- **WHEN** 書き直した後に、一般のユーザーで ops/hosts.sh --check を実行する
- **THEN** 0 で終わり、ファイルは変わらない

#### Scenario: 合っていない
- **WHEN** 区間の外に 16 行があり区間が無い状態で ops/hosts.sh --check を実行する
- **THEN** 違いが出て 1 で終わり、ファイルは変わらない

### Requirement: 書けないときは sudo を促す
ops/hosts.sh を、hosts のファイルを書けないユーザーで、書き直しが要る状態で実行したときは、何も書かずに sudo ops/hosts.sh で実行するように出して、0 以外で終わらなければならない（MUST）。

#### Scenario: sudo なし
- **WHEN** 一般のユーザーで、書き直しが要る /etc/hosts に ops/hosts.sh を実行する
- **THEN** sudo で実行するように出て、0 以外で終わり、/etc/hosts は変わらない

### Requirement: テストは一時ファイルで行う
ops/hosts.sh のテストは、/etc/hosts の代わりに一時ファイルを使わなければならない（MUST）。/etc/hosts を読み書きしてはならない（MUST NOT）。

#### Scenario: テストを実行する
- **WHEN** sh ops/hosts_test.sh を実行する
- **THEN** 区間が無い・古い・壊れている・区間の外の行・2 回目・--check・バックアップの例が通り、/etc/hosts は変わらない
