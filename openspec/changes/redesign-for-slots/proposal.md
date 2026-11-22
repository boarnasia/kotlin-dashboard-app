# Proposal

## Why

3 つのアプリ（mypage・admin・dashboard）を worktree ごとに 5 つの slot で立ち上げるようになった（ADR 0007、`add-local-hostnames`）。今の dashboard は自分の slot の core.db しか見られず、どの slot にどの worktree があり、何が起動しているかもわからない。上原の依頼「dashboard を使いやすくしたい。5 つの slot を前提に画面を組み直す。core.db のビューワーは便利なので、mypage・admin・cli の DB のビューワーも欲しい」に応え、meta で作った画面案（`/tmp/kotlin-host/dash-design/` の 4 つ）に合わせて組み直す。

## What Changes

- slot の一覧の API（`GET /api/slots`）を足す。隣の 3 つのリポジトリの worktree を `git worktree list --porcelain` で探し、worktree ごとにパス・ブランチ・`.env` の `LOCAL_SLOT`（1〜5 以外は「不正」として返す）・その worktree の DB を返す。api と web のポートの待ち受けと Caddy（`127.0.0.1:443`）の待ち受けを、短い打ち切りの TCP 接続で確かめる。同じアプリで同じ slot の worktree が 2 つあれば警告を返す。読むだけで、プロセスの起動や停止はしない
- **BREAKING** DB ビューワーを複数の DB に広げる。見せるのは worktree ごとの mypage（core.db・mypage.db）・admin（core.db・admin.db）・dashboard（CLI が使う core.db）。要求で受けるのは API が決めた DB の ID だけで、パスは受けない。`GET /api/db/tables` と `GET /api/db/tables/{name}/rows` は、DB の ID を持つ新しいパスに置き換える
- DB ビューワーに、実在する列の名前だけを受ける並べ替えと、ファイルの更新時刻を足す。読み取り専用・表の名前の照合・隠す列の規則は引き継ぎ、mypage と admin の `session.token_hash` も隠れることをテストで確かめる
- CLI の対象の core.db を、DB の一覧の core.db から選べるようにする（既定は dashboard 自身の `CORE_DB_PATH`）。選んだパスを `CORE_DB_PATH` で CLI に渡し、`CORE_APP_ID=3` は変えない。結果に対象（slot・アプリ・パス）を含める
- CLI のコマンドに「作り直して seed を入れる」（`db reset --yes` → `seed all`、確認あり）を足す。同時に 1 つだけの決まりはこの 2 つの続きにも及ぶ
- **BREAKING** 画面をヘッダーの 5 つの切り替え（スロット・DB・CLI・アカウント・デモの手順）に組み直す。ハッシュが無いときはスロットを開く（今はデモの手順）。今の `#demo`・`#cli`・`#db`・`#accounts` はそのまま使える
- スロットの画面（ホーム）を足す。行が slot・列がアプリの表で、開く・DB を見る・URL のコピー・起動コマンドや worktree を作るコマンドのコピーを出し、5 秒ごとに読み直す（タブが隠れている間は止める）。下に seed の代表のアカウントの小さなログインの欄を置く
- アカウントの画面で、値を押すとコピーし、選んだ slot のログインの URL を出す
- 見た目を画面案に合わせる（色・文字・間隔・部品の形）。文字は IBM Plex Sans JP と JetBrains Mono を、外に通信せずに使えるようにリポジトリの依存として持つ。電話の幅でも崩れないようにする

変えないもの: Host の確認・JSON でない POST の 415・CLI をシェルを通さずに起動すること・外への通信をしないこと。

入れないもの: api・web・Caddy の起動と停止。mypage・admin・cli のリポジトリの変更。DB への書き込み（ビューワーは読むだけ）。

## Capabilities

### New Capabilities

- `dashboard-slots`: 3 つのリポジトリの worktree の見つけ方、worktree ごとの slot・ブランチ・DB の求め方、ポートと Caddy の待ち受けの確かめ方、同じ slot の重なりの警告

### Modified Capabilities

- `dashboard-db-viewer`: 対象を 1 つの core.db から、DB の ID で選ぶ複数の DB に広げる。並べ替えとファイルの更新時刻を足す
- `dashboard-cli-runner`: 対象の core.db を選べるようにする。「作り直して seed を入れる」を足す。結果に対象を含める
- `dashboard-settings`: 古い DB のパスを消したので、エラーの一覧から CORE_DB_NOT_FOUND を外し、DB のファイルが無いときは DB のビューワーの DB_FILE_NOT_FOUND に従う
- `dashboard-screens`: 4 つのタブを、5 つの画面（スロット・DB・CLI・アカウント・デモの手順）に組み直す。各画面の振る舞いを画面案に合わせて書き直す

## Impact

- api: `slots`（新しい package。git の実行・`.env` の読み込み・TCP の確かめ）、`db`（`CoreDbReader` を DB の種類によらない形にし、DB の ID で引く）、`cli`（対象の選択と、2 つを続ける実行）。新しいエンドポイントは `GET /api/slots`・`GET /api/db/sources/{dbId}/tables`・`GET /api/db/sources/{dbId}/tables/{name}/rows`。`POST /api/cli/commands/{id}/runs` の本文に `target` を足す
- web: `App.tsx` のタブを画面の切り替えに変え、スロット・DB・CLI・アカウントの画面を書き直す。ハッシュの形に `#db/{dbId}/{表}` を足す。Tailwind のテーマに画面案の色を置く。`@fontsource` の 2 つの文字を依存に足す
- 読むもの（変更しない）: `../kotlin-mypage-app`・`../kotlin-admin-app` の worktree と `.env`、`var/` の SQLite のファイル
- 上原が slot 1 で試している api と web は、この change の作業中に起動しない
