# dashboard-screens Specification

## Purpose
dashboard の画面を 1 ページのタブにまとめ、各タブが API の結果と失敗を、何を直せばよいかわかる形で見せるようにする。

## Requirements

### Requirement: 画面は 1 ページの 6 つの画面
画面は 1 ページで、ヘッダーにスロット・DB・CLI・メール・アカウント・デモの手順の 6 つの切り替えを持たなければならない（MUST）。選んだ画面は URL のハッシュ（#slots・#db・#cli・#mail・#accounts・#demo）に残し、再読み込みしても同じ画面を開かなければならない（MUST）。ハッシュが無いか知らないときはスロットを開く。前の版の #demo・#cli・#db・#accounts は、そのまま同じ画面を開く。メールの切り替えには、読んだメールの総数を出す。

#### Scenario: CLI のタブで再読み込みする
- **WHEN** CLI の画面を選び、ページを再読み込みする
- **THEN** URL は #cli のままで、CLI の画面が開く

#### Scenario: ハッシュ無しで開く
- **WHEN** ハッシュの無い URL で画面を開く
- **THEN** スロットの画面が開き、ヘッダーのスロットが選ばれている

#### Scenario: 前の版のハッシュ
- **WHEN** #accounts で画面を開く
- **THEN** アカウントの画面が開く

#### Scenario: メールの画面を開く
- **WHEN** ヘッダーのメールを押す
- **THEN** URL が #mail になり、メールの画面が開き、メールの切り替えに件数が出る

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
画面の色・文字・間隔・部品の形は、画面案（スロット・DB・CLI・メール・アカウントと、共有の core.db の見せ方）に合わせなければならない（MUST）。文字は IBM Plex Sans JP と JetBrains Mono とし、リポジトリの依存として持って配信しなければならない（MUST）。画面を開いたときに、Google Fonts など外のサーバーに通信してはならない（MUST NOT）。

#### Scenario: 画面を開いたときの通信
- **WHEN** 画面を開き、DB・CLI・メール・アカウント・デモの手順の画面に切り替える
- **THEN** 要求は全て開いた画面と同じホストに向かい、文字は IBM Plex Sans JP と JetBrains Mono で出る

### Requirement: ヘッダーに自分の slot と Caddy と Mailpit を出す
ヘッダーは、この dashboard の slot と、Caddy（127.0.0.1:443）が待ち受けているかと、Mailpit（127.0.0.1:1025・8025）が待ち受けているかと、最後に確かめてからの時間を出さなければならない（MUST）。

#### Scenario: Caddy を止めている
- **WHEN** Caddy を起動していない状態で画面を開く
- **THEN** ヘッダーに Caddy が待ち受けていないことが出る

#### Scenario: Mailpit を止めている
- **WHEN** Mailpit を起動していない状態で画面を開く
- **THEN** ヘッダーに Mailpit が停止していることが出る

### Requirement: スロットの画面は slot ごとにアプリの行を出す
スロットの画面は、worktree のある slot ごとに 1 つの枠を出し、その中に mypage・admin・dashboard の行を並べなければならない（MUST）。行には worktree のブランチ・パス、API と Web のポートと状態（停止中・起動処理中・稼働中・起動失敗・停止処理中）、アプリ全体の状態（両方の状態から求め、片方だけ稼働していれば一部稼働）を出す。状態の名前は、ヘルプ（/slots/help）のその状態の説明を別タブで開くリンクにする。どのリポジトリにも worktree が無い slot は、1 行にまとめて出す。この dashboard の slot の枠に印を付ける。

#### Scenario: slot 3〜5 に worktree が無い
- **WHEN** slot 1 と 2 にだけ worktree がある
- **THEN** slot 1 と 2 の枠が出て、その下に「slot 3・4・5」の 1 行が出る

#### Scenario: api だけが起動している
- **WHEN** slot 2 の admin の api だけが待ち受けている
- **THEN** その行は「一部稼働」で、API は稼働中、Web は停止中と出る

### Requirement: スロットの画面で mypage と admin を起動・停止する
スロットの画面は、その slot にちょうど 1 つある mypage・admin の worktree について、サービスごと（起動・停止・再起動）、アプリごと（まとめて起動・残りを起動・まとめて停止・再起動）、slot ごと（一括起動・一括停止）の操作を出し、押したら POST /api/slots/{N}/operations に、対象のサービスの ID と、画面が見ている worktree のパスを送らなければならない（MUST）。dashboard の行は表示だけにし、操作を出してはならない（MUST NOT）。一括操作はその slot の mypage と admin の 4 つだけを対象とし、ほかの slot と dashboard を送ってはならない（MUST NOT）。起動は稼働していないものだけ、停止は稼働中のものだけを送る。起動失敗のサービスの起動のボタンは「再試行」とする。処理中のサービスを含む操作は押せなくする。dashboard の外で起動したサービス（external）は、停止・再起動を押せなくし、その旨を出す。同じ slot に同じアプリの worktree が 2 つある、ディレクトリが無いときは、そのアプリを操作させない。

#### Scenario: 残りを起動する
- **WHEN** slot 2 の admin の API だけが稼働している状態で、admin の「残りを起動」を押す
- **THEN** admin.web だけと、その worktree のパスが送られ、Web は起動処理中になる

#### Scenario: 一括停止
- **WHEN** slot 1 の「一括停止」を押す
- **THEN** slot 1 の mypage と admin の API・Web だけが送られ、dashboard は稼働を続ける

### Requirement: 操作の結果を一覧と突き合わせる
スロットの画面は、操作を受け付けたら GET /api/operations/{ID} を読み直してサービスごとの状態を反映し、終わったら一覧を読み直さなければならない（MUST）。5 秒ごとの一覧の応答が、操作中のサービスや、操作の結果より古い version を返したときは、その状態で巻き戻してはならない（MUST NOT）。サービスごとの失敗・断られた理由は slot の枠に出し、成功したサービスはそのまま反映する。操作を送れなかったときは状態を元に戻して通信の失敗として出し、受け付けたあとに結果を読めなくなったときは一覧を読み直す。画面を離れたら結果を読むのをやめる。

#### Scenario: 古い一覧の応答
- **WHEN** mypage の API の起動を押し、起動処理中の間に、押す前に読んだ一覧の応答が届く
- **THEN** mypage の API は起動処理中のままになる

#### Scenario: 一部だけ失敗する
- **WHEN** 一括停止で、admin の API だけが停止に失敗する
- **THEN** ほかのサービスは停止中になり、admin の API の失敗の理由が slot の枠に出る

### Requirement: ログを見る
dashboard が起動したサービスには「ログを見る」を出し、押したら GET /api/slots/{N}/services/{ID}/log を読んで、コマンドと伏せた行をダイアログに出さなければならない（MUST）。読み込み中・読めなかった理由と、読み直すボタンを出す。起動失敗のサービスでは、失敗の理由も行に出す。

#### Scenario: 起動失敗のログ
- **WHEN** slot 1 の admin の API が起動失敗で、「ログを見る」を押す
- **THEN** そのサービスのコマンドと出力が、パスワードやメールアドレスを伏せて出る

### Requirement: スロットの画面の警告
スロットの画面は、GET /api/slots の警告（同じ slot の重なり・リポジトリが無い）と、LOCAL_SLOT が不正な worktree（元の値とパス）を出さなければならない（MUST）。同じ slot の重なりは、その行に出す。

#### Scenario: 同じ slot の 2 つの worktree
- **WHEN** mypage の 2 つの worktree がどちらも slot 1
- **THEN** slot 1 の mypage の行に、重なっていることと 2 つのパスが出て、操作のボタンは出ない

#### Scenario: 不正な LOCAL_SLOT
- **WHEN** admin の worktree の LOCAL_SLOT が 6
- **THEN** 枠の下に、その worktree のパスと「6」が不正として出る

### Requirement: スロットの画面のリンクとコピー
worktree のある行は、DB を見る（その worktree の最初の DB を選んだ DB の画面に移る）と URL のコピーを出さなければならない（MUST）。Web が稼働していれば開くを出す。止まっているものがあれば、その起動コマンドのコピーを出す。worktree の無い行と、まとめた行は、worktree を作るコマンドのコピーを出す。コピーするコマンドは、ほかで実行されず、クリップボードに入るだけとする。右下に、ヘルプを別タブで開くボタンを出す。

#### Scenario: 起動している Web を開く
- **WHEN** slot 1 の dashboard の行の開くを押す
- **THEN** https://local1.kotlin-dashboard.yamashita109.com/ が開く

#### Scenario: DB を見る
- **WHEN** slot 2 の mypage の行の DB を見るを押す
- **THEN** DB の画面に移り、slot 2 の mypage の core.db が選ばれている

#### Scenario: worktree が無い行
- **WHEN** slot 2 の dashboard の行の作るコマンドのコピーを押す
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
CLI の画面は、対象の core.db を、GET /api/slots の core の DB から選ばせ、選んだもののパスを出さなければならない（MUST）。実体のパスが同じ core の DB は 1 つの選択肢にまとめ、「slot N の共有の core.db」と、指しているアプリの名前を出さなければならない（MUST）。1 つのアプリだけが指す core.db は「slot・アプリ・ブランチ」で出す。既定は dashboard 自身の core.db（を含む選択肢）とする。実行の要求には、選んだものの DB の ID（dashboard 自身を含むときは target を省く）を入れる。

#### Scenario: mypage の core.db を選ぶ
- **WHEN** slot 1 の mypage だけが自分の worktree の var/core.db を指していて、対象にそれを選んで db-status を押す
- **THEN** 要求の target に slot 1 の mypage の core の DB の ID が入り、その worktree の var/core.db のパスが出る

#### Scenario: 共有の core.db
- **WHEN** slot 1 の mypage・admin・dashboard が同じ core.db を指している
- **THEN** 対象の選択肢は「slot 1 の共有の core.db」の 1 つで、mypage・admin・dashboard の名前が出て、既定で選ばれる

### Requirement: CLI の画面で起動中の api を警告する
対象の core.db を指している mypage と admin の worktree のうち、api が待ち受けているものがあれば、その全てのアプリとポートを出し、書き込むコマンドで開いている画面のデータが変わることを警告に出さなければならない（MUST）。どのアプリの行から選んだかで、警告が変わってはならない（MUST NOT）。書き込むコマンドのボタンは押せるままにする。

#### Scenario: mypage の api が起動中
- **WHEN** slot 1 の mypage の api が待ち受けている状態で、対象に slot 1 の mypage の core.db を選ぶ
- **THEN** mypage の api が 8101 で起動中であることの警告が出て、seed all のボタンは押せる

#### Scenario: 共有の core.db を 2 つの api が開いている
- **WHEN** slot 1 の mypage と admin の api が待ち受けていて、3 つのアプリが同じ core.db を指す状態で、既定の対象のまま開く
- **THEN** この core.db を 2 つの api が開いていることと、mypage の 8101・admin の 8201 が警告に出る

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

### Requirement: メールの画面は届いたメールを新しい順に出す
メールの画面は、GET /api/mail/messages のメールを新しい順に、受けた時刻（日本時間。今日なら時刻だけ、昨日なら「昨日」を付ける）と経った時間・件名・宛先・slot とアプリと種類の札で出さなければならない（MUST）。「Mailpit を開く」と、選んだメールの「Mailpit で見る」は、https://mail.kotlin-dashboard.yamashita109.com/ を開く。画面を開いている間は、ブラウザのタブが見えていれば 5 秒ごとに読み直す。

#### Scenario: 2 通が届いている
- **WHEN** 05:12 の会員登録完了メールと 05:13 の注文確認メールがある状態でメールの画面を開く
- **THEN** 注文確認メールが上、会員登録完了メールが下に出て、それぞれに slot 1・mypage と種類の札が出る

### Requirement: メールの画面の絞り込み
メールの画面は、slot（すべて・1〜5）とアプリ（すべて・mypage・admin）のボタンで絞り、各ボタンに、もう一方の絞り込みと文字の絞り込みを当てたときの件数を出さなければならない（MUST）。件数が 0 の slot のボタンは押せなくする。件名・宛先・注文番号を含む文字で絞る欄を出し、/ でその欄に移る。絞った件数と全体の件数を出す。

#### Scenario: slot 2 で絞る
- **WHEN** slot 1 のメールが 5 通、slot 2 のメールが 2 通ある状態で、slot の 2 を押す
- **THEN** slot 2 の 2 通だけが一覧に残り、「2 / 7 通」と出る

#### Scenario: 注文番号で絞る
- **WHEN** 絞り込みの欄に O-000016 と入れる
- **THEN** 件名に O-000016 を含むメールだけが残る

### Requirement: 同じ Message-ID のメールに印を付ける
メールの画面は、Message-ID が同じメールが 2 通以上あれば、その全てに「同じ送信 ×N」の印を付け、詳しい表示に、同じ送信が N 通あることと、送った後に記録が残らずジョブがもう一度動いたときに起きることを出さなければならない（MUST）。

#### Scenario: 同じ会員登録完了メールが 2 通
- **WHEN** 同じ Message-ID の会員登録完了メールが 2 通ある
- **THEN** 2 通とも「同じ送信 ×2」の印が付く

### Requirement: 選んだメールの詳しい表示
メールを選ぶと、件名・受けた時刻・差出人・宛先・Message-ID（コピーのボタン）・X-Tags・ジョブ（種類と対象の公開 ID、コピーのボタン）・本文の text を出さなければならない（MUST）。ジョブが分からないメールは、ジョブの行を出さない。宛先をコピーするボタンと、その slot の core.db を DB の画面で開くボタンを出す。↑ と ↓ で選んだメールを移る（入力欄にいるときは除く）。

#### Scenario: 会員登録完了メールを選ぶ
- **WHEN** 会員登録完了メールを選ぶ
- **THEN** 詳しい表示に差出人・宛先・Message-ID・X-Tags・ジョブ member-registered-mail と対象の公開 ID・本文が出る

#### Scenario: キーで移る
- **WHEN** 一覧の 1 通目を選んで ↓ を押す
- **THEN** 2 通目が選ばれ、詳しい表示が 2 通目になる

### Requirement: Mailpit が止まっているときの表示
GET /api/mail/messages が MAILPIT_UNREACHABLE か MAILPIT_TIMEOUT か MAILPIT_BAD_RESPONSE を返したら、メールの画面は、一覧の代わりに、Mailpit に繋がらないことと API の message と、メールのジョブは送れない間は再試行を続けることを出し、起動のコマンド（docker compose -f ops/compose.yaml up -d mailpit）をコピーするボタンを出さなければならない（MUST）。ヘッダーのメールの件数は「—」にする。

#### Scenario: Mailpit を止めている
- **WHEN** Mailpit を止めた状態でメールの画面を開く
- **THEN** Mailpit に繋がらないことが出て、起動のコマンドをコピーするボタンが出る

### Requirement: メールの画面の選択を URL に残す
メールの画面は、選んでいる slot・アプリ・メールの ID を URL のハッシュ（#mail/{slot か all}/{アプリか all}/{メールの ID}）に残し、再読み込みしても同じ絞り込みとメールを開かなければならない（MUST）。ハッシュのメールが一覧に無ければ、一覧の先頭を選ぶ。

#### Scenario: 再読み込みする
- **WHEN** slot 1・mypage で絞って 2 通目を選び、再読み込みする
- **THEN** slot 1・mypage で絞ったまま、同じメールが選ばれている

### Requirement: DB の画面は共有の core.db を 1 行にまとめる
DB の画面の DB の一覧は、選んだ slot の core の DB のうち、実体のパスが同じものを 1 行にまとめ、「slot N で共有」の見出しの下に出さなければならない（MUST）。その行には、指しているアプリの札を出し、api が待ち受けているアプリの札は起動中とわかる色にする。mypage.db と admin.db は、今までどおりアプリごとに出す。

#### Scenario: 3 つのアプリが同じ core.db を指す
- **WHEN** slot 1 の mypage・admin・dashboard の .env が同じ core.db を指す状態で、DB の画面で slot 1 を開く
- **THEN** core.db の行は 1 つで、mypage・admin・dashboard の札が付き、その下に mypage.db と admin.db が出る

### Requirement: 同じ slot で違う core.db を指すアプリを警告する
同じ slot の core の DB の実体のパスが 2 つ以上に分かれていたら、DB の画面は、多いほう（同じ数なら dashboard を含むほう）を共有の core.db とし、ほかを「slot N · {アプリ} だけ別」として出し、そのアプリと 2 つのパスと、.env の CORE_DB_PATH を直すことを警告に出さなければならない（MUST）。共有の core.db のパスの `CORE_DB_PATH=…` の行をコピーするボタンを出す。スロットの画面の、その slot の見出しにも、core.db が分かれていることを出す。

#### Scenario: slot 2 の admin だけが別
- **WHEN** slot 2 の mypage と dashboard は共有の core.db を指し、admin は自分の worktree の var/core.db を指す
- **THEN** DB の画面の slot 2 に、admin だけ別の core.db を見ていることの警告と、共有の core.db のパスの CORE_DB_PATH= の行をコピーするボタンが出る

### Requirement: スロットの画面の slot の見出しに core.db とメールを出す
スロットの画面の slot の見出しは、2 つ以上のアプリが同じ core.db を指していれば「core.db 共有 · N アプリ」を、分かれていればその警告を出し、その slot のメールの数（Mailpit の tag:slot-N の件数）を出さなければならない（MUST）。メールの数を押すと、メールの画面をその slot で絞って開く。Mailpit を読めないときは、メールの数を出さない。

#### Scenario: メールの数を押す
- **WHEN** slot 1 の見出しの「メール 5」を押す
- **THEN** URL が #mail/1 になり、メールの画面が slot 1 で絞って開く
