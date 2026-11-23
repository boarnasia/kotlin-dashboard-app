# dashboard-mail-viewer Specification

## Purpose
手元の Mailpit に届いたメールを、dashboard-api が読むだけで中継し、どの slot のどのアプリから、どのジョブのメールが届いたかを dashboard の画面で見られるようにする。

## Requirements

### Requirement: Mailpit は dashboard-api が 127.0.0.1 だけに読みに行く
dashboard-api は、Mailpit の API を http://127.0.0.1:8025 だけに読みに行かなければならない（MUST）。宛先のホストを .env や要求から変えられてはならない（MUST NOT）。接続と応答は、それぞれ 1 秒で打ち切らなければならない（MUST）。画面（ブラウザ）は Mailpit に直接繋いではならず（MUST NOT）、dashboard-api の GET /api/mail/… だけを使う。

#### Scenario: Mailpit が応答しない
- **WHEN** 接続は受けるが応答を返さない Mailpit に対して GET /api/mail/messages を呼ぶ
- **THEN** 2 秒以内に 503 と MAILPIT_TIMEOUT が返る

#### Scenario: Mailpit が起動していない
- **WHEN** 127.0.0.1:8025 で何も待ち受けていない状態で GET /api/mail/messages を呼ぶ
- **THEN** 503 と MAILPIT_UNREACHABLE と、127.0.0.1:8025 に繋がらないことの message が返る

#### Scenario: Mailpit がエラーを返す
- **WHEN** Mailpit の API が 500 を返す
- **THEN** 502 と MAILPIT_BAD_RESPONSE が返る

### Requirement: Mailpit は読むだけにする
dashboard-api は、Mailpit に GET だけを送らなければならない（MUST）。メールを消す・送る・既読や未読にする・タグを変える API を呼んではならない（MUST NOT）。メールを既読にする API（GET /api/v1/message/{ID} と /view/{ID}.txt など）も呼んではならない（MUST NOT）。

#### Scenario: 一覧と詳しい内容を読む
- **WHEN** GET /api/mail/messages と GET /api/mail/messages/{id} を呼ぶ
- **THEN** Mailpit に届く要求は GET /api/v1/messages と GET /api/v1/message/{ID}/raw だけで、メールの既読の状態は変わらない

### Requirement: メールの一覧を新しい順に返す
GET /api/mail/messages は、Mailpit が持つメール（上限の 500 通まで）を新しい順に、ID・受けた時刻・件名・差出人・宛先・Message-ID・タグと、タグから求めた slot・アプリ・種類と、ジョブ（種類と対象の公開 ID）を返さなければならない（MUST）。Mailpit が持つメールの総数も返す。

#### Scenario: 2 つの slot のメール
- **WHEN** Mailpit に X-Tags: mypage, slot-1, member-registered と X-Tags: mypage, slot-2, order-placed のメールがある
- **THEN** 新しい順に 2 通が返り、slot は 1 と 2、アプリは mypage、種類は member-registered と order-placed になる

### Requirement: slot・アプリ・ジョブはタグと Message-ID から求める
slot は slot-1〜slot-5 のタグ、アプリは mypage・admin・dashboard のタグから求めなければならない（MUST）。種類は member-registered・order-placed のタグから求め、ジョブの種類はそれぞれ member-registered-mail・order-placed-mail とする。対象の公開 ID は、Message-ID が `<{種類}.{公開 ID}@kotlin-sample.invalid>` の形のときだけ、その公開 ID とする。分からないものは null とし、推し量って埋めてはならない（MUST NOT）。ジョブのキー（内部 ID）はメールから分からないので返さない。

#### Scenario: 知らないタグ
- **WHEN** X-Tags: test だけのメールがある
- **THEN** そのメールの slot・アプリ・種類・ジョブは null で返る

#### Scenario: 会員登録完了メール
- **WHEN** Message-ID が <member-registered.951f3537-aae7-47e5-b838-c892ddd4e2c4@kotlin-sample.invalid> で X-Tags に member-registered があるメール
- **THEN** ジョブの種類は member-registered-mail、対象の公開 ID は 951f3537-aae7-47e5-b838-c892ddd4e2c4 で返る

### Requirement: 1 通の詳しい内容を返す
GET /api/mail/messages/{id} は、そのメールの X-Tags の値・Message-ID・本文の text（Content-Transfer-Encoding と charset を解いたもの）を返さなければならない（MUST）。multipart のメールは text/plain の部分を返す。text の部分が無ければ本文は null とする。ID は英数字の 64 文字までだけを受け付け、ほかは 400 で断らなければならない（MUST）。Mailpit に無い ID は 404 とする。

#### Scenario: base64 の本文
- **WHEN** Content-Transfer-Encoding: base64・charset=UTF-8 の本文のメールの詳しい内容を求める
- **THEN** 解いた日本語の本文が返る

#### Scenario: 形の違う ID
- **WHEN** GET /api/mail/messages/abc-1 を呼ぶ
- **THEN** 400 が返り、Mailpit に要求は届かない

### Requirement: ログに宛先と本文を出さない
dashboard-api は、Mailpit から読んだメールアドレス・名前・件名・本文を、ログに出してはならない（MUST NOT）。失敗のログは、エラーの code と Mailpit の HTTP の状態コードだけにする。

#### Scenario: Mailpit がエラーを返す
- **WHEN** Mailpit がメールアドレスを含む本文で 500 を返す
- **THEN** ログにそのメールアドレスは出ない
