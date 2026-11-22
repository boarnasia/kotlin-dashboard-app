# Tasks

## 1. slot の一覧の API（dashboard-slots）

- [x] 1.1 `git worktree list --porcelain` の読み手（`worktree`・`HEAD`・`branch`・`detached`・`prunable`）を作り、porcelain の文字列を与えるテストで、ブランチ・detached・prunable を読めることを確かめる
- [x] 1.2 git をシェルを通さずに 5 秒で打ち切って実行し、リポジトリごとに 10 秒使い回す部品を作る。主の worktree を `rev-parse --git-common-dir` で求め、隣の 3 つのリポジトリを探す。テストで一時ディレクトリに主の repo と worktree を `git init`・`git worktree add` で作り、worktree の中から探しても主の隣を見ること・リポジトリが無いと `REPO_NOT_FOUND` になることを確かめる
- [x] 1.3 worktree の `.env` を properties の形で読み、`LOCAL_SLOT`（`LocalSlot.parse` の規則で、不正は元の値を残す）と DB のパス（`.env` か既定、出どころ付き）を求める。dashboard 自身は `DashboardSettings` と `LocalSlot` を使う。テストで、`.env` 無し・`LOCAL_SLOT=6`・`" 2 "`・`ADMIN_DB_PATH` 無し・`~/` のパス・環境変数で上書きした dashboard 自身を確かめる
- [x] 1.4 DB の ID（`{app}-{実パスの SHA-256 の先頭 10 桁}-{kind}`）と、ID から DB を引く表を作る。知らない ID では 1 回だけ走査し直す。テストで、同じパスなら同じ ID・パスを含まないこと・`../` を含む文字列が引けないことを確かめる
- [x] 1.5 127.0.0.1 への TCP の接続（200ms）で、各 worktree の api・web のポートと 443 を並べて確かめる部品を作る。テストで、テストの中で開いた `ServerSocket` のポートは待ち受け中、閉じたポートは待ち受けていないになり、30 個を確かめても 1 秒かからないことを確かめる
- [x] 1.6 `GET /api/slots` を作り、design の 4 の形で返す。同じアプリの同じ slot に `DUPLICATE_SLOT` を出す。`ApiTest` 系のテストで、一時ディレクトリの 3 つのリポジトリ（mypage の 2 つの worktree を slot 1 にする）から、worktree・slot・DB・警告・`caddy`・`self` が返ること、DB のファイルが作られないことを確かめる。Host の確認が `/api/slots` にもかかることも確かめる

## 2. DB のビューワーを複数の DB に広げる（dashboard-db-viewer）

- [x] 2.1 `CoreDbReader` を表示名とパスを受ける `SqliteReader` にし、`DB_FILE_NOT_FOUND`・`DB_OPEN_FAILED` を返す。今の `CoreDbReaderTest` を移し、読んでも中身と更新時刻が変わらないこと・SQLite でないファイルで `DB_OPEN_FAILED` になることを確かめる
- [x] 2.2 `sort`・`order` を足す。実在し隠していない列だけを `ORDER BY "<列>", rowid` に使い、rowid の無い表は主キーで並べる。テストで、名前の降順・無い列と SQL を混ぜた列と `password_hash` が `BAD_PARAMS`・WITHOUT ROWID の表でも順が決まることを確かめる
- [x] 2.3 ファイルの大きさと、DB と `-wal` の新しいほうの更新時刻を返す。テストで、WAL の DB に書き込んで `-wal` だけが新しいときにその時刻になることと、別の接続が書き込み中でも読めることを確かめる
- [x] 2.4 `GET /api/db/sources/{dbId}/tables` と `.../tables/{name}/rows` を作り、古い `GET /api/db/tables`・`/rows` を消す。`ApiTest` で、`UNKNOWN_DB`・パスを混ぜた ID・`TABLE_NOT_FOUND`・2 ページ目を確かめる。mypage.db と admin.db を模した DB（`session.token_hash` を持つ）を作り、`token_hash` が masked で値が null になることを確かめる

## 3. CLI の対象と「作り直して seed を入れる」（dashboard-cli-runner）

- [x] 3.1 `RunRequest` に `target` を足し、core の DB の ID から対象を引く。省けば設定の `CORE_DB_PATH`。`UNKNOWN_TARGET`・`BAD_TARGET`・`TARGET_DIR_NOT_FOUND` を返す。`FakeCli` のテストで、渡された `CORE_DB_PATH`・`CORE_APP_ID=3`・作業ディレクトリが対象のものになること、断ったときに CLI が実行されずディレクトリも作られないことを確かめる
- [x] 3.2 コマンドに続けて実行する引数の並びを持たせ、`db-reset-seed`（確認あり・書き込む）を足す。`CliRunner` は 1 回の排他の中で順に実行し、0 でない終了コードか JSON でない出力で止める。テストで、2 つの引数の並びが順に渡ること・reset の失敗で seed が実行されないこと・確認が無いと 1 度も実行されないこと・間に来た実行が `CLI_BUSY` で `runningCommandId` が `db-reset-seed` になることを確かめる
- [x] 3.3 結果に `target` と `steps` を足す（ほかの欄は最後の実行、`durationMs` は合計）。`GET /api/cli/commands` が 11 個を返すことと、今の CLI のテストが通ることを `./gradlew test` で確かめる

## 4. 画面の土台（dashboard-screens）

- [x] 4.1 `@fontsource/ibm-plex-sans-jp` と `@fontsource/jetbrains-mono` を依存に足し、`main.tsx` で読み込む。`index.html` と CSS に外のホストの URL が無いことを、`vite build` の出力を grep して確かめる
- [x] 4.2 画面案の色を `index.css` の `@theme` に置き、ボタン・セグメント・マス・表・`kbd`・コピーのボタンの部品を `components.tsx` に作る。部品のテストで、押すと `navigator.clipboard.writeText` に値が渡ることを確かめる
- [x] 4.3 `api.ts` に `/api/slots`・新しい DB のパス・`target` と `steps` の型と呼び出しを足し、`fakeApi.ts` を合わせる。`npm run typecheck` が通ることを確かめる
- [x] 4.4 `App.tsx` をヘッダーの 5 つの切り替えと、ハッシュ（`#slots` 既定・`#db/{dbId}/{表}`・前の版の 4 つ）で開く形にする。ヘッダーに自分の slot・Caddy・確かめてからの時間を出す。`App.test.tsx` で、ハッシュ無しでスロット・`#accounts` でアカウント・`#cli` で再読み込みしても CLI・Caddy が止まっているときの表示を確かめる

## 5. スロットの画面

- [x] 5.1 slot を行、アプリを列にした表を作る。worktree の無い slot を 1 行にまとめ、自分の slot に印を付け、状態（起動中・一部だけ起動・停止）を出す。テストで、slot 1・2 だけに worktree があるときの「slot 3・4・5」の行と、api だけ起動のマスを確かめる
- [x] 5.2 開く・DB を見る（`#db/{最初の DB の ID}` に移る）・URL のコピー・起動コマンドのコピー（停止しているものだけ）・作るコマンドのコピーを出す（design の 8 の表の中身）。テストで、各ボタンの出る条件と、コピーされる文字列を確かめる
- [x] 5.3 `DUPLICATE_SLOT` をマスに、`REPO_NOT_FOUND`・`GIT_FAILED` と不正な `LOCAL_SLOT` の worktree を表の下に出す。テストで確かめる
- [x] 5.4 5 秒ごとの読み直しを、スロットの画面が見えていてタブが見えている間だけ行い、戻ったら 1 回読む。今すぐ確かめるのボタンを付ける。偽の時計と `visibilitychange` のテストで、隠れている間に呼ばれず、戻ると 1 回呼ばれることを確かめる
- [x] 5.5 下にすぐログインする欄（M-000001 と S-000001 を `/api/seed-accounts` から）を置く。テストで、admin のコピーで `admin@example.com` と `demo-pass-001` が入ることを確かめる

## 6. DB の画面

- [x] 6.1 slot の切り替え（worktree の無い slot は押せない）・アプリ別の DB の一覧・表の一覧と名前の絞り込みを作り、選択を `#db/{dbId}/{表}` に残す。ハッシュの DB が無いときは知らせて dashboard の core.db を開く。`DbTab.test.tsx` を書き直し、admin.db を選ぶ・`order` で絞る・再読み込みで同じ所に戻る・無くなった ID を確かめる
- [x] 6.2 行の表（見出しに列の名前と型と隠す印、隠した列は `••••••`、null は `null`）・前後のページ・列の名前を押すと API に `sort`・`order` を求める並べ替えを作る。テストで、name を 2 回押すと `order=desc` で求めることを確かめる
- [x] 6.3 この頁の行の絞り込み、`/` で絞り込みの欄へ、`↑↓` で行を移る（入力中は除く）を作る。テストで確かめる
- [x] 6.4 行の詳しい表示（値ごとのコピー・JSON でコピー、隠した列は「（隠す）」で JSON では null）と、場所・読み取り専用・行と列の数・更新時刻・パスと出どころ（.env か既定か）・パスのコピー・読み直すを作る。テストで、staff の行の JSON の `password_hash` が null になることと、既定のパスに既定と出ることを確かめる

## 7. CLI の画面

- [x] 7.1 対象の core.db の選択（「slot · アプリ · ブランチ」、既定は dashboard 自身）とパスの表示を作り、実行の要求に `target` を入れる。`CliTab.test.tsx` で、mypage を選ぶと `target` に その ID が入ることを確かめる
- [x] 7.2 mypage・admin の対象で api が待ち受けているときの警告を出す（ボタンは押せるまま）。テストで、警告の文言にポートが出ることと seed all が押せることを確かめる
- [x] 7.3 コマンドを「よく使う流れ・DB・seed・一覧」に分け、読む・書き込む・確認ありの印を付ける。db-reset と db-reset-seed の確認に、対象の slot・アプリ・パスを出し、db-reset-seed は 1 回の確認で 1 回の要求にする。テストで、取り消すと API が呼ばれないことと、承認で `confirm: true` の要求が 1 回だけ出ることを確かめる
- [x] 7.4 結果の見出しに、引数・終了コード・時間・対象の slot とアプリ・もう一度・生の JSON を出し、`steps` が 2 つなら両方の終了コードを出す。履歴（新しい順、終了コード・コマンド・対象・時間・時刻、押すと結果を出す）を作る。テストで、2 つの対象の実行の順と表示を確かめる

## 8. アカウントの画面

- [x] 8.1 画面案の表に作り直し、メールアドレスとパスワードを押すとコピーする。ログインを開く slot を選べるようにし（admin と mypage のどちらにも worktree の無い slot は押せない）、開くリンクを `https://local{N}.kotlin-{アプリ}.yamashita109.com/login` にする。`AccountsTab.test.tsx` で、slot 2 のリンクとパスワードのコピーと、停止中の表示を確かめる

## 9. 文書と全体の確かめ

- [x] 9.1 README の画面の説明と API の一覧を、5 つの画面・`/api/slots`・新しい DB のパス・`target` に直す。README のパスとコマンドが、実装のものと同じであることを読み合わせて確かめる
- [x] 9.2 `./gradlew test` と、`apps/dashboard-web` で `npm test`・`npm run typecheck`・`npm run build` が全て通ることを確かめる
- [ ] 9.3 上原の了解を得て、slot 1 以外（または上原が起動した slot 1）で api と web を動かし、幅 1440px と 375px でスロット・DB・CLI・アカウントの画面を画面案と見比べ、375px でページが横にスクロールしないこと、画面を開いても外のホストへの要求が出ないこと（ブラウザの Network）を確かめる

## Workflow follow-up

- 実装と確かめが済んだら、change を archive して `openspec/specs/` に反映する
- archive の後に `openspec validate --specs --strict` で仕様を確かめる
