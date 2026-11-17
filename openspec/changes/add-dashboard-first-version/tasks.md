# Tasks

上原の承認の前。design.md の Open Questions は推しの案（staff-list は S-000006 のまま・定義はソースから読む・手順はそのまま写す）で書いてある。変わったらここを直す。

各組はテストを先に書き、実装して通す。

## 1. 骨組み

- [ ] 1.1 kotlin-cli-app に合わせて Gradle の骨組み（`settings.gradle.kts`・`gradle/libs.versions.toml`・`build-logic` の convention plugin・wrapper 9.9.1・`gradle.properties`・`.gitignore`）と、空の Spring Boot の `apps/dashboard-api` を作り、`./gradlew :apps:dashboard-api:test` が通る（起動のテスト 1 つ）
- [ ] 1.2 `apps/dashboard-web` を Vite + React + TypeScript + Tailwind で作り、127.0.0.1:5190・`/api` のプロキシ・`server.fs.allow` を設定し、`npm test`（Vitest）・`npm run typecheck`・`npm run build` が通る
- [ ] 1.3 `.env.example` と `README.md`（起動の手順・`.env` の項目・JAVA_HOME）を書き、`docs/kotlin-demo.md` に原本を写す（中身が原本と同じことを `diff` で確かめる）

## 2. 設定と守り（dashboard-settings）

- [ ] 2.1 `.env` と環境変数の読み込み・`GET /api/settings`（missing・not_found・ok、core.db を作らない）をテストで確かめる
- [ ] 2.2 エラーの形（`{"error":{code,message}}`）と SETTINGS_MISSING・各 NOT_FOUND の 503 をテストで確かめる
- [ ] 2.3 Host の制限（FORBIDDEN_HOST）と POST の Content-Type（415）、CORS のヘッダーが無いことをテストで確かめ、`server.address=127.0.0.1`・`server.port=8090` を設定する

## 3. CLI の実行（dashboard-cli-runner）

- [ ] 3.1 コマンドの一覧と引数の組み立て・確かめ（limit・offset・item、知らない引数、UNKNOWN_COMMAND・BAD_PARAMS）を単体テストで確かめる
- [ ] 3.2 偽物の CLI で、引数の配列・環境変数（CORE_DB_PATH・CORE_APP_ID=3）・作業ディレクトリ・結果の包み方（終了コード 0 と 7 と 3）をテストで確かめる
- [ ] 3.3 偽物の CLI で、JSON でない出力（502）・タイムアウト（504、プロセスが残らない）・同時実行（409 と runningCommandId）・CLI が無い（503）をテストで確かめる
- [ ] 3.4 db-reset の確認（confirm が無ければ 400 で CLI を起動しない）をテストで確かめる

## 4. core.db の表示（dashboard-db-viewer）

- [ ] 4.1 テストで作った SQLite で、表の一覧（内部の表を除く・行数・列）と、ファイルが無いときに作らず 404 になることを確かめる
- [ ] 4.2 行の取得（rowid の順・limit・offset・total・範囲の外の 400・TABLE_NOT_FOUND）と、隠す列・BLOB・大きな整数の文字列化、読み取り専用で書けないことをテストで確かめる

## 5. seed のアカウント（dashboard-seed-accounts）

- [ ] 5.1 一時ディレクトリの定義で、番号の振り方・項目・bootstrap の全権限・status の既定・注記・SEED_NOT_FOUND・SEED_INVALID をテストで確かめる
- [ ] 5.2 同梱の定義（`../kotlin-cli-app` があるときだけ）で、管理者 7 人・会員 10 人・S-000006 の権限・M-000010 の停止をテストで確かめる

## 6. 画面（dashboard-screens・dashboard-demo-guide）

- [ ] 6.1 タブとハッシュ・設定の問題の表示・api に繋がらないときの表示を Vitest で確かめる
- [ ] 6.2 デモの手順のタブ（`docs/kotlin-demo.md` の見出し・表・コード）を Vitest で確かめる
- [ ] 6.3 CLI のタブ（組ごとのボタン・引数の入力・実行中は押せない・items の表・失敗の表示・db reset の確認と取り消し・409 の表示）を Vitest で確かめる
- [ ] 6.4 core.db のタブ（表の一覧・行・ページ送り・「（隠す）」）と seed のアカウントのタブ（2 つの表・注記・停止中）を Vitest で確かめる

## 7. 動作の確認

- [ ] 7.1 kotlin-cli-app で installDist した CLI と一時的な core.db を `.env` に設定し、`./gradlew bootRun` と `npm run dev` で起動する。`db migrate` → `seed all` → 各一覧 → `stock history I-000001` → db reset（取り消しと承認）→ core.db のタブ → seed のアカウントのタブを画面で、主な API と失敗（CLI_BUSY・CONFIRM_REQUIRED・FORBIDDEN_HOST・CLI のパスの誤り）を curl で確かめ、結果を報告に書く

## Workflow follow-up

- change を archive して `openspec/specs/` に反映し、`openspec validate --all --strict` を通す
- テストの結果・動かした例・commit の一覧・判断した点を上原に報告して止まる
