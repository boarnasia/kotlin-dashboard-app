# dashboard-screens Specification

## Purpose
dashboard の画面を 1 ページのタブにまとめ、各タブが API の結果と失敗を、何を直せばよいかわかる形で見せるようにする。

## Requirements

### Requirement: 画面は 1 ページの 5 つの画面
画面は 1 ページで、ヘッダーにスロット・DB・CLI・アカウント・デモの手順の 5 つの切り替えを持たなければならない（MUST）。選んだ画面は URL のハッシュ（#slots・#db・#cli・#accounts・#demo）に残し、再読み込みしても同じ画面を開かなければならない（MUST）。ハッシュが無いか知らないときはスロットを開く。前の版の #demo・#cli・#db・#accounts は、そのまま同じ画面を開く。

#### Scenario: CLI のタブで再読み込みする
- **WHEN** CLI の画面を選び、ページを再読み込みする
- **THEN** URL は #cli のままで、CLI の画面が開く

#### Scenario: ハッシュ無しで開く
- **WHEN** ハッシュの無い URL で画面を開く
- **THEN** スロットの画面が開き、ヘッダーのスロットが選ばれている

#### Scenario: 前の版のハッシュ
- **WHEN** #accounts で画面を開く
- **THEN** アカウントの画面が開く

### Requirement: 設定の問題を画面の上に出す
画面は開いたときに GET /api/settings を読み、ok でない設定があれば、その設定の名前・状態・パスを全てのタブの上に出さなければならない（MUST）。api に接続できないときは、api が起動していないことを出さなければならない（MUST）。

#### Scenario: CLI のパスが誤っている
- **WHEN** CORE_CLI_PATH が not_found の状態で画面を開く
- **THEN** 画面の上に CORE_CLI_PATH とそのパスが「見つからない」として出る

### Requirement: CLI の画面は一覧のコマンドをボタンで実行する
CLI の画面は、GET /api/cli/commands の一覧を、よく使う流れ（db-reset-seed）・DB・seed・一覧の組に分けてボタンで出し、各ボタンに読むか書き込むか、確認が要るかを出さなければならない（MUST）。引数のあるコマンドは入力欄を出す。実行中は全てのボタンを押せなくする。結果には、実行した引数・終了コード・実行時間・対象の slot とアプリを出し、成功なら data を、失敗なら error.code と message を出さなければならない（MUST）。data に items の並びがあれば表で、ほかは整形した JSON で出す。

#### Scenario: 会員の一覧を実行する
- **WHEN** user-list のボタンを押す
- **THEN** 会員が番号・メールアドレス・名前・状態などの列の表で出て、終了コード 0 と対象の slot とアプリが出る

#### Scenario: 権限で止まる
- **WHEN** S-000006 がいない core.db で user-list のボタンを押し、CLI が終了コード 7 で終わる
- **THEN** 終了コード 7 と FORBIDDEN とその message が出る

### Requirement: db reset は画面でも確認する
db-reset と db-reset-seed のボタンを押したら、core.db の全てのデータが消えることと対象の core.db のパス（と slot とアプリ）を示して確認を求め、承認したときだけ "confirm": true を付けて実行しなければならない（MUST）。db-reset-seed の確認は 1 回だけとする。取り消したら API を呼んではならない（MUST NOT）。

#### Scenario: 確認を取り消す
- **WHEN** db-reset のボタンを押し、確認で取り消す
- **THEN** API は呼ばれず、core.db は変わらない

#### Scenario: 作り直して seed を入れる
- **WHEN** 対象を slot 2 の mypage にして「作り直して seed を入れる」を押す
- **THEN** 確認に slot 2・mypage・その core.db のパスが出て、承認すると 1 回の要求で db-reset-seed が実行される

### Requirement: DB の画面は DB と表を選んで行を見る
DB の画面は、slot の切り替え・選んだ slot のアプリ別の DB の一覧・表の一覧（名前と行数、名前で絞れる）を出し、選んだ表の行を、列の名前と型を見出しにした表で出し、前後のページに移れなければならない（MUST）。worktree の無い slot は選べなくする。隠した列は値の代わりに伏せ字を出す。

#### Scenario: 管理者の表を開く
- **WHEN** DB の画面で slot 1 の dashboard の core.db の staff を選ぶ
- **THEN** 管理者の行が出て、password_hash の列は伏せ字になり、見出しに型と隠すことが出る

#### Scenario: admin.db を開く
- **WHEN** slot 1 の admin の admin.db を選ぶ
- **THEN** 表の一覧が audit_log・flyway_schema_history・session になる

#### Scenario: 表の名前で絞る
- **WHEN** 表の絞り込みに order と入れる
- **THEN** 名前に order を含む表だけが一覧に残る

### Requirement: アカウントの画面は管理者と会員の表を出す
アカウントの画面は、管理者と会員を別々の表で出し、番号の前提の注記と、定義はソースから読むので CLI を作り直していないと実際の seed とずれうることの注記を、表の上に出さなければならない（MUST）。停止中のアカウントは停止中とわかるように出す。

#### Scenario: タブを開く
- **WHEN** アカウントの画面を開く
- **THEN** 管理者 7 人と会員 10 人の表が出て、S-000007 と M-000010 は停止中と出る

### Requirement: API の失敗は error.code と message を出す
どのタブでも、dashboard の API が失敗を返したら、HTTP の状態コード・error.code・message を出さなければならない（MUST）。

#### Scenario: 実行中にもう 1 つ押す
- **WHEN** 別の画面で実行中のときに db-status を実行し、409 が返る
- **THEN** 409・CLI_BUSY・その message が出る

### Requirement: 見た目は画面案に合わせる
画面の色・文字・間隔・部品の形は、画面案（スロット・DB・CLI・アカウントの 4 つ）に合わせなければならない（MUST）。文字は IBM Plex Sans JP と JetBrains Mono とし、リポジトリの依存として持って配信しなければならない（MUST）。画面を開いたときに、Google Fonts など外のサーバーに通信してはならない（MUST NOT）。

#### Scenario: 画面を開いたときの通信
- **WHEN** 画面を開き、DB・CLI・アカウント・デモの手順の画面に切り替える
- **THEN** 要求は全て開いた画面と同じホストに向かい、文字は IBM Plex Sans JP と JetBrains Mono で出る

### Requirement: ヘッダーに自分の slot と Caddy を出す
ヘッダーは、この dashboard の slot と、Caddy（127.0.0.1:443）が待ち受けているかと、最後に確かめてからの時間を出さなければならない（MUST）。

#### Scenario: Caddy を止めている
- **WHEN** Caddy を起動していない状態で画面を開く
- **THEN** ヘッダーに Caddy が待ち受けていないことが出る

### Requirement: スロットの画面は slot とアプリの表を出す
スロットの画面は、行を slot、列を mypage・admin・dashboard にして、マスごとに worktree のブランチ・パス・api と web のポートと待ち受け・状態（起動中・一部だけ起動・停止）を出さなければならない（MUST）。どのリポジトリにも worktree が無い slot は、1 行にまとめて出す。この dashboard の slot の行に印を付ける。

#### Scenario: slot 3〜5 に worktree が無い
- **WHEN** slot 1 と 2 にだけ worktree がある
- **THEN** slot 1 と 2 の行が出て、その下に「slot 3・4・5」の 1 行が出る

#### Scenario: api だけが起動している
- **WHEN** slot 2 の admin の api だけが待ち受けている
- **THEN** そのマスは「一部だけ起動」で、api は起動中、web は停止と出る

### Requirement: スロットの画面の警告
スロットの画面は、GET /api/slots の警告（同じ slot の重なり・リポジトリが無い）と、LOCAL_SLOT が不正な worktree（元の値とパス）を出さなければならない（MUST）。同じ slot の重なりは、そのマスに出す。

#### Scenario: 同じ slot の 2 つの worktree
- **WHEN** mypage の 2 つの worktree がどちらも slot 1
- **THEN** slot 1 の mypage のマスに、重なっていることと 2 つのパスが出る

#### Scenario: 不正な LOCAL_SLOT
- **WHEN** admin の worktree の LOCAL_SLOT が 6
- **THEN** 表の下に、その worktree のパスと「6」が不正として出る

### Requirement: スロットの画面のボタン
worktree のあるマスは、DB を見る（その worktree の最初の DB を選んだ DB の画面に移る）と URL のコピーを出さなければならない（MUST）。api と web が両方とも起動していれば開くを、そうでなければ起動コマンドのコピーを出す。worktree の無いマスと、まとめた行は、worktree を作るコマンドのコピーを出す。コピーするコマンドは、ほかで実行されず、クリップボードに入るだけとする。

#### Scenario: 起動しているマスを開く
- **WHEN** slot 1 の dashboard のマスの開くを押す
- **THEN** https://local1.kotlin-dashboard.yamashita109.com/ が開く

#### Scenario: DB を見る
- **WHEN** slot 2 の mypage のマスの DB を見るを押す
- **THEN** DB の画面に移り、slot 2 の mypage の core.db が選ばれている

#### Scenario: worktree が無いマス
- **WHEN** slot 2 の dashboard のマスの作るコマンドのコピーを押す
- **THEN** kotlin-dashboard-app の worktree を作り、その .env に LOCAL_SLOT=2 を書くコマンドがクリップボードに入る

### Requirement: スロットの画面は 5 秒ごとに読み直す
スロットの画面を開いている間は、GET /api/slots を 5 秒ごとに読み直さなければならない（MUST）。ブラウザのタブが隠れている間は読み直さず、見えるようになったらすぐに読み直す。今すぐ確かめるのボタンでも読み直せる。

#### Scenario: タブを隠す
- **WHEN** スロットの画面を開いたまま、ブラウザの別のタブに移って 20 秒待つ
- **THEN** その間 GET /api/slots は呼ばれず、戻るとすぐに 1 回呼ばれる

### Requirement: ホームからすぐログインする
スロットの画面の下に、seed の代表のアカウント（mypage は M-000001、admin は S-000001）のメールアドレスとパスワードを出し、押すとコピーする欄を置かなければならない（MUST）。値は GET /api/seed-accounts から読む。

#### Scenario: admin の代表をコピーする
- **WHEN** admin の欄のコピーを押す
- **THEN** admin@example.com と demo-pass-001 がクリップボードに入る

### Requirement: DB の画面の選択を URL に残す
DB の画面は、選んでいる DB の ID と表を URL のハッシュ（#db/{dbId}/{表}）に残し、再読み込みしても同じ DB と表を開かなければならない（MUST）。ハッシュの DB が無くなっていたら、そのことを出して dashboard の core.db を開く。

#### Scenario: 再読み込みする
- **WHEN** slot 1 の admin の admin.db の session を開いて再読み込みする
- **THEN** 同じ DB の session が開く

### Requirement: DB の画面の並べ替えと絞り込み
DB の画面は、列の名前を押すと、その列で並べ替えて（もう 1 回で逆の向き）先頭のページから読み直さなければならない（MUST）。この頁の行を、どの列の値でも絞り込める欄を出す。/ を押すと絞り込みの欄に移り、↑ と ↓ で選んだ行を移る（入力欄にいるときは除く）。

#### Scenario: 名前で並べ替える
- **WHEN** member の name の見出しを 2 回押す
- **THEN** API に sort=name&order=desc で求め、名前の降順の行が出る

#### Scenario: キーで行を移る
- **WHEN** 行を 1 つ選んで ↓ を押す
- **THEN** 次の行が選ばれ、詳しい表示がその行になる

### Requirement: DB の画面の行の詳しい表示
行を選ぶと、列ごとに名前と値を縦に並べた詳しい表示を出し、値ごとのコピーと、行を JSON でコピーするボタンを出さなければならない（MUST）。隠した列は「（隠す）」と出し、JSON では null とする。

#### Scenario: JSON でコピーする
- **WHEN** staff の行を選び JSON でコピーを押す
- **THEN** 列の名前をキーにした JSON がクリップボードに入り、password_hash は null になる

### Requirement: DB の画面のパスと更新時刻
DB の画面は、選んだ DB の slot・アプリ・ファイルの名前・表の名前、読み取り専用であること、行と列の数、ファイルの更新時刻、パスとその出どころ（.env か既定か）とコピーのボタン、読み直すボタンを出さなければならない（MUST）。

#### Scenario: パスをコピーする
- **WHEN** slot 1 の mypage の mypage.db を選んでパスのコピーを押す
- **THEN** その worktree の var/mypage.db の絶対パスがクリップボードに入る

#### Scenario: .env に書いていない DB
- **WHEN** .env に ADMIN_DB_PATH の無い admin の worktree の admin.db を選ぶ
- **THEN** パスの横に既定であることが出る

### Requirement: CLI の画面で対象の core.db を選ぶ
CLI の画面は、対象の core.db を、GET /api/slots の core の DB から「slot・アプリ・ブランチ」で選ばせ、選んだもののパスを出さなければならない（MUST）。既定は dashboard 自身の core.db とする。実行の要求には、選んだ DB の ID を target に入れる。

#### Scenario: mypage の core.db を選ぶ
- **WHEN** 対象に slot 1 の mypage を選んで db-status を押す
- **THEN** 要求の target に slot 1 の mypage の core の DB の ID が入り、その worktree の var/core.db のパスが出る

### Requirement: CLI の画面で起動中の api を警告する
対象の core.db が mypage か admin の worktree のもので、そのアプリの api が待ち受けているときは、書き込むコマンドで開いている画面のデータが変わることを警告に出さなければならない（MUST）。書き込むコマンドのボタンは押せるままにする。

#### Scenario: mypage の api が起動中
- **WHEN** slot 1 の mypage の api が待ち受けている状態で、対象に slot 1 の mypage を選ぶ
- **THEN** mypage の api が 8101 で起動中であることの警告が出て、seed all のボタンは押せる

### Requirement: CLI の結果の履歴に対象を出す
CLI の画面は、この画面を開いている間の実行を新しい順の履歴に残し、それぞれに終了コード・コマンド・対象の slot とアプリ・実行時間・時刻を出さなければならない（MUST）。履歴を押すと、その結果を出す。

#### Scenario: 2 つの対象で実行する
- **WHEN** slot 1 の mypage で seed-all、slot 2 の admin で db-status を実行する
- **THEN** 履歴の上から db status（slot 2 · admin）、seed all（slot 1 · mypage）の順に出る

### Requirement: アカウントの画面の値のコピーとログインの URL
アカウントの画面は、メールアドレスとパスワードを押すとその値をコピーしなければならない（MUST）。ログインを開く slot を選べ、admin と mypage を開くリンクは、選んだ slot のホスト名のログインの URL（https://local{N}.kotlin-{アプリ}.yamashita109.com/login）にする。どちらのアプリにも worktree の無い slot は選べなくする。

#### Scenario: slot 2 を選ぶ
- **WHEN** ログインを開く slot に 2 を選ぶ
- **THEN** admin を開くリンクは https://local2.kotlin-admin.yamashita109.com/login になる

#### Scenario: パスワードをコピーする
- **WHEN** member01@example.com の行のパスワードを押す
- **THEN** demo-pass-101 がクリップボードに入る

### Requirement: 電話の幅でも崩れない
どの画面も、幅 375px で、ページの横のスクロールを出さずに全ての操作ができなければならない（MUST）。幅の足りない表は、表の枠の中だけで横にスクロールする。

#### Scenario: 電話の幅で DB の画面を開く
- **WHEN** 幅 375px で DB の画面の member を開く
- **THEN** ページは横にスクロールせず、DB と表の一覧は行の表の上に並び、行の表は枠の中で横にスクロールする
