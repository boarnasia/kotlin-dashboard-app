## ADDED Requirements

### Requirement: Mailpit は 1 つを共有し、127.0.0.1 だけで待ち受ける
手元の Mailpit は、3 つのアプリ × 5 つの slot で 1 つだけ動かし、SMTP を 127.0.0.1:1025、Web の画面と API を 127.0.0.1:8025 で待ち受けなければならない（MUST）。ほかのアドレス（0.0.0.0 や LAN のアドレス）で待ち受けてはならない（MUST NOT）。POP3 は動かしてはならない（MUST NOT）。README の起動のコマンドは、待ち受けるアドレスを引数で明示しなければならない（MUST）。Mailpit の既定は全てのアドレスで待ち受けるため。

#### Scenario: 待ち受けるアドレス
- **WHEN** README のコマンドで Mailpit を起動して、待ち受けているソケットを見る
- **THEN** 127.0.0.1:1025 と 127.0.0.1:8025 だけで、*:1025・*:8025・POP3 のポートは無い

#### Scenario: ADR 0007 のポートと重ならない
- **WHEN** Mailpit のポートを ADR 0007 の api 8{アプリ}0N・web 5{アプリ}0N と比べる
- **THEN** 1025 と 8025 はどれとも重ならない

### Requirement: SMTP は認証と TLS なしで受ける
SMTP は、認証も TLS も無しで、127.0.0.1 からのメールを受けなければならない（MUST）。アプリの側が、宛先のホストとポートだけで送れるようにするため。

#### Scenario: 認証なしで送る
- **WHEN** 認証も STARTTLS も使わずに 127.0.0.1:1025 へ試しのメールを送る
- **THEN** 受け付けられ、Web の画面と API に出る

### Requirement: 外へ通信しない
Mailpit は、受けたメールを外へ中継してはならない（MUST NOT）。relay・forward・webhook・SpamAssassin・Rspamd を設定してはならない（MUST NOT）。README の起動のコマンドは、新しい版の確かめ、SMTP の接続元の逆引き、メールの中の外の CSS とフォントの読み込みを止めなければならない（MUST）。

#### Scenario: 起動のコマンド
- **WHEN** README の Mailpit の起動のコマンドを読む
- **THEN** --disable-version-check・--smtp-disable-rdns・--block-remote-css-and-fonts があり、--smtp-relay-*・--smtp-forward-config・--webhook-url・--enable-spamassassin・--enable-rspamd は無い

### Requirement: 送り元のアプリと slot をタグで見分ける
Mailpit に送るメールは、X-Tags ヘッダーで、送り元のアプリ（mypage・admin・dashboard）と slot（slot-1〜slot-5）の 2 つのタグを持たなければならない（MUST）。Mailpit は、plus addressing からタグを付けてはならない（MUST NOT）。タグの出どころを X-Tags だけにし、試しの会員のアドレスの + で意図しないタグが付かないようにするため。

#### Scenario: slot で絞る
- **WHEN** X-Tags: mypage, slot-1 のメールと X-Tags: admin, slot-2 のメールを送り、API で tag:slot-1 を検索する
- **THEN** mypage の slot 1 のメールだけが返る

#### Scenario: plus addressing の宛先
- **WHEN** 宛先が taro+test@example.com で X-Tags: mypage, slot-1 のメールを送る
- **THEN** そのメールのタグは mypage と slot-1 だけで、test は付かない

### Requirement: メールは主の worktree の var に保存し、件数に上限を置く
Mailpit は、メールを dashboard の主の worktree の var/mailpit/mailpit.db に保存し、起動し直しても残さなければならない（MUST）。保存する件数は 500 までとし、超えたら古いものから消さなければならない（MUST）。保存のファイルは git に入れてはならない（MUST NOT）。

#### Scenario: 起動し直す
- **WHEN** 試しのメールを送った後に Mailpit を止めて、同じコマンドで起動し直す
- **THEN** そのメールが Web の画面と API に残っている

#### Scenario: git に入らない
- **WHEN** Mailpit を起動してメールを受けた後に git status を見る
- **THEN** var/mailpit/ の下のファイルは出ない

### Requirement: README に導入・起動・停止・確かめ方を書く
README は、brew での導入、起動のコマンド（主の worktree の根で実行すること、Orca のターミナルでの例）、止め方、hosts に足す行、試しのメールを SMTP と HTTP の API で送って Web の画面と API で見る手順を書かなければならない（MUST）。試しのメールの宛先と送り元は example.com のアドレスにしなければならない（MUST）。

#### Scenario: 手順のとおりに確かめる
- **WHEN** README の手順で Mailpit を起動し、試しのメールを mailpit sendmail と POST /api/v1/send で送る
- **THEN** 2 通が GET /api/v1/messages と Web の画面に出て、タグで絞れる
