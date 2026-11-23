# 環境の作り方（Mac）

Kotlin の EC サイトの試作（5 つのリポジトリ）を、手元の Mac で slot 1 として動かす手順です。全体の紹介は [README](../README.md) を見てください。

## 前提

- Apple シリコンの Mac
- [Homebrew](https://brew.sh/)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 4.97 以上（1024 未満のポートを、パスワードなしで 127.0.0.1 に公開できる版）。Caddy と Mailpit はコンテナで動かすので、brew では入れない
- GitHub の CLI の `gh`（ログインしておく: `gh auth login`）

入れるもの:

```sh
brew install openjdk node gh
```

- JDK は Gradle を起動するためのもの。ビルドは JDK 25 の toolchain で、無ければ Gradle が取得する
- Node.js は 22.22 以上（mypage と admin の web が使う React Router 8 の条件）

以下のコマンドは、どの端末でも先に `JAVA_HOME` を設定してから実行します。

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk
```

## 手順

### 1. 5 つのリポジトリを同じフォルダにクローンする

mypage・admin・CLI は隣の `../kotlin-core-app` を composite build で取り込み、dashboard は隣の `../kotlin-cli-app` の CLI を呼びます。5 つを同じフォルダに並べてください。フォルダはどこでも構いません（例では `~/dev/github.com/boarnasia`）。

```sh
mkdir -p ~/dev/github.com/boarnasia && cd ~/dev/github.com/boarnasia
for r in core cli mypage admin dashboard; do gh repo clone "boarnasia/kotlin-$r-app"; done
```

以下、このフォルダを「並べたフォルダ」と呼びます。

### 2. Caddy と Mailpit を起動し、Caddy の CA を信頼する

Caddy は内部 CA で https の証明書を作ります。CA の置き場所が無いと Caddy は起動しないので（新しい CA を黙って作らないように）、先に空の場所を作ります。Docker Desktop を起動しておきます。

```sh
cd kotlin-dashboard-app
mkdir -m 700 "$HOME/Library/Application Support/kotlin-caddy"
docker compose -f ops/compose.yaml up -d
docker compose -f ops/compose.yaml ps        # caddy と mailpit が running になる
```

Caddy が作った CA のルート証明書を、キーチェーンに入れます（Safari と Chrome はこれで警告なしに開けます）。`root.crt` が無いと言われたら、数秒待ってからやり直します。

```sh
sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain \
  "$HOME/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt"
```

### 3. `/etc/hosts` にホスト名を書く

`ops/hosts.sh` が、`/etc/hosts` の `# BEGIN kotlin-local`〜`# END kotlin-local` の区間だけを、`ops/Caddyfile` のホスト名（3 つのアプリ × 5 つの slot と Mailpit の 16 個。どれも 127.0.0.1）で書き直します。書く前に `/etc/hosts.kotlin-local.{日時}.bak` に写します。

```sh
sudo ops/hosts.sh
ops/hosts.sh --check     # 合えば「合っています（/etc/hosts）」と出て 0 で終わる
cd ..
```

### 4. CLI を作り、共有の core.db を作る

core.db は、同じ slot の mypage・admin・dashboard・CLI が共有する 1 つの SQLite のファイルで、`~/Library/Application Support/kotlin-sample/slot1/core.db` に置きます。アプリは core.db を作らず、マイグレーションもしないので、CLI で作ります。

```sh
cd kotlin-cli-app
./gradlew :apps:cli:installDist
cp .env.example .env
mkdir -p "$HOME/Library/Application Support/kotlin-sample/slot1"
apps/cli/build/install/core-cli/bin/core-cli db migrate
apps/cli/build/install/core-cli/bin/core-cli seed all
apps/cli/build/install/core-cli/bin/core-cli db status
cd ..
```

CLI はカレントディレクトリの `.env` を読むので、`kotlin-cli-app` の中で実行します。`seed all` は、データがすでにあれば何も入れずに終了コード 4 で終わります。

### 5. 3 つのアプリの `.env` を作る

`.env.example` は slot 1 の共有の core.db を指しているので、写すだけで動きます。mypage と admin は、アプリごとの DB（mypage.db・admin.db）を `var/` に置きます。

```sh
for r in mypage admin dashboard; do cp "kotlin-$r-app/.env.example" "kotlin-$r-app/.env"; done
mkdir -p kotlin-mypage-app/var kotlin-admin-app/var
```

### 6. 起動する

3 つのアプリの api と web を、6 つの端末で起動します。どの端末も、並べたフォルダから始め、先に `export JAVA_HOME=/opt/homebrew/opt/openjdk` を実行します。

| 端末 | コマンド |
| --- | --- |
| 1: mypage の api | `cd kotlin-mypage-app && ./gradlew :apps:mypage-api:bootRun` |
| 2: mypage の web | `cd kotlin-mypage-app/apps/mypage-web && npm install && npm run dev` |
| 3: admin の api | `cd kotlin-admin-app && ./gradlew bootRun` |
| 4: admin の web | `cd kotlin-admin-app/apps/admin-web && npm install && npm run dev` |
| 5: dashboard の api | `cd kotlin-dashboard-app && ./gradlew bootRun` |
| 6: dashboard の web | `cd kotlin-dashboard-app/apps/dashboard-web && npm install && npm run dev` |

- `npm install` は初めての 1 回だけで構いません
- api は起動したときに、使う core.db の絶対パスをログに 1 行出します。3 つの api で同じパスになっていることを確かめます

### 7. 開く

| | URL |
| --- | --- |
| mypage（会員のサイト） | https://local1.kotlin-mypage.yamashita109.com/ |
| admin（管理サイト） | https://local1.kotlin-admin.yamashita109.com/ |
| dashboard | https://local1.kotlin-dashboard.yamashita109.com/ |
| Mailpit（届いたメール） | https://mail.kotlin-dashboard.yamashita109.com/ |

Caddy を通さずに、`http://127.0.0.1:5101/`（mypage）・`http://127.0.0.1:5201/`（admin）・`http://127.0.0.1:5301/`（dashboard）・`http://127.0.0.1:8025/`（Mailpit）でも開けます。

seed のアカウント（全て架空。パスワードはデモ用の値で、ほかでは使いません）:

| アプリ | メールアドレス | パスワード | |
| --- | --- | --- | --- |
| mypage | `member01@example.com`〜`member10@example.com` | `demo-pass-101`〜`demo-pass-110` | member10 は停止中でログインできない |
| admin | `admin@example.com` | `demo-pass-001` | 全ての権限 |
| admin | `orders@example.com` など S-000002〜S-000007 | `demo-pass-002`〜`demo-pass-007` | 権限ごとの管理者。一覧は dashboard のアカウントの画面と [kotlin-admin-app の README](https://github.com/boarnasia/kotlin-admin-app) |

mypage で会員登録や注文をすると、会員登録完了メールと注文確認メールが Mailpit に届きます（dashboard のメールの画面でも見られます）。

## 毎回の起動と停止

起動:

1. Docker Desktop を起動する。Caddy と Mailpit は `restart: unless-stopped` なので、止めていなければ自分で戻る。止めたときは `kotlin-dashboard-app` で `docker compose -f ops/compose.yaml up -d`
2. 手順の 6 の 6 つの端末で、api と web を起動する

停止:

1. 6 つの端末で Ctrl-C（mypage の api は、実行中のジョブを待つので止まるまで最長 50 秒ほどかかる）
2. Caddy と Mailpit も止めるときは、`kotlin-dashboard-app` で `docker compose -f ops/compose.yaml stop`（`down` で消しても、CA とメールは Mac の側に残る）

core のリポジトリを更新したら（`git pull`）、`kotlin-cli-app` で `./gradlew :apps:cli:installDist` と `db migrate` をやり直します（下の「うまくいかないとき」）。

## slot 2 以降を使うとき

git の worktree ごとに別の slot（2〜5）で立ち上げられます。ポートは mypage が 810N・510N、admin が 820N・520N、dashboard が 830N・530N、ホスト名は `local{N}.kotlin-{アプリ}.yamashita109.com` になり、Caddy と hosts はすでに 5 つの slot の分を持っています。

1. worktree を、並べたフォルダの直下に作る。Gradle の `includeBuild("../kotlin-core-app")` と `.env.example` の `../kotlin-cli-app` は相対パスなので、リポジトリと同じ階層に置く（例では名前の後ろに `-slot2` を付ける）

   ```sh
   git -C kotlin-mypage-app worktree add ../kotlin-mypage-app-slot2
   ```

2. その worktree の `.env` を作り、`LOCAL_SLOT` と `CORE_DB_PATH` の slot の番号を同じにする。同じ slot で使う全てのリポジトリ（mypage・admin・dashboard と、CLI の 4 つ）でそろえる

   ```sh
   cp kotlin-mypage-app-slot2/.env.example kotlin-mypage-app-slot2/.env
   sed -i '' -e 's/^LOCAL_SLOT=.*/LOCAL_SLOT=2/' -e 's|kotlin-sample/slot1/|kotlin-sample/slot2/|' kotlin-mypage-app-slot2/.env
   mkdir -p kotlin-mypage-app-slot2/var
   ```

3. slot 2 の core.db を作る。CLI の `.env` を slot 2 に向けるか、`CORE_DB_PATH` を渡して実行する

   ```sh
   cd kotlin-cli-app
   D="$HOME/Library/Application Support/kotlin-sample/slot2"
   mkdir -p "$D"
   CORE_DB_PATH="$D/core.db" apps/cli/build/install/core-cli/bin/core-cli db migrate
   CORE_DB_PATH="$D/core.db" apps/cli/build/install/core-cli/bin/core-cli seed all
   cd ..
   ```

4. worktree で api と web を起動する（手順の 6 と同じコマンド）
5. dashboard のスロットの画面で確かめる。slot の行にその worktree が並び、slot の見出しに「core.db 共有」と出れば、同じ slot のアプリが 1 つの core.db を見ている。分かれていれば警告が出るので、DB の画面で、直す `CORE_DB_PATH=…` の行をコピーして `.env` に書き、api を起動し直す

`LOCAL_SLOT` は 1〜5 の 1 文字だけです。それ以外の値では、api も web も理由を出して起動しません。

## うまくいかないとき

### `port is already allocated` で Caddy が起動しない（80・443 がぶつかる）

127.0.0.1 の 80 と 443 をほかの Caddy などが使っていると、`up -d` で `Bind for 127.0.0.1:80 failed: port is already allocated` が出て、caddy のコンテナは `Created` のまま起動しません（mailpit は起動します）。1025・8025 がぶつかると mailpit が起動しません。

```sh
lsof -nP -iTCP:443 -sTCP:LISTEN                   # 待ち受けているもの（Docker なら com.docker.backend）
docker ps --format '{{.Names}}\t{{.Ports}}'        # どのコンテナが 127.0.0.1:80・443 を公開しているか
brew services list                                 # brew の caddy・mailpit が started なら brew services stop で止める
```

ぶつかるものを止めてから `docker compose -f ops/compose.yaml up -d` をやり直します。

### マイグレーションが当たらない・api が起動しない

- **`db migrate` を忘れている**: mypage・admin の api は、core.db が無いときや、未適用のマイグレーションがあるときに起動しません。手順の 4 の `db migrate` を実行します
- **`var/` が無い**: mypage・admin の api は、mypage.db・admin.db のディレクトリが無いと起動しません。手順の 5 の `mkdir -p` を実行します
- **CLI が古い**: core を更新した後に `installDist` をやり直していないと、古い CLI が古いマイグレーションしか持たず、新しい版が当たりません。`kotlin-cli-app` で `./gradlew :apps:cli:installDist` をやり直してから `db migrate` を実行します
- **core.db のディレクトリが無い**: `db migrate` が終了コード 3 で終わるときは、`mkdir -p "$HOME/Library/Application Support/kotlin-sample/slot1"` でディレクトリを作ります
- **会員が admin に見えない**: アプリごとに別の core.db を見ています。各 api の起動のログの core.db のパスを見比べ、`.env` の `CORE_DB_PATH` をそろえます（値は引用符で囲まない）

### 証明書の警告が出る

- Safari と Chrome は、キーチェーンに CA を入れれば警告が出ません。手順の 2 の `security add-trusted-cert` をやり直します
- Firefox・Node・curl はキーチェーンを使いません。curl は `--cacert`、Node（Playwright など）は `NODE_EXTRA_CA_CERTS` にルート証明書を渡します。Firefox は設定で証明書を読み込むか、`security.enterprise_roots.enabled` を true にします

  ```sh
  CA="$HOME/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt"
  curl --cacert "$CA" https://local1.kotlin-dashboard.yamashita109.com/api/settings
  ```

- `~/Library/Application Support/kotlin-caddy` は消さないでください。消すと Caddy は起動せず、空で作り直すと新しい CA になって、キーチェーンへの登録がもう一度要ります

### ホスト名で開けない・502 になる

- 開けない: `ops/hosts.sh --check` で `/etc/hosts` を確かめ、違いがあれば `sudo ops/hosts.sh` を実行します
- 502: その slot のアプリ（api か web）が起動していません。dashboard のスロットの画面で、止まっているものを確かめます
