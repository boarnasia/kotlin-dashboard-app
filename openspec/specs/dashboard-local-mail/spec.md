# dashboard-local-mail Specification

## Purpose
Kotlin 試作のアプリが送るメールを、実際には送らずに、手元の Mailpit（ops/compose.yaml の 1 つを共有）で受けて、どのアプリのどの slot から来たかを見分けて見られるようにする。

## Requirements

### Requirement: Mailpit は 1 つを共有し、Mac の 127.0.0.1 だけに公開する
手元の Mailpit は、ops/compose.yaml の 1 つのサービスとして、3 つのアプリ × 5 つの slot で 1 つだけ動かさなければならない（MUST）。SMTP は 127.0.0.1:1025、Web の画面と API は 127.0.0.1:8025 で、Mac の側に公開しなければならない（MUST）。Mac のほかのアドレス（0.0.0.0 や LAN のアドレス）に公開してはならない（MUST NOT）。POP3 は動かしてはならない（MUST NOT）。イメージの版は固定しなければならない（MUST）。

#### Scenario: 待ち受けるアドレス
- **WHEN** docker compose -f ops/compose.yaml up -d で起動して、Mac で待ち受けているソケットを見る
- **THEN** 127.0.0.1:1025 と 127.0.0.1:8025 だけで、*:1025・*:8025・POP3 のポートは無い

#### Scenario: ADR 0007 のポートと重ならない
- **WHEN** Mailpit のポートを ADR 0007 の api 8{アプリ}0N・web 5{アプリ}0N と比べる
- **THEN** 1025 と 8025 はどれとも重ならない

#### Scenario: Mac の上のアプリから送る
- **WHEN** Mac の上で動くアプリが 127.0.0.1:1025 にメールを送る
- **THEN** コンテナの Mailpit が受ける

### Requirement: SMTP は認証と TLS なしで受ける
SMTP は、認証も TLS も無しで、メールを受けなければならない（MUST）。アプリの側が、宛先のホストとポートだけで送れるようにするため。

#### Scenario: 認証なしで送る
- **WHEN** 認証も STARTTLS も使わずに 127.0.0.1:1025 へ試しのメールを送る
- **THEN** 受け付けられ、Web の画面と API に出る

### Requirement: 外へ通信しない
Mailpit は、受けたメールを外へ中継してはならない（MUST NOT）。relay・forward・webhook・SpamAssassin・Rspamd を設定してはならない（MUST NOT）。ops/compose.yaml の Mailpit の設定は、新しい版の確かめ、SMTP の接続元の逆引き、メールの中の外の CSS とフォントの読み込みを止めなければならない（MUST）。

#### Scenario: compose の設定
- **WHEN** docker compose -f ops/compose.yaml config で Mailpit の環境変数を見る
- **THEN** MP_DISABLE_VERSION_CHECK・MP_SMTP_DISABLE_RDNS・MP_BLOCK_REMOTE_CSS_AND_FONTS が有効で、MP_SMTP_RELAY_*・MP_SMTP_FORWARD_CONFIG・MP_WEBHOOK_URL・MP_ENABLE_SPAMASSASSIN・MP_ENABLE_RSPAMD は無い

### Requirement: 決めたホスト名でない Host を断る
Mailpit の Web の画面と API は、Host が mail.kotlin-dashboard.yamashita109.com か、loopback のアドレス（127.0.0.1・localhost）でない要求を断らなければならない（MUST）。別のサイトから DNS rebinding で読まれないようにするため。

#### Scenario: ほかの Host
- **WHEN** Host を evil.example.com にして 127.0.0.1:8025 の API を呼ぶ
- **THEN** 403 が返る

#### Scenario: 直接の接続
- **WHEN** http://127.0.0.1:8025/api/v1/messages を呼ぶ
- **THEN** メールの一覧が返る

### Requirement: 送り元のアプリと slot をタグで見分ける
Mailpit に送るメールは、X-Tags ヘッダーで、送り元のアプリ（mypage・admin・dashboard）と slot（slot-1〜slot-5）の 2 つのタグを持たなければならない（MUST）。Mailpit は、plus addressing からタグを付けてはならない（MUST NOT）。タグの出どころを X-Tags だけにし、試しの会員のアドレスの + で意図しないタグが付かないようにするため。

#### Scenario: slot で絞る
- **WHEN** X-Tags: mypage, slot-1 のメールと X-Tags: admin, slot-2 のメールを送り、API で tag:slot-1 を検索する
- **THEN** mypage の slot 1 のメールだけが返る

#### Scenario: plus addressing の宛先
- **WHEN** 宛先が taro+test@example.com で X-Tags: mypage, slot-1 のメールを送る
- **THEN** そのメールのタグは mypage と slot-1 だけで、test は付かない

### Requirement: メールは主の worktree の var に保存し、件数に上限を置く
Mailpit は、メールを dashboard の主の worktree の var/mailpit/mailpit.db に保存し、コンテナを作り直しても残さなければならない（MUST）。保存する件数は 500 までとし、超えたら古いものから消さなければならない（MUST）。保存のファイルは git に入れてはならない（MUST NOT）。

#### Scenario: 作り直す
- **WHEN** 試しのメールを送った後に docker compose -f ops/compose.yaml down をして、up -d で起動し直す
- **THEN** そのメールが Web の画面と API に残っている

#### Scenario: git に入らない
- **WHEN** Mailpit がメールを受けた後に git status を見る
- **THEN** var/mailpit/ の下のファイルは出ない

### Requirement: README に起動・停止・確かめ方を書く
README は、Mailpit を compose で起動・停止・ログを見る手順（主の worktree の根で実行すること）、brew の Mailpit から移るときに古いものを止める手順、試しのメールを SMTP と HTTP の API で送って Web の画面と API で見る手順を書かなければならない（MUST）。試しのメールの宛先と送り元は example.com のアドレスにしなければならない（MUST）。

#### Scenario: 手順のとおりに確かめる
- **WHEN** README の手順で compose を起動し、試しのメールを SMTP と POST /api/v1/send で送る
- **THEN** 2 通が GET /api/v1/messages と Web の画面に出て、タグで絞れる
