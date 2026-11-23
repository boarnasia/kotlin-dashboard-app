# Design

## Context

- 依頼は `/tmp/kotlin-host/mail-003-03.md`（Asana 003.03）。画面案は `/tmp/kotlin-host/dash-design/` の `Mail.dc.html`・`Shared.dc.html`・`Main.dc.html`（上原の承認済み）
- Mailpit は ops/compose.yaml の `axllent/mailpit:v1.34.0`。127.0.0.1:1025（SMTP）と 127.0.0.1:8025（画面と API）。`MP_MAX_MESSAGES=500`
- メールの形（kotlin-core-app の `MemberMails`・kotlin-mypage-app の mypage-mail の spec）:
  - `Message-ID: <{tag}.{公開 ID}@kotlin-sample.invalid>`（tag は `member-registered`・`order-placed`、公開 ID は会員か注文の UUID）
  - `X-Tags: mypage, slot-N, {tag}`
  - ジョブの種類は `member-registered-mail`・`order-placed-mail`。ジョブのキーは会員・注文の**内部 ID** で、メールのどこにも無い
  - 本文は `text/plain; charset=UTF-8`、`Content-Transfer-Encoding: base64`。件名は MIME の encoded-word
- Mailpit の API は、動いている v1.34.0 が持つ swagger（`http://127.0.0.1:8025/api/v1/swagger.json`、公式の OpenAPI 2.0）で確かめた（2026-11-24）:
  - `GET /api/v1/messages?start=&limit=`: 新しい順。`messages[]`（`ID`・`MessageID`・`Created`・`From{Name,Address}`・`To[]`・`Subject`・`Tags[]`・`Read`・`Snippet` など）、`total`・`messages_count`・`tags`
  - `GET /api/v1/message/{ID}`: 「Returns the summary of a message, **marking the message as read**」。使わない
  - `GET /api/v1/message/{ID}/headers`・`GET /api/v1/message/{ID}/raw`・`GET /view/{ID}.txt`: 既読にするとは書かれていない
- 手元の Mailpit で試した結果（2026-11-24）: `/view/{ID}.txt` は**既読にする**（swagger に書かれていない）。`/headers` と `/raw` は既読にしない。確かめるために未読の 1 通（7mBh…）が既読になったので、`PUT /api/v1/messages` で未読に戻した（報告に書く）
- 一覧の `MessageID` は角括弧なし（`member-registered.…@kotlin-sample.invalid`）、raw のヘッダーは角括弧つき

## Goals / Non-Goals

Goals: 画面案の機能を、Mailpit を読むだけで実現する。共有の core.db の 2 つの残りの問題を直す。

Non-Goals: Mailpit への書き込み。HTML の本文と添付。ジョブのキーを core.db から引くこと。

## Decisions

1. **1 つの change にする**。このリポジトリは 1 つの依頼を 1 つの change にし、複数の capability の差分を持たせている（redesign-for-slots・add-mailpit）。共有の core.db の直しも同じ依頼と同じ画面案（スロットの見出しにメールの数と core.db の共有を並べる）なので分けない
2. **宛先は `http://127.0.0.1:8025` に固定し、.env では変えない**。compose がこのポートで公開すると決めており、変える理由が無い。ホストを変えられると dashboard-api が別のホストへの中継になる。試験のために、Spring の内部の設定 `dashboard.mailpit-port`（`dashboard.self-dir` と同じ扱い。README と .env.example には書かない）だけで、ポートを差し替えられるようにする
3. **JDK の `java.net.http.HttpClient` を使う**。依存を足さない。`connectTimeout` 1 秒と、要求ごとの `timeout` 1 秒。`HttpTimeoutException`（`HttpConnectTimeoutException` を含む）は MAILPIT_TIMEOUT、`ConnectException` などの I/O の失敗は MAILPIT_UNREACHABLE、2xx でない応答は MAILPIT_BAD_RESPONSE（404 だけは NOT_FOUND の 404）。ログには code と状態コードだけ（例外の message は宛先の URL だけなので出してよいが、本文は出さない）
4. **詳しい内容は `/raw` から自分で読む**。既読にしないのが `/headers` と `/raw` だけで、本文が取れるのは `/raw` だけのため。MIME の読み取りは小さく自前で書く: ヘッダーの折り返しを解き、`Content-Type` の boundary で multipart を（入れ子も）たどり、最初の `text/plain` の部分を `Content-Transfer-Encoding`（base64・quoted-printable・7bit・8bit）と charset（無ければ UTF-8、知らなければ UTF-8）で解く。件名・差出人・宛先は一覧の要約にあるので raw から読まない（encoded-word を解かずに済む）。raw から返すのは `X-Tags` の値・`Message-ID`・本文
5. **一覧は 1 回の `GET /api/v1/messages?limit=500`**。上限が 500 通なので全部が 1 回で取れる。slot とアプリの件数・同じ Message-ID・文字の絞り込みは画面で数える（どれも一覧の中の値だけで決まる）。スロットの画面の「tag:slot-N の件数」も、同じ一覧のタグで数える（`tag:slot-N` の検索と同じ結果になる）
6. **タグの解釈は API が持つ**。`slot`（`slot-[1-5]`）・`app`（mypage・admin・dashboard）・`kind`（member-registered・order-placed）・`job`（`{type: kind + "-mail", targetPublicId}`）。公開 ID は Message-ID が `{kind}.{UUID}@kotlin-sample.invalid` の形（角括弧はあってもなくてもよい）のときだけ。知らない種類はジョブを null にする（`-mail` を足して推し量らない）。画面ではジョブの行を「member-registered-mail · 対象 {公開 ID}」と出し、コピーは `member-registered-mail {公開 ID}`。画面案はキー（数字）を出していたが、キーは内部 ID でメールに無いので、対象の公開 ID に替える
7. **ID の形**: Mailpit の ID は英数字（例 `7mBhXFnXzKuypt2S4k5KHf`）。`[A-Za-z0-9]{1,64}` だけを受け、パスに入れる前に断る
8. **Mailpit の待ち受け**は `/api/slots` で Caddy と同じ `PortProbe` で 1025 と 8025 を確かめ、`mailpit: {smtp: PortView, web: PortView}` を足す。ヘッダーは今の Caddy と同じく、スロットの画面の読み直しで更新する
9. **画面の読み込み**: App が `GET /api/mail/messages` を、画面を切り替えたとき・スロットの一覧を読み直したとき・メールの画面で 5 秒ごと（タブが見えている間）に読む。ヘッダーの件数・スロットの見出しの数・メールの画面が同じ結果を使う。詳しい内容は選んだときに 1 回読み、ID ごとに覚えておく
10. **実体のパス**は API が `DbView.realPath` で返す。`toRealPath()`、無ければあるところまでの親を解いて残りを足す（共有のディレクトリはまだ無いこともある）。画面は core の DB を実体のパスでまとめる。まとめは `slots.ts` の 1 つの関数（`coreGroups`）にし、DB・CLI・スロットの 3 つの画面で使う
11. **食い違いの決め方**: 同じ slot の core の DB を実体のパスで組にし、多いほう、同じ数なら dashboard を含むほうを「共有」、ほかを「だけ別」とする。直す行は `CORE_DB_PATH={共有の組の解いたパス}`（`.env` は properties として読むので空白を含んでも引用符を付けない。share-core-db-per-slot の決め事）
12. **CLI の対象**: 選択肢は実体のパスの組（slot の中だけでなく、全体で同じファイルなら 1 つ）。送る ID は、dashboard 自身を含めば target を省き、そうでなければ組の先頭（アプリの順）の ID。警告は組の全ての mypage・admin の api を見る
13. **hash**: `#mail`・`#mail/{slot|all}/{app|all}/{id}`。途中を省いてよい（`#mail/1`）

## Risks / Trade-offs

- 自前の MIME の読み取りは、変わった形（入れ子の深い multipart、知らない charset）で本文を取れないことがある。取れなければ本文を null にし、「Mailpit で見る」で見てもらう。今送っているのは mypage の text/plain だけ
- 5 秒ごとに 500 通の要約を読む。手元の 127.0.0.1 だけで、メールの画面を開いている間だけなので許す
- ジョブのキーは出せない（上の 6）。報告に画面案から変えた点として書く
- 新しい API は api を起動し直すまで手元に出ない。web だけが HMR で先に変わり、その間はメールの画面が「Mailpit に繋がらない」ではなく 404 の NOT_FOUND を出す
