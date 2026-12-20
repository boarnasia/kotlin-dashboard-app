# スロット操作 引き継ぎ

B案（操作優先）を既存 Dashboard のスロット画面（`#slots`）に組み込み、mypage・admin の API・Web を実プロセスで起動・停止できるようにした。プロトタイプ（`/slots-a`・`/slots-b`、モックのデータと時間経過）は外した。ヘルプは `/slots/help`。使い方は README の「スロットの画面から起動・停止する」、仕様は `openspec/specs/dashboard-slots` と `dashboard-screens`。

## 変更ファイルと役割

| ファイル | 内容 |
| --- | --- |
| api: `process/ServiceCommands.kt` | サービスの ID、固定の起動コマンド、子に渡さない環境変数 |
| api: `process/ProcessSupervisor.kt` | 起動・停止・待ち受けの確認・時間切れ・子孫の後始末・重複の拒否・操作の記録・dashboard 終了時の停止 |
| api: `process/ProcessController.kt` | `POST /api/slots/{N}/operations`・`GET /api/operations/{ID}`・`GET /api/slots/{N}/services/{ID}/log`。slot・対象・worktree・Origin の確認 |
| api: `process/ServiceLog.kt` | ログを伏せてから 500 行まで溜める |
| api: `slots/SlotScanner.kt` | worktree ごとに `services`（状態・managed・external・version）を返す。操作の前に git を読み直す `freshScan` |
| web: `tabs/SlotsTab.tsx`・`SlotsTab.css` | B案の画面。既存の警告・core.db とメールの札・すぐログイン・ヘッダーとナビをそのまま使う。ログのダイアログ、操作の結果の表示 |
| web: `slotStatus.ts` | 状態の型と `/api/slots` からの組み立て（`slotData`）。`RunOperation` は request と update・done・error を受ける |
| web: `slotOperations.ts` | `RunOperation` の実装。送信と結果の読み直し、解除 |
| web: `useSlotControls.ts` | 一覧と操作の結果の突き合わせ（version と処理中で古い応答を退ける）、対象の絞り込み、結果の表示 |
| web: `SlotHelp.tsx`・`main.tsx` | 実画面向けのヘルプと、`/slots/help` の振り分け |

## 決めたこと

- 状態はサーバーが持つ。画面は `GET /api/operations/{ID}` を 0.7 秒ごとに読み、終わったら一覧を読み直す。応答の `version` が古いものと、操作中のものは一覧で上書きしない
- 送れなかった失敗は状態を元に戻す。受け付けたあとに結果が読めなくなったら一覧を読み直す。プロセスの失敗は failed と理由・ログで出す
- dashboard の外で起動したもの（ポートだけが待ち受けている）は止めない。dashboard が起動したものは dashboard の終了時に子孫まで止める
- Gradle は `--no-daemon` で起動する。デーモンに任せるとアプリが子孫にならず、停止で後始末できないため

## 検証

- `./gradlew :apps:dashboard-api:test`（実プロセスの結合テスト `ProcessApiTest` を含む。slot 5 のポートが使われていれば飛ばす）
- `npm --prefix apps/dashboard-web run typecheck`・`test`・`build`
- 手で: 一時ディレクトリに置いた偽の 3 リポジトリ（python の http.server で待ち受ける gradlew と npm run dev）を `--dashboard.self-dir` で指し、slot 4 の dashboard の画面から、まとめて起動・起動失敗のログ・一括停止・dashboard の終了による後始末を確かめた

## 残っていること

- 本物の mypage・admin を画面から起動して確かめていない（隣のリポジトリと共有の core.db に触れるため）。初回は README の手順で端末から一度起動できることを確かめてから試す
- ログと操作の記録はメモリだけで、dashboard を起動し直すと消える。そのとき起動していたプロセスは一緒に止まる
- 伏せ字は正規表現によるもので、全ての機密を見つけられるわけではない
- スクリーンショット（`docs/images/dashboard-slots.png`）は前の画面のまま
