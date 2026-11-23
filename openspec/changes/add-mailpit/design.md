# Design

## Context

- 依頼は Asana「Kotlin sample プロジェクト」の 003.01（`/tmp/kotlin-host/mailpit-003-01.md`）。送り先を Mailpit にすることは上原が決めた。003.02 でメールを足し、003.03 で dashboard に組み込む
- 経緯: 最初の版（2026-11-23 承認、`/tmp/kotlin-host/approve-mailpit.md`）は、brew の Mailpit と `sudo caddy run` を端末で手で起動する形だった。Caddyfile と README まで実装した（c393ccd）。上原は手順のとおり、brew の mailpit・hosts の 1 行・Caddy の再起動・Mailpit の起動を手で済ませた。その後、上原が compose と hosts のスクリプトに広げると決めた（`/tmp/kotlin-host/compose-hosts.md`、同じ日）
- ADR 0007: アプリごとに 5 つの slot、ポートは api `8{アプリ}0N`・web `5{アプリ}0N`（mypage 1・admin 2・dashboard 3）。Caddy は dashboard の `ops/Caddyfile` が持ち、`127.0.0.1` だけで待ち受け、`tls internal` で https にする。アプリは Mac の `127.0.0.1` だけで待ち受ける
- 手元の状態（2026-11-23、読むだけで確かめた）:
  - Docker Desktop 4.98.0、`docker compose` v5.6.1。Docker Desktop は止まっている
  - `/etc/hosts` の 16〜31 行に、Kotlin 試作の 16 行が区間の印なしで並ぶ（15 個の slot と `mail.kotlin-dashboard.yamashita109.com`）
  - `/Library/Application Support/kotlin-caddy` は root の持ち物で `drwx--x--x`。`pki/authorities/local` の中は一般のユーザーでは一覧できない（鍵は 0600。root.crt だけ README の手順で `a+r`）
- 公式のドキュメントで確かめたこと（2026-11-23）:
  - **Docker Desktop**（docs.docker.com）
    - `host.docker.internal` は「ホストの内部の IP アドレスに解決される」名前で、「ホストで動くサービスに繋ぐ」ために使う。Docker Desktop では設定なしで引ける（`extra_hosts: host-gateway` が要るとは書かれていない）。**Mac の `127.0.0.1` だけで待ち受けるサービスに届くかは、ドキュメントに書かれていない**。tasks の最初に試す
    - ポートの公開は Docker Desktop の backend のプロセス（`com.docker.backend`）が Mac の側で待ち受ける。`-p 127.0.0.1:…` で公開のアドレスを絞れる
    - 4.97 から、1〜1024 のポートを、許可やパスワードなしで直接待ち受ける。既定では loopback のアドレスだけに届く（「Allow privileged port forwarding to external machines」を切ったまま）。4.98.0 は当たる
    - 共有されるディレクトリの既定は `/Users`・`/Volumes`・`/private`・`/tmp`・`/var/folders`。`/Library` は入っていない。bind mount したディレクトリは「元の権限を保つ」。コンテナの root は Mac の root ではない
    - compose の既定の project 名は、compose のファイルのあるディレクトリの名前。top-level の `name:` で決められる（`-p` と `COMPOSE_PROJECT_NAME` が優先）
  - **Caddy**（caddyserver.com・Docker Hub の `caddy`）
    - 公式のイメージの `2.11.9-alpine` がある（手元の brew の Caddy と同じ v2.11.9）。Caddyfile は `/etc/caddy/Caddyfile`、データは `/data`（内部 CA のルート証明書は `/data/caddy/pki/authorities/local/root.crt`）、`/config` も残す
    - Caddyfile の書き換えは `docker compose exec -w /etc/caddy caddy caddy reload` で読み直す。ディレクトリごと mount する例になっている
    - `default_bind` を省くと全てのアドレスで待ち受ける。`skip_install_trust` は CA をシステムの信頼の一覧に入れようとしない
    - `reverse_proxy` は `Host` を含む届いたヘッダーをそのまま渡す（`X-Forwarded-*` の 3 つを除く）。v2.11.0 から、`Host` を書き換えるのは `https://` の中継先のときだけ
    - Caddy は HTTP/3 を既定で有効にする（UDP の 443 を公開するときの例がある）
    - 内部 CA をコンテナの外の Mac で信頼させる例: `docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt …` と `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain …`
  - **Mailpit**（mailpit.axllent.org・Docker Hub の `axllent/mailpit`）
    - 公式のイメージは `axllent/mailpit`。`v1.34.0` のタグがある。引数は `MP_*` の環境変数でも渡せる。ドキュメントの compose の例は `/data` を mount し、`MP_DATABASE: /data/mailpit.db`
    - 既定の待ち受けは Web `0.0.0.0:8025`（`MP_UI_BIND_ADDR`）、SMTP `0.0.0.0:1025`（`MP_SMTP_BIND_ADDR`）。POP3 は資格情報が無ければ動かない
    - SMTP は既定で認証も暗号化も無し
    - 保存は SQLite。`MP_DATABASE` を指せば起動し直しても残る。`MP_MAX_MESSAGES`（既定 500）を超えた古いものから消す
    - 外への通信: 版の確かめ（`MP_DISABLE_VERSION_CHECK`）、SMTP の接続元の逆引き（`MP_SMTP_DISABLE_RDNS`）、メールの中の外の CSS とフォント（`MP_BLOCK_REMOTE_CSS_AND_FONTS`）、画面で押したときの Link check・HTML check・Screenshot。relay・forward・webhook・SpamAssassin・Rspamd は設定しなければ動かない
    - タグは `X-Tags`（カンマ区切り）と plus addressing で付く。`MP_TAGS_DISABLE=plus-addresses` で plus addressing を止められる。タグの文字は英数字・`-`・`.`・空白・`_`・`@`
    - `MP_ALLOWED_HOSTS`（v1.31.1 から）: カンマ区切りの `Host` の一覧。一覧の外は API と WebSocket で 403。`localhost`・`127.0.0.1`・`::1` と IP アドレスの `Host` は常に許す
    - 画面は WebSocket（`/api/events`）で新着を受ける。v1.29.0 から、`Origin` が接続先のホスト名と合わない要求を断るので、逆プロキシは `Host` をそのまま渡す
    - API: `GET /api/v1/messages`・`GET /api/v1/search?query=…`・`DELETE /api/v1/messages`・`POST /api/v1/send`。`mailpit sendmail -S {宛先} -f {送り元}` もある
- **まだ確かめていないこと**（実装の最初に試す）: `host.docker.internal` から Mac の `127.0.0.1` だけの待ち受けに届くか。コンテナから `/Library/Application Support/kotlin-caddy` の root の 0600 の鍵を読めるか。compose の bind mount の相対パスが compose のファイルのディレクトリから解かれるか（`docker compose config` で確かめる）

## Goals / Non-Goals

**Goals:**

- `docker compose -f ops/compose.yaml up -d` の 1 つで、Caddy と Mailpit が起動し、3 アプリ × 5 slot と Mailpit の画面が今と同じ https のホスト名で開ける
- Mac の外から届かず、外へも通信しない（公開は `127.0.0.1` だけ）
- `/etc/hosts` を、`ops/Caddyfile` と同じホスト名の一覧に、`sudo ops/hosts.sh` の 1 回でそろえられる。合っているかは sudo なしで確かめられる
- キーチェーンに入れた今の CA を使い続ける

**Non-Goals:**

- アプリ（api・web）をコンテナで動かすこと。アプリは今のまま Mac の上で、`127.0.0.1` だけで待ち受ける
- アプリの送信の実装（003.02）、dashboard への Mailpit の組み込み（003.03）
- dashboard の画面からのコンテナの起動と停止（ADR 0007 の決めごとと同じく、しない）
- 外への中継（relay・forward）
- Docker Desktop 以外（colima・OrbStack など）での動き

## Decisions

### 1. compose（`ops/compose.yaml`）

```yaml
# Kotlin 試作の手元の入口（Caddy）とメール（Mailpit）。dashboard の主の worktree の根で docker compose -f ops/compose.yaml up -d
# どの worktree から起動しても同じコンテナを指すように、project 名を固定する
name: kotlin-local

services:
  caddy:
    image: caddy:2.11.9-alpine
    restart: unless-stopped
    ports:
      - "127.0.0.1:80:80"
      - "127.0.0.1:443:443"
    volumes:
      - ./:/etc/caddy:ro
      - "${HOME}/Library/Application Support/kotlin-caddy:/data/caddy"
      - caddy-config:/config
    depends_on:
      - mailpit

  mailpit:
    image: axllent/mailpit:v1.34.0
    restart: unless-stopped
    ports:
      - "127.0.0.1:1025:1025"
      - "127.0.0.1:8025:8025"
    volumes:
      - ../var/mailpit:/data
    environment:
      MP_UI_BIND_ADDR: 0.0.0.0:8025
      MP_SMTP_BIND_ADDR: 0.0.0.0:1025
      MP_DATABASE: /data/mailpit.db
      MP_MAX_MESSAGES: 500
      MP_LABEL: kotlin-local
      MP_ALLOWED_HOSTS: mail.kotlin-dashboard.yamashita109.com
      MP_TAGS_DISABLE: plus-addresses
      MP_DISABLE_VERSION_CHECK: "true"
      MP_SMTP_DISABLE_RDNS: "true"
      MP_BLOCK_REMOTE_CSS_AND_FONTS: "true"

volumes:
  caddy-config:
```

- **版の固定**: `caddy:2.11.9-alpine`・`axllent/mailpit:v1.34.0`（どちらも公式のイメージで、Docker Hub にタグがあることを確かめた）。上げるときは、この行を直す。代わりに考えたもの: digest（`@sha256:…`）まで固定する（同じタグの作り直しまで防げるが、読んで版がわからない。試作なのでタグにする）
- **公開は `127.0.0.1` だけ**: ポートは全て `127.0.0.1:` を付けて公開する。コンテナの中では全てのアドレスで待ち受ける（そうしないと、公開したポートからコンテナに届かない）。Mac の外から届かないことは、公開のアドレスで守る。Docker Desktop 4.97 からは 1024 未満のポートもパスワードなしで公開でき、既定で loopback だけに届く
- **Mailpit の待ち受け**: `MP_UI_BIND_ADDR`・`MP_SMTP_BIND_ADDR` を `0.0.0.0` にする（コンテナの中なので）。brew の版の README の 10 個の引数は、全て `MP_*` に移す。`--listen`・`--smtp` の 2 つが `0.0.0.0` になる以外は同じ値
- **Mailpit の `MP_ALLOWED_HOSTS`**: Caddy 越しの `Host` は `mail.kotlin-dashboard.yamashita109.com`。公開のポートでの直接の接続（`127.0.0.1:8025`・`localhost:8025`）は Mailpit が常に許す。Caddy からの要求の `Host` は Caddy がそのまま渡すので、`mailpit:8025` にはならない
- **保存**: `../var/mailpit` を `/data` に bind mount する（compose のファイルは `ops/` にあるので、`..` がリポジトリの根）。`var/` は `.gitignore` の `/var/` で git に入らない。`docker compose config` で、絶対パスに解かれた先が主の worktree の `var/mailpit` になることを確かめる
- **project 名を `kotlin-local` に固定する**: 既定の project 名はディレクトリの名前（`ops`）なので、どの worktree から起動しても同じ名前になるが、意図が読めない。`name:` で明示する。別の worktree から `up` すると、その worktree の `ops/` と `var/mailpit` を mount し直して作り直す。README に、主の worktree の根で起動することを書く
- **`restart: unless-stopped`**: Docker Desktop を起動し直したら戻る。`docker compose stop`・`down` したものは戻らない
- **Caddyfile の mount**: `ops/` を `/etc/caddy` に読み取り専用で mount する。Caddy のドキュメントの例と同じく、ディレクトリで mount する（ファイルだけを mount すると、エディタが置き換えたときに古い中身が見えたままになる）。`/etc/caddy` には `compose.yaml`・`hosts.sh` も見えるが、読み取り専用で、秘密は無い
- **起動・停止・ログ**（README に書く。主の worktree の根で）:
  - 起動: `docker compose -f ops/compose.yaml up -d`
  - 状態: `docker compose -f ops/compose.yaml ps`
  - ログ: `docker compose -f ops/compose.yaml logs -f caddy`（`mailpit` も同じ）
  - Caddyfile を直した後: `docker compose -f ops/compose.yaml exec -w /etc/caddy caddy caddy reload`
  - 確かめ: `docker compose -f ops/compose.yaml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile`
  - 停止: `docker compose -f ops/compose.yaml stop`（消すときは `down`。保存は `var/mailpit` と CA の bind mount に残る）

### 2. Caddyfile の見直し

```caddyfile
# Kotlin 試作の 3 つのアプリ × 5 つの slot と、共有の Mailpit の入口（ADR 0007）。ops/compose.yaml のコンテナで動く
{
	# コンテナの外の Mac のキーチェーンには入れられないので、登録は README の手順で行う
	skip_install_trust
	storage file_system /data/caddy
	# UDP の 443 は公開しないので、HTTP/3 を広告しない
	servers {
		protocols h1 h2
	}
}

(slot) {
	tls internal
	handle /api/* {
		reverse_proxy host.docker.internal:{args[0]}
	}
	handle {
		reverse_proxy host.docker.internal:{args[1]}
	}
}

local1.kotlin-mypage.yamashita109.com {
	import slot 8101 5101
}
# … 15 個（今のまま）

mail.kotlin-dashboard.yamashita109.com {
	tls internal
	reverse_proxy mailpit:8025
}
```

- **`default_bind 127.0.0.1` を外す**: コンテナの中で `127.0.0.1` に限ると、公開したポートから届かない。Mac の外から届かないことは compose の公開のアドレスで守る
- **空の `http://` の区画を外す**: `default_bind` を http の転送の待ち受けにも当てるためのものだったので、要らなくなる。http から https への転送は Caddy の自動の転送のまま（公開の `127.0.0.1:80` が要る）
- **中継先**: アプリへは `host.docker.internal:{ポート}`、Mailpit へは `mailpit:8025`（compose の既定のネットワークでサービス名が引ける）。`Host` はどちらも届いたまま渡る（中継先が http なので、v2.11 でも書き換えない）。アプリの Host の確かめ（自分の slot のホスト名）と Mailpit の `MP_ALLOWED_HOSTS` は今のまま通る
- **`storage file_system /data/caddy`**: 今の固定の場所（`/Library/Application Support/kotlin-caddy`）の代わりに、コンテナの中の場所を明示する。そこに `~/Library/Application Support/kotlin-caddy` を mount する（3）
- **`skip_install_trust`**: 残す（コンテナの中で信頼の一覧に入れても意味が無い）。`admin` は既定（コンテナの中の `localhost:2019`）のまま。`caddy reload` が使う。Mac の 2019 番は公開しない（`caddy trust` は使わなくなる）
- **HTTP/3**: `servers { protocols h1 h2 }` で止める（上原の決定）。UDP の 443 は公開しない。UDP の 443 を公開しないまま HTTP/3 を広告すると、ブラウザが UDP を試してから戻るため。この Caddy の書き方は、実装のときに `caddy adapt` で確かめる
- **アプリへの中継が届くか**: `host.docker.internal` は「ホストの内部の IP アドレス」に解決されるとあり、Mac の `127.0.0.1` だけの待ち受けに届くかはドキュメントに無い。tasks の最初に、Mac の `127.0.0.1` だけで待ち受ける試しのサーバーに、コンテナから `host.docker.internal` で繋いで確かめる。届かなければ、そこで止めて報告する（7 の「届かないとき」）

### 3. Caddy の CA

今の CA（`/Library/Application Support/kotlin-caddy`）は、キーチェーンに `sudo caddy trust` で入れてある。これを使い続ければ、キーチェーンの登録をやり直さずに済み、ブラウザも今のまま開ける。

| | A. 今の場所をそのまま mount（第一の案） | B. 1 回だけ一般のユーザーの持ち物の場所に写して mount（A が駄目なときの推奨） | C. 新しい CA を作り、キーチェーンに入れ直す |
|---|---|---|---|
| compose の volume | `"/Library/Application Support/kotlin-caddy:/data/caddy"` | `"${HOME}/Library/Application Support/kotlin-caddy:/data/caddy"` | 同じく `${HOME}/…`（中は空から） |
| キーチェーン | そのまま | そのまま（同じ CA） | `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain {root.crt}`。古い CA は `security delete-certificate` で外す |
| sudo | 要らない（見込み） | 写すときに 1 回 | キーチェーンに入れるときに 1 回 |
| 見込み | **通らない見込み**。`/Library` は Docker Desktop の既定の共有に無く、設定で足す必要がある。足しても、bind mount は元の権限を保ち、鍵（root の 0600）と証明書の保存先（root の 0700）は一般のユーザーでは読み書きできない。Docker Desktop の共有は一般のユーザーの権限で動くので、コンテナの root でも読めない見込み（ドキュメントは「元の権限を保つ」までで、この組み合わせは書いていない） | 通る見込み。`/Users` の下は既定の共有で、一般のユーザーの持ち物 | 通る |
| ルート証明書のパス | 今のまま | `~/Library/Application Support/kotlin-caddy/pki/authorities/local/root.crt` | 同じ |

- **B に決まった**（上原、A は試さない）。写すコマンド（上原が 1 回だけ実行する。README にも書く）:

  ```sh
  D="$HOME/Library/Application Support/kotlin-caddy"
  sudo cp -Rp "/Library/Application Support/kotlin-caddy" "$D"
  sudo chown -R "$(id -u):$(id -g)" "$D"
  chmod 700 "$D"
  ```

- B の後の古い場所は消さない（戻すときのため）。B では鍵が一般のユーザーで読めるようになる。今の spec の「CA の鍵は一般のユーザーが読めてはならない」は、sudo で動く Caddy のためのものだった。B の場所は自分の HOME の下で 0700 にし、ほかのユーザーからは読めないことに置き換える
- `/config`（Caddy の自動の保存）は名前つきの volume にする（持ち出すものが無い）

### 4. hosts のスクリプト（`ops/hosts.sh`）

- **ホスト名の一覧の出どころ**: `ops/Caddyfile` のサイトのアドレスから作る（上原の決定）。行の頭から `{ホスト名} {` の形で、`.yamashita109.com` で終わるものを拾う（今は 16 個）。Caddyfile が一覧の唯一の出どころになり、足したサイトが hosts から漏れない。代わりの案: 一覧のファイル（`ops/hostnames.txt`）を置き、Caddyfile と hosts の両方をそこから作る（Caddyfile を生成物にする仕組みが要り、snippet の引数のポートも一覧に持つことになる。重い）
- **区間の形**:

  ```
  # BEGIN kotlin-local
  # ops/hosts.sh が書く。手で直さない（kotlin-dashboard-app）
  127.0.0.1 local1.kotlin-mypage.yamashita109.com
  …
  127.0.0.1 mail.kotlin-dashboard.yamashita109.com
  # END kotlin-local
  ```

  行の順は Caddyfile の順。区間が無いときはファイルの最後に足す
- **使い方**:
  - `sudo ops/hosts.sh`: 区間を書き直す。中身が同じなら書かずに「変わりなし」で 0 で終わる（バックアップも作らない）。2 回目は何も変わらない
  - `ops/hosts.sh --check`: 書かずに見るだけ。区間があり、中身が一覧と同じで、区間の外に一覧のホスト名の行が無ければ 0。そうでなければ、違いを出して 1。sudo は要らない（`/etc/hosts` は誰でも読める）
  - 書けないとき（sudo なし）は、「sudo ops/hosts.sh で実行してください」を出して 1
  - `HOSTS_FILE` の環境変数で、`/etc/hosts` の代わりのファイルを指せる（テストのため）
- **区間の外は変えない**。ただし、区間の外にある、一覧のホスト名を `127.0.0.1` に向ける行は、区間に移す（推奨。上原の指示の推奨のとおり）。移す行は、書く前に「区間に移す行」として全て表示する。今の `/etc/hosts` の 16〜31 行がこれに当たる。すぐ上の `# Kotlin 試作（ADR 0007）` の見出しの行（README の手順で足したもの）は、その文字のとおりの行だけ一緒に消す。一覧に無い `kotlin-` を含む行は動かさず、警告だけ出す
- **バックアップ**: 書く前に、元のファイルを `{元のファイル}.kotlin-local.{YYYYmmdd-HHMMSS}.bak` に写す（`/etc/hosts.kotlin-local.20261123-120000.bak`）。書くときは一時ファイルに作ってから、元のファイルに中身を流し込む（`mv` で置き換えず、元のファイルの持ち主と権限を保つ）
- **壊れた区間**: `BEGIN` が 2 つ以上、`END` が無い、`END` が先、`BEGIN` が無いのに `END` がある、のどれかなら、何も書かずに、行の番号と理由を出して 2 で終わる。直し方を推測しない
- **DNS の cache**: 書いた後に macOS の名前の cache を消すか（`dscacheutil -flushcache` など）は、Apple の文書で確かめてから決める。要らなければ入れない
- **言葉と道具**: `/bin/sh` と macOS の標準の `awk`・`grep` だけで書く（brew の道具に頼らない。sudo で PATH が変わっても動くように）
- **テスト**（`ops/hosts_test.sh`）: 一時ディレクトリのファイルを `HOSTS_FILE` に渡し、次を確かめる。`/etc/hosts` には触れない
  - 区間が無い → 最後に区間が足され、元の行は残る
  - 区間がある（古い中身）→ 区間だけが新しくなり、前後の行は残る
  - 区間が壊れている（4 つの形）→ 2 で終わり、ファイルは変わらない
  - 区間の外に一覧の行と見出しがある → 表示されて区間に移り、ほかの行（`localhost` など）は残る。一覧に無い `kotlin-` の行は残り、警告が出る
  - 2 回目 → 「変わりなし」で、ファイルもバックアップも増えない
  - `--check` → 合うときは 0、違うときは 1、どちらもファイルは変わらない
  - 書いたときだけバックアップができ、中身は書く前のもの
  - 一覧が Caddyfile の 16 個と同じ
  - README の「テスト」に `sh ops/hosts_test.sh` を足す

### 5. dashboard の slot の画面

- `GET /api/slots` とヘッダーは、`127.0.0.1:443` に TCP で繋げるかで Caddy の待ち受けを見ている（`dashboard-slots`・`dashboard-screens`）。compose では、Mac の `127.0.0.1:443` は Docker Desktop の `com.docker.backend` が待ち受ける。コンテナが動いている間は繋がり、`stop`・`down` した後や Docker Desktop が止まっているときは繋がらない。見え方は今と同じで、api と画面は変えない
- 違い: `lsof` で見ると、待ち受けているのは `caddy` ではなく `com.docker.backend` になる。また、コンテナは動いているが中の Caddy が設定の誤りで起動し直しを繰り返している、という間にも、TCP は繋がって「待ち受け中」に見えうる（Docker Desktop の転送が先に受けるため。実装のときに確かめる）。https で応答を見る確かめは 003.03 で考える。README の `lsof` の説明を直す

### 6. Mailpit の決まり（前の版から変えないもの）

- 1 つを共有し、`X-Tags: {アプリ}, slot-{N}` で見分ける。アプリは `mypage`・`admin`・`dashboard`、N は `LOCAL_SLOT`。plus addressing からはタグを付けない
- SMTP の認証と TLS は使わない（公開は `127.0.0.1` だけ、中身は架空の試しのメールだけ）
- 保存は主の worktree の `var/mailpit/mailpit.db`、上限 500 件
- アプリの側の設定の案（003.02）: `SMTP_HOST=127.0.0.1`・`SMTP_PORT=1025`・`MAIL_FROM=no-reply@{アプリ}.example.com`。アプリは Mac の上で動くので、公開の `127.0.0.1:1025` に送る。`X-Tags` はアプリが `LOCAL_SLOT` から作る
- 確かめ方: `mailpit sendmail` は brew の mailpit が無くなるので、`docker compose -f ops/compose.yaml exec mailpit /mailpit sendmail -S 127.0.0.1:1025 …`（コンテナの中の mailpit）か、`curl` の `POST /api/v1/send` で送る。宛先と送り元は `example.com`

### 7. 移り方（README に書く）

1. 古いものを止める: `sudo caddy run` の端末で Ctrl-C、brew の Mailpit の端末で Ctrl-C。`brew services list` に caddy・mailpit があれば `brew services stop`。brew の mailpit・caddy は消さなくてよい（消すなら `brew uninstall mailpit`）
2. CA を写す（3 の B、1 回だけ、sudo）
3. Docker Desktop を起動し、主の worktree の根で `docker compose -f ops/compose.yaml up -d`
4. `sudo ops/hosts.sh`（今の 16 行を区間に移す）。`ops/hosts.sh --check` が 0
5. アプリを起動して、`https://local1.kotlin-dashboard.yamashita109.com/` と `https://mail.kotlin-dashboard.yamashita109.com/` を開く

- **届かないとき**（`host.docker.internal` から Mac の `127.0.0.1` に届かない）: 代わりの案は (a) Caddy だけ今のまま Mac の上で `sudo caddy run` にし、Mailpit だけを compose にする（Caddy から Mailpit へは `127.0.0.1:8025`）、(b) アプリを `0.0.0.0` で待ち受けさせる（ADR 0007 と食い違い、LAN から届くので採らない）。そのときは (a) を推奨として報告する

### 8. 実装で design から変えたこと（2026-11-23）

- CA の bind mount は長い書き方にし、`bind.create_host_path: false` を付けた。短い書き方では、元の場所が無いと Docker が空のディレクトリを作り、写し忘れたときに Caddy が新しい CA を黙って作るため。場所が無ければ `up` が止まる
- 試しのメールの SMTP は、コンテナの中の `mailpit sendmail` ではなく、Mac の上の `curl --url smtp://127.0.0.1:1025` で送る。アプリと同じ経路（Mac の 127.0.0.1 から公開のポート）を確かめるため
- `ops/hosts.sh --list` を足した（Caddyfile から拾ったホスト名を出す）。テストで一覧の数と順を確かめるため。知らない引数は 64 で終わる
- hosts の区間の中に、2 行目の見出し（`# ops/hosts.sh が書く。手で直さない（kotlin-dashboard-app）`）を置いた
- 区間の外の行を区間に移すのは、`127.0.0.1` に向け、名前が全て一覧にある行だけ。名前の一部だけが一覧にある行は動かさない（`kotlin-` を含めば警告）
- DNS の cache を消す処理は入れていない（Apple の文書を確かめていない）。上原の確かめで、書き直した後に名前が引けるかを見る

## Risks / Trade-offs

- [`host.docker.internal` から Mac の `127.0.0.1` に届かない] → tasks の最初に試し、届かなければ止めて報告する（7 の「届かないとき」）
- [写した CA の場所を消すと、コンテナが新しい CA を作り、証明書の警告が出る] → README に、その場所を消さないことを書く。消したときは 3 の C の手順でキーチェーンに入れ直す
- [Docker Desktop を止めると、Caddy と Mailpit が止まり、全てのホスト名が開けなくなる] → README に書く。dashboard の画面でも Caddy が待ち受けていないと出る
- [別の worktree から `up` すると、その worktree の mount で作り直される] → README に、主の worktree の根で動かすことを書く。project 名を固定しているので、2 つ並んで動くことは無い
- [1025・8025・80・443 がほかのもの（brew の Caddy・Mailpit、ほかの compose）とぶつかる] → README に、古いものを止める手順を書く。ぶつかると `up` がポートの誤りで止まる
- [hosts のスクリプトが `/etc/hosts` を壊す] → 書く前のバックアップ、壊れた区間では書かない、一時ファイルで作ってから流し込む、テスト
- [Caddyfile のサイトの書き方を変えると、一覧の拾い方が合わなくなる] → テストで 16 個を確かめる。数が変わったらテストを直す
- [Link check・HTML check・Screenshot を画面で押すと、メールの中の URL へ通信する] → 試しのメールの URL は `example.com` だけにする。README に書く
- [ADR 0007 と食い違う（Caddy の起動のしかた、`caddy trust`、hosts を手で編集）] → meta で ADR 0008 を作り、ADR 0007 のその部分を置き換える（上原）

## Migration Plan

1. この change を入れる（`ops/compose.yaml`・`ops/Caddyfile`・`ops/hosts.sh`・`ops/hosts_test.sh`・README・`docs/kotlin-demo.md`）
2. 上原が、design の 7 の 1〜5 を行う
3. 戻すときは、`docker compose -f ops/compose.yaml down`、この change の commit を戻し、`sudo caddy run` に戻す。hosts の区間はそのままでも名前は同じなので動く。CA の写し（B）は残しておいてよい

## 決まったこと

2026-11-23（最初の版、上原）:

1. Mailpit は 1 つだけ動かし、全ての slot とアプリで共有する。slot とアプリは `X-Tags`（例: `mypage, slot-1`）で見分ける
2. ホスト名は `mail.kotlin-dashboard.yamashita109.com`
3. 保存する。dashboard の主の worktree の `var/mailpit/mailpit.db`、上限 500 件。git に入れない
4. ポートは既定の 1025（SMTP）と 8025（Web）

2026-11-23（広げる、上原）:

5. Caddy と Mailpit を docker compose（Docker Desktop）で動かす
6. `/etc/hosts` は、スクリプトが `# BEGIN kotlin-local`〜`# END kotlin-local` の区間だけを書き直す

2026-11-23（compose と hosts の細かいところ、上原。`/tmp/kotlin-host/approve-compose-hosts.md`）:

7. CA は B。A は試さない。上原が 1 回だけ sudo で `~/Library/Application Support/kotlin-caddy` に写し、持ち主を上原にして mount する。キーチェーンの登録はやり直さない
8. ホスト名の一覧は `ops/Caddyfile` のサイトのアドレスから拾う
9. HTTP/3 は止める（`servers { protocols h1 h2 }`）。UDP の 443 は公開しない
10. ADR は meta で新しい ADR 0008 を作る（ADR 0007 の Caddy の起動と hosts の部分を置き換える）。この change では ADR に触れない
11. Docker Desktop が要る確かめは上原が行う。archive はその後
