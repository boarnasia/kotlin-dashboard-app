# Design

## 決めたこと

1. ログは `DashboardSettingsProvider` が設定を作った直後に出す。設定を読むのはここだけなので、ログのパスと CLI に渡すパスが食い違わない。パスは `DashboardSettings.resolve` が返す絶対パス（`~/` を展開し、相対パスはリポジトリの根から解決したもの）。ファイルがまだ無ければそのことも同じ行に書く（共有のディレクトリを作り忘れたときに気づける）。
2. パスに個人情報は無いので、そのまま出す（上原の決定）。
3. `.env` は Java の properties として読むので、値の中の空白はそのまま残り、引用符を書くと引用符までパスの一部になる。`~/` は `DashboardSettings.resolve` が展開する。このため `.env.example` の既定の行は `CORE_DB_PATH=~/Library/Application Support/kotlin-sample/slot1/core.db` にでき、`<you>` の置き換えが要らない。テストで、空白を含む `~/` のパスが期待どおりに解決されることを確かめる。
4. ほかの worktree（mypage・admin）の `.env` も同じ読み方（`WorktreeEnv.read` と `DashboardSettings.resolve`）なので、そちらに `~/` の共有のパスが書かれていても DB の一覧で正しく解決される。

## 危ういこと

- 同じ slot の mypage・admin・dashboard が同じ core.db を指すので、DB の一覧に同じファイルが 3 行出る。今は直さない。
- CLI の画面の「対象のアプリの api が起動中なら警告」は、選んだ行のアプリしか見ないので、共有の core.db を dashboard の行で選ぶと、同じファイルを開いている mypage の api が起動中でも警告が出ない。今は直さない。
