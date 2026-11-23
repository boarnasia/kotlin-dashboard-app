## ADDED Requirements

### Requirement: Mailpit の画面のホスト名を受ける
ops/Caddyfile は、mail.kotlin-dashboard.yamashita109.com を受け、127.0.0.1:8025 の Mailpit に中継しなければならない（MUST）。Host ヘッダーは届いたまま渡し、WebSocket の接続（Mailpit の画面の新着の通知）も中継しなければならない（MUST）。証明書・待ち受けるアドレス・http から https への転送は、ほかのホスト名と同じ決まりに従う。Mailpit が起動していないときは 502 を返す。

#### Scenario: 画面を開く
- **WHEN** Mailpit を起動して https://mail.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 127.0.0.1:8025 の Mailpit の画面が返る

#### Scenario: 新着が画面に出る
- **WHEN** その画面を開いたまま、127.0.0.1:1025 へ試しのメールを送る
- **THEN** 再読み込みせずに、そのメールが一覧に出る

#### Scenario: Mailpit を起動していない
- **WHEN** Mailpit を起動せずに https://mail.kotlin-dashboard.yamashita109.com/ を開く
- **THEN** 502 が返る
