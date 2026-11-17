# Design

## Context

- 構成は ADR 0005 で決まっている（`apps/dashboard-web` と `apps/dashboard-api`、ポート 8090・5190、127.0.0.1 だけ、ログイン無し、lib/core に依存せず CLI を `--json` で呼ぶ、決めたコマンドだけを引数の配列で実行、CLI と core.db の場所は `.env`）。ADR の本文は手元のリポジトリに無いので、handoff の「決まっていること」を正とした
- CLI の `--json` は 1 行の JSON オブジェクトで、成功も失敗も標準出力に出し、終了コードを持つ（kotlin-cli-app の `docs/json-contract.md`、contractVersion 1）。知らない `error.code` と終了コードは失敗として扱う
- CLI は環境変数をカレントディレクトリの `.env` より優先する（cli-conventions）。`db`・`seed all` は `--actor` を取らず、ほかは閲覧を含め `--actor` が要る
- seed の dashboard 用の管理者 S-000006 は `member:read`・`order:read` だけを持つ。商品・在庫・お知らせの閲覧は有効な管理者なら誰でもよい。**管理者の一覧（staff list）は `staff:admin` が要るので、S-000006 では終了コード 7 になる**（core-authorization）
- Gradle の構成は kotlin-cli-app に合わせる（Kotlin DSL・`gradle/libs.versions.toml`・`build-logic` の convention plugin、Kotlin 2.4.21・Gradle 9.9.1・JDK 25 の toolchain、foojay で取得）

## Goals / Non-Goals

**Goals:**

- `./gradlew bootRun` と `npm run dev` の 2 つで起動し、ブラウザで 4 つのタブが使える
- 画面から誤って任意のコマンドや書き込みを実行できない。`db reset` は 2 段で確かめる
- api のテストは本物の CLI を使わずに、偽物の CLI で終了コード・タイムアウト・同時実行・不正な出力を確かめる

**Non-Goals:**

- mypage・admin の起動と再起動、dashboard.db、ログイン
- 書き込みのコマンド（`user suspend` など）や `staff authenticate` の実行。デモの手順の 2〜6 は画面で読むだけで、実行は端末で行う
- 本番向けのビルド（web を api に同梱して配る）。開発サーバーで使う
- CLI の結果の永続化（実行の履歴は画面の中だけ）

## Decisions

### リポジトリの構成

```
settings.gradle.kts          # build-logic を includeBuild、:apps:dashboard-api を include
gradle/libs.versions.toml     # Kotlin・Spring Boot・sqlite-jdbc・JUnit・kotest
build-logic/src/main/kotlin/dashboard.kotlin-spring-boot.gradle.kts
apps/dashboard-api/           # Spring Boot（Kotlin）
apps/dashboard-web/           # Vite + React + TypeScript + Tailwind（npm、Gradle に入れない）
docs/kotlin-demo.md           # デモの手順の写し
.env.example                  # .env は git に入れない
```

- Gradle は kotlin-cli-app と同じ形にする。convention plugin に Kotlin の JVM・`kotlin-spring`（allopen）・Spring Boot・JUnit Platform・kotest をまとめる。依存の版は Spring Boot の BOM に任せられるものは任せ、version catalog には Boot・Kotlin・kotest・sqlite-jdbc だけを書く
- `bootRun` の作業ディレクトリをリポジトリの根にする（`.env` と相対パスの基準を 1 つにするため）
- web は Gradle に入れない。npm だけで完結させ、Gradle の設定に Node の取得を持ち込まない
- 版の目安（2026-11-18 に Maven Central と npm で確認）: Spring Boot 4.1.2（4.2 は RC なので採らない）、sqlite-jdbc 3.54.1.0、Vite 8、React 19、Tailwind 4（`@tailwindcss/vite`）、Vitest 5、react-markdown 10・remark-gfm 4。TypeScript は 7.0 が出ているが、Vite・Vitest・型定義との組み合わせを実装のときに確かめ、合わなければ 6 系にする。各 API の使い方は実装のときに公式のドキュメントで確かめる

### API の形

| メソッドとパス | 中身 |
| --- | --- |
| `GET /api/settings` | 設定の値と状態（missing・not_found・ok） |
| `GET /api/cli/commands` | 実行できるコマンドの一覧 |
| `POST /api/cli/commands/{id}/runs` | 1 つを実行。本文 `{"params": {...}, "confirm": true}`（どちらも省ける） |
| `GET /api/db/tables` | 表の一覧 |
| `GET /api/db/tables/{name}/rows?limit&offset` | 表の行 |
| `GET /api/seed-accounts` | seed のアカウントの一覧 |

実行の結果（200）:

```json
{
  "commandId": "user-list",
  "args": ["user", "list", "--actor", "S-000006", "--limit", "50", "--offset", "0", "--json"],
  "exitCode": 0,
  "durationMs": 812,
  "output": {"contractVersion": 1, "ok": true, "command": "user list", "data": {"items": [], "total": 0, "limit": 50, "offset": 0}},
  "stderr": ""
}
```

dashboard 自身の失敗:

```json
{"error": {"code": "CLI_BUSY", "message": "別のコマンド（seed-all）を実行中です", "runningCommandId": "seed-all"}}
```

| HTTP | code | いつ |
| --- | --- | --- |
| 400 | `BAD_PARAMS` | 引数の形・範囲の誤り、知らない引数 |
| 400 | `CONFIRM_REQUIRED` | db-reset に `confirm: true` が無い |
| 403 | `FORBIDDEN_HOST` | Host が 127.0.0.1・localhost の 8090・5190 でない |
| 404 | `UNKNOWN_COMMAND`・`TABLE_NOT_FOUND`・`CORE_DB_NOT_FOUND` | |
| 409 | `CLI_BUSY` | 実行中 |
| 415 | （Spring の既定の本文） | POST の Content-Type が JSON でない |
| 500 | `SEED_INVALID`・`INTERNAL` | |
| 502 | `CLI_BAD_OUTPUT` | 標準出力が JSON のオブジェクトでない |
| 503 | `SETTINGS_MISSING`・`CLI_NOT_FOUND`・`SEED_NOT_FOUND` | |
| 504 | `CLI_TIMEOUT` | 打ち切った |

**CLI の `--json` は包んで返す。** そのまま返すと、終了コード・実行した引数・時間を足す場所が無く、dashboard の失敗（タイムアウトなど）と CLI の失敗を同じ形で区別できないため。`output` の中は手を加えない。CLI が終了したら、終了コードが 0 以外でも 200 にする（HTTP の失敗は dashboard の失敗だけ）。

- 代わりの案: 終了コードを HTTP の状態に写す（7 → 403 など） → 対応表を dashboard が持つことになり、CLI に新しい終了コードが増えると黙って崩れるので採らない
- 実行の識別子は id（`user-list` など）にし、CLI のコマンドの文字列は api の中の一覧だけが持つ

### 実行できるコマンドの一覧

| id | 引数 | 書くか |
| --- | --- | --- |
| `db-migrate` | `db migrate --json` | 書く |
| `db-status` | `db status --json` | |
| `db-reset` | `db reset --yes --json`（確認が要る） | 書く |
| `seed-all` | `seed all --json` | 書く |
| `staff-list`・`user-list`・`item-list`・`order-list`・`notice-list` | `<x> list --actor S-000006 --limit N --offset M --json` | |
| `notice-visible` | `notice visible --actor S-000006 --json` | |
| `stock-history` | `stock history I-xxxxxx --actor S-000006 --limit N --offset M --json` | |

- 引数は api の中で組み立てる。受け取る値は limit（1〜500）・offset（0 以上）・item（`^I-\d{6}$`）だけで、それぞれ数・正規表現で確かめてから配列の 1 要素として入れる
- `--actor` は S-000006 に固定する（handoff）。`.env` では変えられない
- 一覧の絞り込み（`--status`・`--query`）は最初の版に入れない

### CLI の起動

- `ProcessBuilder(listOf(cliPath) + args)` で起動し、シェルを通さない。環境変数は親の環境に `CORE_DB_PATH`（絶対パス）と `CORE_APP_ID=3` を上書きして渡す。作業ディレクトリは core.db のディレクトリ（CLI の `.env` の相対パスが合うように）
- CORE_APP_ID は 3 に固定する。dashboard の api は内部 ID を作らず、作るのは CLI なので、kotlin-core-app の `docs/ids.md` の CLI の割り当てに従う
- 標準出力と標準エラーは別々のスレッドで読み、それぞれ 1 MiB で打ち切る（パイプが詰まって CLI が止まらないように）
- タイムアウトは `CORE_CLI_TIMEOUT_SECONDS`（既定 60 秒）。`seed all` は JVM の起動を含め数秒で終わるので余裕を持たせた。超えたら `ProcessHandle.descendants()` と本体を `destroyForcibly` する（起動スクリプトが子のプロセスで java を動かす場合に備える）
- 同時実行は api の中の 1 つの鍵で 1 つに限る。2 つ目は待たせずに 409（キューにすると、押した覚えの無い reset が後から走ることがあるため）。DB の表示と seed のアカウントは鍵を取らない（読み取り専用なので、reset の途中に読んで失敗したらそのエラーを返すだけ）
- CLI が実行できない（ファイルが無い・実行の権限が無い）ときは、起動する前に確かめて 503 `CLI_NOT_FOUND`

### 設定と .env

- Spring Boot の `spring.config.import=optional:file:.env[.properties]` で `.env` を読む（実装のときにドキュメントで確かめる）。OS の環境変数が設定ファイルより優先されるので、CLI と同じ優先順になる
- 値が無くても起動する。足りない値は各 API が 503 で返し、`/api/settings` がまとめて示す（起動で落とすと、何が足りないかを画面で出せないため）
- 相対パスはリポジトリの根（`bootRun` の作業ディレクトリ）から解決する。`.env.example` には手元の例（`~/core-demo/core-cli/bin/core-cli`・`~/core-demo/core.db`）を絶対パスで書くよう案内する

### 別のサイトからの呼び出し

ログインが無く、`db reset` を POST で呼べるので、ブラウザで開いた別のサイトからの要求（DNS の付け替えやフォームの送信）を断る。

- Host ヘッダーを 127.0.0.1・localhost の 8090・5190 に限るフィルター（Vite のプロキシは `changeOrigin` を付けないので Host は 127.0.0.1:5190 のまま届く）
- POST は `consumes = application/json`。フォームの形の送信は 415 になり、JSON の送信は CORS の事前確認が要るが、CORS を許さないので届かない
- Spring Security は入れない（ログインが無く、上の 2 つで足りるため）

### core.db の表示

- sqlite-jdbc で `SQLiteConfig.setReadOnly(true)` と `SQLiteOpenMode.READONLY` の接続を要求ごとに開いて閉じる（CLI の reset でファイルが作り直されても古いファイルをつかまないため）。開く前にファイルがあるかを確かめ、無ければ 404（読み取り専用でも、無いファイルを作らせない）
- 表の名前は `sqlite_master` の一覧に当たるものだけを受け付け、識別子を二重引用符で囲んで SQL に入れる。値は全てプレースホルダー
- 行は `ORDER BY rowid`。core の表は全て rowid を持つ（`WITHOUT ROWID` の表が出てきたら、主キーの順にする）
- 値は、整数は文字列、実数は数、文字列はそのまま、BLOB は `"<BLOB n バイト>"`、NULL は null にする
- 隠す列は、名前に `password` を含むか `_hash` で終わる列（今は `member.password_hash` と `staff.password_hash`）。画面で表示に切り替える手段は持たない
- 行数の上限は 1 回 500（既定 100）。core の表は seed で数十行なので、ページ送りで足りる

### seed のアカウント

**定義ファイルから読む。** CLI の `--json` はパスワードを出さず、`staff list` は S-000006 では読めないため、CLI の結果からは作れない。

- 読む場所は `CORE_SEED_DIR`（既定 `../kotlin-cli-app/apps/cli/src/main/resources/seed`）。CLI の jar の中の同梱の定義は読まない（jar の中身は CLI の契約ではないため）
- 番号は定義の順（bootstrap が S-000001、staff の並びが S-000002 から、users が M-000001 から）。空の core.db に `seed all` を入れたときだけ当たるので、応答に注記を付け、画面にも出す
- 定義の JSON は知らない項目を無視して読む（CLI の seed は知らない項目を誤りにするが、表示には要る項目だけ読めればよい）
- 代わりの案: 定義の番号と core.db の staff・member の表を突き合わせて、ずれを示す → 最初の版では入れず、後の課題にする

### デモの手順

- 原本を `docs/kotlin-demo.md` に写す。web は Vite の `?raw` でこのファイルを取り込み、react-markdown と remark-gfm（表のため）で表示する。api は通さない
- Vite の `server.fs.allow` にリポジトリの根を足す（web のディレクトリの外のファイルを取り込むため）

### 画面

- 1 ページの 4 タブ（デモの手順・CLI・core.db・seed のアカウント）。タブは URL のハッシュで持つ。ルーターのライブラリは入れない（タブの切り替えだけなので）
- デザインは簡素にする。Tailwind の既定の色と余白だけを使う
- CLI のタブ: 左にコマンドのボタン（DB・seed・一覧の組）と引数の入力、右に直近の結果。結果は引数・終了コード・時間・`data`（`items` があれば表。入れ子の値は JSON の文字列で 1 つのセルに出す）・生の JSON の折りたたみ。画面の中だけで直近 10 件の実行の履歴を持つ
- db reset の確認は、ブラウザの `confirm` ではなく画面の中のダイアログにし、core.db のパスを出す（テストで確かめやすいため）

### テストの方針

api（JUnit 6 + kotest の assertion、kotlin-cli-app と同じ）:

- CLI は、テストの一時ディレクトリに書いた偽物のシェルスクリプトに差し替える。受け取った引数と環境変数をファイルに書き、決めた標準出力と終了コードで終わる。これで、渡した引数の配列・`CORE_DB_PATH`・終了コードの包み方・JSON でない出力・タイムアウト（sleep する偽物）・同時実行（1 つ目が sleep している間に 2 つ目を送る）を確かめる
- コントローラーは Spring の MockMvc（Boot 4 の書き方は実装のときにドキュメントで確かめる）で、状態コードと本文の形、Host と Content-Type の断り方を確かめる
- core.db の表示は、テストの中で sqlite-jdbc で作った小さな DB（password_hash・BLOB・大きな整数を含む）で、読み取り専用・隠す列・上限・表の名前の確かめ・ファイルを作らないことを確かめる
- seed のアカウントは、一時ディレクトリの定義ファイルと、同梱の定義（`../kotlin-cli-app` を読むだけ、無ければそのテストは飛ばす）で確かめる
- 本物の CLI を通す確かめは、テストではなく tasks の最後の動作の確認で行う（installDist が要り、時間がかかるため）

web（Vitest + Testing Library + jsdom）:

- `fetch` を差し替え、タブの切り替えとハッシュ、設定の問題の表示、CLI の結果の表と失敗の表示、db reset の確認（取り消したら呼ばない）、core.db の隠す列、アカウントの表を確かめる
- 型の確認（`tsc --noEmit`）と `vite build` が通ること

## Risks / Trade-offs

- [番号の前提が崩れる] 空でない core.db に seed を入れたり、手で登録したりすると、seed のアカウントの番号は実際とずれる → 注記で示す。突き合わせは後の課題
- [staff-list が使えない] S-000006 は staff:admin を持たないので、staff-list は常に 7 で終わる → 下の「判断が要る点」。core.db のタブの staff の表と seed のアカウントで管理者は見られる
- [TypeScript 7] 出たばかりの版で道具との組み合わせが合わないかもしれない → 合わなければ 6 系にし、理由を tasks に残す
- [読み取り中の reset] core.db のタブを開いたまま reset すると、読み取りが一時的に失敗しうる → エラーを出すだけで、もう一度読めば直る

## Open Questions（上原の判断が要る点）

1. **staff-list の actor**: handoff の「読むときの `--actor` は S-000006」に従うと、`staff list` は FORBIDDEN（7）になる。案 A: そのまま（権限で止まる例として見せる。今の設計）。案 B: staff-list だけ S-000001 で読む。案 C: staff-list を一覧から外す。推しは A（読む管理者を 1 人に保ち、権限の確かめが CLI 側で効いていることも見せられる）
2. **seed の定義の置き場所**: `../kotlin-cli-app` のソースを読む（今の設計）か、installDist した CLI の jar の同梱の定義を読むか。推しはソース（jar の中身は契約ではない）。ただし CLI を古いまま使うと、表示とずれうる
3. **デモの手順の写し**: 原本の冒頭の「用途: 後で kotlin-dashboard-app に載せる」と対象の commit も含めてそのまま写す（今の設計）。書き換えるなら指示がほしい
