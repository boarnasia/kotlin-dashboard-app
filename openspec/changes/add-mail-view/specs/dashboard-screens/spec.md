# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: 画面は 1 ページの 5 つの画面`
- TO: `### Requirement: 画面は 1 ページの 6 つの画面`

- FROM: `### Requirement: ヘッダーに自分の slot と Caddy を出す`
- TO: `### Requirement: ヘッダーに自分の slot と Caddy と Mailpit を出す`

## MODIFIED Requirements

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

### Requirement: ヘッダーに自分の slot と Caddy と Mailpit を出す
ヘッダーは、この dashboard の slot と、Caddy（127.0.0.1:443）が待ち受けているかと、Mailpit（127.0.0.1:1025・8025）が待ち受けているかと、最後に確かめてからの時間を出さなければならない（MUST）。

#### Scenario: Caddy を止めている
- **WHEN** Caddy を起動していない状態で画面を開く
- **THEN** ヘッダーに Caddy が待ち受けていないことが出る

#### Scenario: Mailpit を止めている
- **WHEN** Mailpit を起動していない状態で画面を開く
- **THEN** ヘッダーに Mailpit が停止していることが出る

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

### Requirement: 見た目は画面案に合わせる
画面の色・文字・間隔・部品の形は、画面案（スロット・DB・CLI・メール・アカウントと、共有の core.db の見せ方）に合わせなければならない（MUST）。文字は IBM Plex Sans JP と JetBrains Mono とし、リポジトリの依存として持って配信しなければならない（MUST）。画面を開いたときに、Google Fonts など外のサーバーに通信してはならない（MUST NOT）。

#### Scenario: 画面を開いたときの通信
- **WHEN** 画面を開き、DB・CLI・メール・アカウント・デモの手順の画面に切り替える
- **THEN** 要求は全て開いた画面と同じホストに向かい、文字は IBM Plex Sans JP と JetBrains Mono で出る

## ADDED Requirements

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
