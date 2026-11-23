# Tasks

## 1. Mailpit を読む API（dashboard-mail-viewer）

- [x] 1.1 試験の中で立てる偽の Mailpit（JDK の HttpServer）で、一覧・raw・500・応答しない・待ち受けていないを返せるようにする
- [x] 1.2 タグと Message-ID から slot・アプリ・種類・ジョブを求めるテストと実装（知らないタグは null）
- [x] 1.3 MIME の読み取り（base64・quoted-printable・8bit・multipart・text が無い）のテストと実装
- [x] 1.4 GET /api/mail/messages・GET /api/mail/messages/{id} のテスト（新しい順・GET だけ・既読の API を呼ばない・ID の形・404・503 MAILPIT_UNREACHABLE・2 秒以内の MAILPIT_TIMEOUT・502・ログに宛先が出ない）と実装

## 2. スロットの API（dashboard-slots）

- [x] 2.1 GET /api/slots に Mailpit の 1025・8025 の待ち受けを足すテストと実装
- [x] 2.2 DB の実体のパス（シンボリックリンク・ファイルが無い）を返すテストと実装

## 3. 画面（dashboard-screens）

- [x] 3.1 hash に #mail/{slot}/{app}/{id} を足すテストと実装
- [x] 3.2 core の DB を実体のパスでまとめ、食い違いを決める関数のテストと実装
- [x] 3.3 メールの画面のテスト（一覧・絞り込みと件数・/・同じ送信・詳しい表示・コピー・↑↓・hash・止まっているとき）と実装
- [x] 3.4 ヘッダーの Mailpit とメールの件数のテストと実装
- [x] 3.5 DB の画面の共有の core.db の 1 行と、食い違いの警告とコピーのテストと実装
- [x] 3.6 CLI の画面の対象のまとめと、全ての api の警告のテストと実装
- [x] 3.7 スロットの画面の見出しの core.db とメールの数のテストと実装

## 4. 文書

- [x] 4.1 README の画面と API の説明に、メールの画面・/api/mail・共有の core.db の見せ方を足す

## 5. 確かめる

- [x] 5.1 `./gradlew test`・web のテストと build・`openspec validate --all --strict` が通る
- [x] 5.2 api を起動し直してもらってから、slot 1 の dashboard を Playwright で開き、メール・スロット・DB・CLI の画面を画面案と見比べる（幅 1440px と 400px）

2026-11-24 の確かめ（5.1）: `./gradlew test` で dashboard-api の 92 件、web の vitest で 84 件が通り（失敗 0）、`npm run build` と `openspec validate --all --strict`（11 件）が通った。手元の slot 1 の dashboard を Playwright で開き、api を起動し直す前の応答でもスロットの画面が壊れず、外への要求が 0 件であることを確かめた。5.2 は api を起動し直してもらってから行う。

2026-11-24 の確かめ（5.2）: api を新しいビルドで起動し直してもらい、slot 1 の dashboard を Playwright で幅 1440px と 400px で開いた。メール・スロット・DB・CLI の画面は画面案（Mail・Main・Shared）のとおりで、400px でもページの横のスクロールは出ず、外への要求は 0 件、ページのエラーも無かった。スロットの見出しの core.db の札（アイコンが縮み、地の色が背景と同じ）を直した。メールの画面で未読のメールを選んで詳しい表示を読んでも、Mailpit の既読の状態は変わらなかった。
