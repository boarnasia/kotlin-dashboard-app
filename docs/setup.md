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

このコマンドは既存の CA を消しません。以前の CA が `/Library/Application Support/kotlin-caddy` にある場合は、先に [README の CA 移行手順](../README.md#初めて使うとき1-回だけ)でコピーしてください。compose は dashboard の主の worktree で実行します。

```sh
cd kotlin-dashboard-app
mkdir -p -m 700 "$HOME/Library/Application Support/kotlin-caddy"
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
cp -n .env.example .env
mkdir -p "$HOME/Library/Application Support/kotlin-sample/slot1"
apps/cli/build/install/core-cli/bin/core-cli db migrate
apps/cli/build/install/core-cli/bin/core-cli seed all
apps/cli/build/install/core-cli/bin/core-cli db status
cd ..
```

`cp -n` は既存の `.env` を上書きしません。既存の設定がある場合は、実行前に `CORE_DB_PATH` が slot 1 の共有 DB を指すことを確認してください。環境変数の `CORE_DB_PATH` がある場合は、そちらが優先されます。CLI はカレントディレクトリの `.env` を読むので、`kotlin-cli-app` の中で実行します。`seed all` は、データがすでにあれば何も入れずに終了コード 4 で終わります。

### 5. 3 つのアプリの `.env` を作る

初回は `.env.example` を写すと slot 1 の共有の core.db を指します。`cp -n` は既存の `.env` を上書きしません。既存環境では `LOCAL_SLOT=1` と `CORE_DB_PATH` が slot 1 を指すことを確認してください（CLI は `CORE_DB_PATH` のみ）。mypage と admin は、アプリごとの DB（mypage.db・admin.db）を `var/` に置きます。

```sh
for r in mypage admin dashboard; do cp -n "kotlin-$r-app/.env.example" "kotlin-$r-app/.env"; done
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

通常は Cookie に Secure を付ける設定のため、上の https の URL を使ってください。直接の http ではブラウザによってログインできない場合があります。Caddy を通さずに、`http://127.0.0.1:5101/`（mypage）・`http://127.0.0.1:5201/`（admin）・`http://127.0.0.1:5301/`（dashboard）・`http://127.0.0.1:8025/`（Mailpit）でも開けます。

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

以下は「並べたフォルダ」で実行します。core と CLI は主のリポジトリを共有し、3 アプリの worktree をその隣に作ります。既存の slot 1 の `.env` は書き換えません。`portfolio-slot2` ブランチと `*-slot2` ディレクトリが無い初回の例です。

1. 3 アプリの worktree を同じ階層に作り、slot 2 の `.env` を用意する

   ```sh
   for r in mypage admin dashboard; do
     git -C "kotlin-$r-app" worktree add -b portfolio-slot2 "../kotlin-$r-app-slot2" HEAD || break
     cp -n "kotlin-$r-app-slot2/.env.example" "kotlin-$r-app-slot2/.env"
     sed -i '' -e 's/^LOCAL_SLOT=.*/LOCAL_SLOT=2/' -e 's|kotlin-sample/slot1/|kotlin-sample/slot2/|' "kotlin-$r-app-slot2/.env"
   done
   mkdir -p kotlin-mypage-app-slot2/var kotlin-admin-app-slot2/var
   ```

   `../kotlin-core-app`（Gradle）と `../kotlin-cli-app`（dashboard の CLI・seed）の相対パスが、主のリポジトリを指す配置です。`kotlin-mypage-app-wt/slot2` のようにもう 1 段深く作ると、このままでは参照できません。現状の dashboard の「作るコマンドをコピー」はその深い配置を生成し、`CORE_DB_PATH` も slot 1 のままなので、ここでは上の手順を使います。

2. CLI を slot 2 の DB に向けて、マイグレーションと seed を実行する

   ```sh
   (
     cd kotlin-cli-app || exit
     export LOCAL_SLOT=2
     export CORE_DB_PATH="$HOME/Library/Application Support/kotlin-sample/slot2/core.db"
     mkdir -p "$(dirname "$CORE_DB_PATH")"
     apps/cli/build/install/core-cli/bin/core-cli db migrate &&
       apps/cli/build/install/core-cli/bin/core-cli seed all
   )
   ```

   CLI 自体は `LOCAL_SLOT` を使いません。CLI の対象は `CORE_DB_PATH` でそろえます。このサブシェル内だけ環境変数を上書きするので、CLI の `.env` と呼び出し元の端末は slot 1 のままです。後から slot 2 に CLI を実行するときも同じ `CORE_DB_PATH` を渡してください。

3. 手順 6 のディレクトリ名を `kotlin-{アプリ}-app-slot2` に置き換え、6 つの端末で api と web を起動する。新しい worktree の web では最初に `npm install` を実行する。Caddy と Mailpit は主の dashboard の compose を共用するので、worktree 側では起動しない
4. dashboard のスロットの画面で確かめる。slot 2 の行に 3 アプリの worktree が並び、slot の見出しに「core.db 共有」と出ること、DB の画面でパスが `slot2/core.db` であることを確かめる。全アプリが誤って slot 1 を指す場合も「共有」と表示されるので、共有の表示だけでは判断しない。違っていれば `.env` の `CORE_DB_PATH` をそろえて api を起動し直す

プロセスの環境変数は `.env` より優先されます。起動用の端末で別の `LOCAL_SLOT`・`CORE_DB_PATH` を export していないことも確かめてください。dashboard は他の worktree の `.env` を読むため、プロセスだけの上書きは一覧に反映できません。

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
