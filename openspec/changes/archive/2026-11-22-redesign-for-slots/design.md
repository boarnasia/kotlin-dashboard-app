# Design

## Context

- api は Spring Boot（Kotlin）。`.env` は `spring.config.import=optional:file:./.env[.properties]` で Java の properties の形として読み、環境変数が勝つ。DB は `CoreDbReader` が sqlite-jdbc の読み取り専用の接続で読む。CLI は `CliRunner` が `ProcessBuilder`（シェルを通さない）で起動し、`AtomicReference` で同時に 1 つに絞る
- web は React 19 + Vite 8 + Tailwind 4。`App.tsx` が 4 つのタブをハッシュで切り替える。見た目は Tailwind の灰色の既定のまま
- 隣のリポジトリ（読むだけ）: kotlin-mypage-app と kotlin-admin-app の api は `CORE_DB_PATH` を必須とし、`.env.example` の既定は `./var/core.db`・`./var/mypage.db`・`./var/admin.db`。3 つとも DB は WAL（`-wal`・`-shm` がある）。mypage.db と admin.db の `session` は `token_hash` を主キーに持つ（WITHOUT ROWID ではない）
- CLI の公開中のお知らせは `notice visible`（コマンドの id は `notice-visible`）。画面案の「notice published」は今のコマンドに無いので、表示名は今のものに合わせる
- 画面案は Design の canvas の形式（`*.dc.html`）。`renderVals()` の中の値は例で、色と部品の CSS は 4 つでほぼ同じ（ボタンの高さだけ 30px と 32px がある）

上原の承認（2026-11-22）: 文字は @fontsource で自分で配る（9）・古い `/api/db/tables`・`/rows` は消す（6）・worktree を作るコマンドは `.env.example` を写して `LOCAL_SLOT` を書き換える（8）・ほかの worktree は `.env` から求めて出どころを画面に出す（2）・DB の ID の形（3）・「cli の DB」は dashboard の worktree の `CORE_DB_PATH`（2）・伏せ字の出し方（9）は、いずれも下の決めたことのとおり。

## Goals / Non-Goals

**Goals:**
- `GET /api/slots` を 1 回呼べば、スロットの画面・DB の画面の DB の一覧・CLI の対象の選択・アカウントの画面の slot の選択の全てが描けること
- DB とファイルの指定を、全て API が決めた ID にすること（パスを要求で受けない）
- 既存の CLI の実行の決まり（決めた一覧・引数の確認・同時に 1 つ・打ち切り）を、対象を選べるようにしても崩さないこと

**Non-Goals:**
- 他の worktree のプロセスの環境変数を知ること（`.env` だけを見る）
- 待ち受けているポートが、どの worktree のプロセスのものかを確かめること
- 画面案の canvas の形式をそのまま取り込むこと（React の部品に作り直す）

## Decisions

### 1. リポジトリの場所は、主の worktree の隣とする

`git -C <api の作業ディレクトリ> rev-parse --path-format=absolute --git-common-dir` で dashboard の共通の `.git` を求め、その親（主の worktree）の親のディレクトリに 3 つのリポジトリがあるとする。api の作業ディレクトリの `..` を見る案は、dashboard を `kotlin-dashboard-app-wt/xxx` のような worktree で動かすと隣が変わるのでとらない。設定で場所を変える案は、今は要らないのでとらない（要るようになったら `KOTLIN_REPOS_DIR` を足す）。

各リポジトリで `git -C <repo> worktree list --porcelain` をシェルを通さずに実行し（打ち切り 5 秒）、`worktree`・`HEAD`・`branch`・`detached`・`prunable` の行を読む。結果はリポジトリごとに 10 秒使い回す。`.env` と DB のファイルの時刻は毎回読む（安いので）。

### 2. `.env` は properties の形で読み、dashboard 自身だけは動いている設定を使う

他の worktree の `.env` は、api 自身と同じく `java.util.Properties` で読む（Spring の `.env[.properties]` と同じ解釈になる）。相対パスはその worktree の根から、`~/` は HOME から解く（`DashboardSettings.resolve` と同じ）。`LOCAL_SLOT` の解釈は `LocalSlot.parse` の規則をそのまま使い、例外の代わりに「不正」として値を残す。

動いている dashboard の worktree（api の作業ディレクトリと同じパス）だけは、`.env` を読み直さずに `DashboardSettings` の `CORE_DB_PATH` と `LocalSlot` を使う。環境変数で上書きしていても、CLI の既定の対象と一致させるため。

### 3. DB の ID は「アプリ-パスのハッシュ-種類」

`{app}-{worktree の実パスの SHA-256 の先頭 10 桁の 16 進}-{kind}`（例 `mypage-3fa9c1d2e0-core`）。パスを含まず、起動し直しても変わらず、URL のハッシュに入れても短い。連番は worktree の増減でずれるのでとらない。slot を ID に入れる案は、`LOCAL_SLOT` を書き換えると ID が変わり、同じ slot が重なると区別できないのでとらない。

ID から DB を引く表は、`/api/slots` を作るときの worktree の走査（使い回し込み）から作る。知らない ID が来たら、使い回しを捨てて 1 回だけ走査し直し、それでも無ければ `UNKNOWN_DB`（CLI は `UNKNOWN_TARGET`）。

### 4. `/api/slots` の形

```json
{
  "checkedAt": "2026-11-20T05:02:11.000Z",
  "self": { "app": "dashboard", "slot": 1, "worktreePath": "/…/kotlin-dashboard-app" },
  "caddy": { "port": 443, "listening": true },
  "apps": [{ "app": "mypage", "number": 1, "repo": "kotlin-mypage-app", "repoPath": "/…/kotlin-mypage-app", "found": true }],
  "worktrees": [{
    "app": "mypage", "path": "/…/kotlin-mypage-app", "exists": true, "main": true,
    "branch": "main", "head": "016d786…",
    "slot": 1, "slotRaw": "1", "slotValid": true,
    "api": { "port": 8101, "listening": true }, "web": { "port": 5101, "listening": false },
    "url": "https://local1.kotlin-mypage.yamashita109.com/",
    "databases": [{ "id": "mypage-3fa9c1d2e0-core", "kind": "core", "file": "core.db", "path": "/…/var/core.db", "source": "env", "exists": true, "modifiedAt": "…" }]
  }],
  "warnings": [{ "code": "DUPLICATE_SLOT", "app": "mypage", "slot": 1, "paths": ["/…", "/…"] }]
}
```

警告の code は `DUPLICATE_SLOT`・`REPO_NOT_FOUND`・`GIT_FAILED`。不正な slot は警告ではなく worktree の `slotValid: false` で示す（画面で別の欄に出すため）。

### 5. 待ち受けの確かめは並べて、200ms で打ち切る

`Socket().connect(InetSocketAddress("127.0.0.1", port), 200)` を、仮想スレッドで全てのポートと 443 に並べて試す。worktree が 15 個でも 31 個の接続で、合わせて 200ms 余りで返る。HTTP で叩く案は、起動中の api のログを汚し、Host の確認で 403 になるのでとらない。

### 6. DB のビューワーは種類によらない読み手にする

`CoreDbReader` を、パスとエラーの文言のための表示名を受け取る `SqliteReader` にする。読み取り専用の開き方・表の名前の照合・`isMasked`・値の置き換えは今のまま。足すもの:

- 並べ替え: `sort` を、その表の列（`PRAGMA table_info`）の名前と完全一致し、隠していないときだけ `ORDER BY "<列>" ASC|DESC, rowid` に埋める。rowid の無い表（`pragma_table_list` の `wr`）は、`rowid` の代わりに主キーの列を使う
- ファイルの情報: 大きさと、DB のファイルと `-wal` の新しいほうの更新時刻
- WAL: `SQLiteOpenMode.READONLY` のまま開く。`-shm` があれば読み取り専用でも WAL を読める。`immutable=1` は WAL の中身を見落とすのでとらない

古い `GET /api/db/tables`・`/rows` は消す（使うのは dashboard の画面だけ）。`/api/settings` の `CORE_DB_PATH` の状態は今のまま。

### 7. CLI の対象と「作り直して seed を入れる」

`RunRequest` に `target: String?` を足す。省いたら今と同じく設定の `CORE_DB_PATH`、あれば ID から core の DB を引く。作業ディレクトリは対象の親で、無ければ `TARGET_DIR_NOT_FOUND`（`db migrate` は DB のファイルは作るがディレクトリは作らないので、ここで止める）。

`db-reset-seed` は、`CliCommand` に「続けて実行する引数の並び」を持たせて表す。`CliRunner` は 1 回の `compareAndSet` の中で並びを順に実行し、終了コードが 0 でないか JSON でなければそこで止める。打ち切りは CLI ごとに `CORE_CLI_TIMEOUT_SECONDS`。結果は今の欄を最後の実行のものにし、`steps` と `target` を足す（今の画面の読み方を壊さないため）。別のエンドポイントにする案は、確認・同時に 1 つ・一覧への載せ方を二重に持つことになるのでとらない。

対象のアプリの api が起動中かは、画面が `/api/slots` の `api.listening` から判断する。api の側で断らないのは、依頼どおり書き込むコマンドを止めないため。dashboard の worktree の core.db は、dashboard の api が書き込まないので警告しない。

### 8. 画面の構成とハッシュ

ハッシュは `#slots`（既定）・`#db`・`#db/{dbId}`・`#db/{dbId}/{表}`・`#cli`・`#accounts`・`#demo`。`App.tsx` は `/api/slots` を 1 つの状態として持ち、各画面に渡す。読み直しはスロットの画面が見えていて `document.visibilityState === 'visible'` の間だけ 5 秒ごと（`visibilitychange` で止めて、戻ったら 1 回）。ほかの画面は開いたときに 1 回読み、ヘッダーの「N 秒前に確認」はその時刻から数える。

DB の画面の「この頁の行の絞り込み」は画面の中だけで行い、並べ替えは API に求める（全ての行にかけるため）。`/` と `↑↓` は `keydown` を document で受け、入力欄・`select`・`textarea` にいるときは使わない。

コピーは `navigator.clipboard.writeText`。`http://127.0.0.1:530N` も `https://local…` も secure context なので使える。失敗したら、その値を選んだ状態の入力欄を出す。

コピーするコマンド（実行はしない）:

| 何 | 中身 |
| --- | --- |
| 起動（api） | `cd <worktree> && ./gradlew <アプリの bootRun>`（mypage は `:apps:mypage-api:bootRun`、admin と dashboard は README の書き方） |
| 起動（web） | `cd <worktree>/apps/<アプリ>-web && npm run dev` |
| worktree を作る | `git -C <repo> worktree add <repo>-wt/<名前> && cp <repo>/.env.example <repo>-wt/<名前>/.env && sed -i '' 's/^LOCAL_SLOT=.*/LOCAL_SLOT=N/' <repo>-wt/<名前>/.env` |

起動のコピーは、停止しているもの（api・web）の行だけを改行でつなぐ。worktree を作るコマンドは画面案の `echo … >> .env` だと今のディレクトリの `.env` に書くうえ、`.env.example` の `LOCAL_SLOT=1` と重なるので、写してから書き換える形にする。

### 9. 見た目は Tailwind のテーマに画面案の値を置く

画面案の色を `@theme` の変数（地 `#F6F6F3`・面 `#fff`・線 `#E3E2DC`/`#D6D5CE`・文字 `#18181B`/`#5F5E5A`・強調 `#1F4FD1`・注意 `#B45309`/`#FFF8F0`）として `index.css` に置き、ボタン・セグメント・マス・表（`grid`・`acc`）・`kbd` を部品にする。ボタンは 32px にそろえる（アカウントの画面の 30px は、表の中のボタンにだけ使う）。CSS を画面案から丸ごと写す案は、Tailwind と二重になるのでとらない。

文字は `@fontsource/ibm-plex-sans-jp`（400・500・600・700）と `@fontsource/jetbrains-mono`（400・500）を依存に足し、`main.tsx` で読み込む。Vite が自分のホストから配信するので、画面を開いても外に通信しない。日本語の文字は unicode-range で分かれていて、使う字の分だけ読む。

伏せ字は画面案どおり、行の表では `••••••`、詳しい表示では「（隠す）」とする。

### 10. 電話の幅

画面案の `flex-wrap` と `flex-basis` の組み方をそのまま使う（スロットの表はマスが折り返し、DB の画面は一覧が上に積まれる）。行の表・CLI の結果の表・アカウントの表は枠に `overflow-x: auto` を付ける。確かめは vitest ではできないので、tasks の最後に 375px での目視を入れる。

## Risks / Trade-offs

- [待ち受けは見えても、どの worktree のプロセスかはわからない] → 同じ slot が重なるときは DUPLICATE_SLOT を出し、そのマスの待ち受けは確かでないと画面に書く
- [他の worktree を環境変数で上書きして起動していると、`.env` から求めたパスや slot がずれる] → 出どころ（`env`＝`.env`・`default`）を返して画面に出す。dashboard 自身だけは動いている設定を使う
- [読み取り専用で開いた WAL の DB で、`-shm` が無くディレクトリに書けないと開けない] → `DB_FILE_NOT_FOUND` とは別に、開けなかったことを 503 と `DB_OPEN_FAILED`（message に理由）で返す。手元の `var/` は書けるので、まず起きない
- [mypage の api が動いている core.db に CLI で db reset をかけると、開いている画面が壊れる] → 依頼どおり止めずに、対象の選択の下に警告を出し、確認にも slot とアプリを出す
- [`git worktree list` を 5 秒ごとに 3 回起動する] → 10 秒の使い回しで、実際の起動は 10 秒に 3 回まで
- [IBM Plex Sans JP のファイルが大きい] → unicode-range の分割で、使う字の分だけ読む。手元の開発用なので許す

## Migration Plan

- 古い `GET /api/db/tables`・`/rows` を消し、画面を新しいパスに変える（同じ commit の中で）
- `POST /api/cli/commands/{id}/runs` は `target` を省けば今と同じに動く
- 前の版のハッシュ（`#demo`・`#cli`・`#db`・`#accounts`）はそのまま開ける。既定だけデモの手順からスロットに変わる
- 戻すときは、この change の commit を戻す。DB にもリポジトリの外にも残るものは無い
