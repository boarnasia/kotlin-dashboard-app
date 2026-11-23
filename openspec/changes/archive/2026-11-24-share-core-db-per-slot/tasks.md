# Tasks

## 1. 起動のログ（dashboard-settings）

- [x] 1.1 `DotEnvTest` に、空白を含む `~/` の `CORE_DB_PATH` が絶対パスに解決され、そのパスが起動のログに出るテストと、未設定のときのテストを足す
- [x] 1.2 `DashboardSettingsProvider` で、設定を作った直後に core.db のパスを INFO で 1 行出す

## 2. 文書

- [x] 2.1 `.env.example` の `CORE_DB_PATH` を slot 1 の共有の core.db にし、共有の意味・書かないときの振る舞い・slot ごとに変えること・引用符で囲まないことを書く
- [x] 2.2 README の「動かす」の手順と core.db の説明を、共有の core.db に合わせる

## 3. 確かめる

- [x] 3.1 `./gradlew test` が通る
- [x] 3.2 `openspec validate --all --strict` が通る

2026-11-24 の確かめ: `./gradlew test` で dashboard-api の 74 件が通り（失敗 0）、`openspec validate --all --strict` が 11 件とも通った。空白を含む `~/` のパスを引用符なしで `.env` に書くと、ホームから始まる絶対パスに解決されることを `DotEnvTest` で確かめた。api と web は起動していない。
