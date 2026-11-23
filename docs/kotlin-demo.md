# Kotlin 試作の CLI デモ手順

- 更新日: 2026-11-17
- 対象: boarnasia/kotlin-cli-app `af9c373`・boarnasia/kotlin-core-app `3cdf39a`
- 用途: CLI を端末で一通り試す。dashboard の「デモの手順」の画面にも、この文書をそのまま出す
- データはすべて架空。パスワードはデモ用の値で、ほかでは使わない

CLI の仕様は各リポジトリの `openspec/specs/`、`--json` の形は [kotlin-cli-app の JSON 契約](https://github.com/boarnasia/kotlin-cli-app/blob/main/docs/json-contract.md) を正とする。CLI を変えたら、ここの手順を動かして確かめ直し、更新日と対象の commit を書き換える。

## アプリの URL（slot 1）

| アプリ | Caddy を通す（https） | 直接 |
|---|---|---|
| mypage | https://local1.kotlin-mypage.yamashita109.com/ | http://127.0.0.1:5101/ |
| admin | https://local1.kotlin-admin.yamashita109.com/ | http://127.0.0.1:5201/ |
| dashboard | https://local1.kotlin-dashboard.yamashita109.com/ | http://127.0.0.1:5301/ |

Caddy（と Mailpit）は kotlin-dashboard-app の主の worktree の根で `docker compose -f ops/compose.yaml up -d` で起動する（Docker Desktop・CA・hosts の準備は [環境の作り方](setup.md)。hosts は `sudo ops/hosts.sh`）。slot 2〜5 は `local{N}`、ポートは mypage 510N・admin 520N・dashboard 530N。

## 準備

```sh
# CLI を作る（kotlin-cli-app）
export JAVA_HOME=/opt/homebrew/opt/openjdk
./gradlew :apps:cli:installDist

# デモ用のフォルダに CLI をコピーし、.env を置く（例では ~/core-demo。場所はどこでもよい。アプリと共有する core.db とは別の DB になる）
mkdir -p ~/core-demo && cp -R apps/cli/build/install/core-cli ~/core-demo/
cd ~/core-demo
printf 'CORE_APP_ID=3\nCORE_DB_PATH=./core.db\n' > .env
unset CORE_DB_PATH CORE_APP_ID  # .env より優先される既存の環境変数を、このデモ用の端末で外す
alias c=./core-cli/bin/core-cli

# データを入れる
c db migrate        # 新しいフォルダでは先に migrate（core.db が無いと reset は終了コード 3）
c seed all
```

やり直すときは `c db reset --yes && c seed all`。

## seed で入るアカウント

管理者（`staff authenticate`・`--actor` に使う）:

| 番号 | メールアドレス | 役割 | パスワード | 権限 |
|---|---|---|---|---|
| S-000001 | admin@example.com | 管理者 | demo-pass-001 | 全て（8 種類） |
| S-000002 | member-staff@example.com | 会員担当 | demo-pass-002 | member:write |
| S-000003 | catalog@example.com | 商品とお知らせの担当 | demo-pass-003 | item:write・notice:write |
| S-000004 | orders@example.com | 注文担当 | demo-pass-004 | order:read・order:write |
| S-000005 | approver@example.com | 承認担当 | demo-pass-005 | order:read・order:cancel-approve |
| S-000006 | dashboard@example.com | dashboard 用 | demo-pass-006 | member:read・order:read |
| S-000007 | former@example.com | 停止中の管理者 | demo-pass-007 | member:read（停止中） |

会員: M-000001〜M-000010（member01〜member10@example.com、パスワード demo-pass-101〜demo-pass-110）。M-000010 は停止中。

ほかに商品 8 件（I-）、注文 12 件（O-、受付済み・キャンセル申請中・完了・キャンセル済みを含む）、お知らせ 6 件（N-、下書き・予約・公開中・終了・削除済み）。お知らせの日時は seed を実行した時刻からの相対で入る。

## デモの流れ

### 1. 全体を見る

```sh
c db status
c staff list --actor S-000001
c user list --actor S-000001
c item list --actor S-000001
c order list --actor S-000001
c notice list --actor S-000001
```

### 2. 認証

```sh
echo 'demo-pass-101' | c user authenticate --email member01@example.com --password-stdin     # 成功
echo 'demo-pass-110' | c user authenticate --email member10@example.com --password-stdin     # 停止中 → 6
echo 'demo-pass-004' | c staff authenticate --email orders@example.com --password-stdin      # 成功。権限も出る
```

### 3. 権限で止まる

```sh
c user suspend M-000001 --actor S-000006; echo "exit=$?"     # dashboard 用は読むだけ → 7
c order complete O-000001 --actor S-000005; echo "exit=$?"   # 承認担当は完了できない → 7
c user list --actor S-000007; echo "exit=$?"                 # 停止中の管理者 → 7
c staff suspend S-000001 --actor S-000001; echo "exit=$?"    # 自分は停止できない → 4
```

### 4. 注文と在庫

```sh
c order get O-000001 --actor S-000004                        # 明細・合計・状態の履歴
c order complete O-000001 --actor S-000004                   # 出荷。在庫数と引当が減る
c order approve-cancel O-000004 --actor S-000005             # 申請中のキャンセルを承認。引当が戻る
c stock history I-000001 --actor S-000001                    # 調整・引当・戻し・出荷と注文の番号

# 新しく注文する（在庫が足りなければ 4）
c order place --user M-000002 --item I-000001:1 --actor S-000004
c order place --user M-000010 --item I-000001:1 --actor S-000004; echo "exit=$?"   # 停止中の会員 → 4
```

### 5. 商品と在庫の管理

```sh
c item create --name デモ商品 --price 500 --actor S-000003
c item publish I-000009 --actor S-000003
c stock adjust I-000009 --delta 5 --reason 入荷 --actor S-000003
c stock adjust I-000009 --delta -10 --reason 棚卸し --actor S-000003; echo "exit=$?"   # 減らしすぎ → 4
c stock show I-000009 --actor S-000003
```

### 6. お知らせの公開期間

```sh
c notice visible --actor S-000001                            # 今、公開中のもの
c notice visible --at 2026-12-01T12:00 --actor S-000001      # 時刻を変えて見る（時差なしは JST）
```

### 7. dashboard が読む JSON

```sh
c order get O-000001 --actor S-000006 --json
c user list --actor S-000006 --json
```

## 終了コード

0 成功 / 1 想定外 / 2 引数の誤り / 3 対象が無い / 4 状態・重複・在庫不足 / 5 入力の値の誤り / 6 認証の失敗 / 7 権限が無い
