import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { App } from '../App'
import { ownCoreView, slotsView, wt } from '../test/fixtures'
import { DbTab } from './DbTab'
import { fakeApi } from '../test/fakeApi'

const staffCols = [
  { name: 'id', type: 'INTEGER', masked: false },
  { name: 'email', type: 'TEXT', masked: false },
  { name: 'password_hash', type: 'TEXT', masked: true },
]
const tables = (id: string, app: string, kind: string, names: string[], source = 'env') => ({
  body: {
    id, app, kind, slot: 1, branch: 'main', path: `/demo/repos/kotlin-${app}-app/var/${kind}.db`, source,
    file: { sizeBytes: 4096, modifiedAt: '2026-11-22T05:02:11.000Z' },
    items: names.map((name) => ({ name, rowCount: name === 'staff' ? 150 : 3, columns: [] })),
  },
})
const staffRows = (offset: number, extra: Record<string, unknown> = {}) => ({
  body: {
    table: 'staff', columns: staffCols, total: 150, limit: 100, offset, sort: { column: null, order: 'asc' },
    rows: [
      [String(115575700000000000 + offset), `s${offset}@example.com`, null],
      ['2', 'b@example.com', null],
    ],
    ...extra,
  },
})
const routes = {
  'GET /api/slots': () => Promise.resolve({ body: ownCoreView() }),
  'GET /api/db/sources/d1-core/tables': tables('d1-core', 'dashboard', 'core', ['member', 'order_line', 'orders', 'staff']),
  'GET /api/db/sources/d1-core/tables/member/rows': { body: { table: 'member', columns: staffCols.slice(0, 2), total: 0, limit: 100, offset: 0, sort: { column: null, order: 'asc' }, rows: [] } },
  'GET /api/db/sources/d1-core/tables/staff/rows?limit=100&offset=0': staffRows(0),
  'GET /api/db/sources/d1-core/tables/staff/rows?limit=100&offset=100': staffRows(100),
  'GET /api/db/sources/d1-core/tables/staff/rows': staffRows(0),
  'GET /api/db/sources/a1-admin/tables': tables('a1-admin', 'admin', 'admin', ['audit_log', 'flyway_schema_history', 'session'], 'default'),
  'GET /api/db/sources/a1-admin/tables/audit_log/rows': { body: { table: 'audit_log', columns: [], total: 0, limit: 100, offset: 0, sort: { column: null, order: 'asc' }, rows: [] } },
  'GET /api/db/sources/a1-admin/tables/session/rows': {
    body: { table: 'session', columns: [{ name: 'token_hash', type: 'TEXT', masked: true }, { name: 'staff_id', type: 'INTEGER', masked: false }], total: 1, limit: 100, offset: 0, sort: { column: null, order: 'asc' }, rows: [[null, '6']] },
  },
}

const openDb = async (hash: string) => {
  window.location.hash = hash
  const calls = fakeApi(routes)
  render(<App />)
  return calls
}

describe('DbTab', () => {
  it('ハッシュの DB と表を開き、行・型・伏せ字を出し、ページを送れる', async () => {
    const calls = await openDb('#db/d1-core/staff')

    const table = await screen.findByRole('table', { name: 'staff の行' })
    expect(table).toHaveTextContent('s0@example.com')
    expect(within(table).getAllByText('••••••')).toHaveLength(2)
    expect(within(table).getByRole('columnheader', { name: /password_hash/ })).toHaveTextContent('TEXT · 隠す')
    expect(screen.getByRole('navigation', { name: '場所' })).toHaveTextContent('slot 1/dashboard/core.db/staff')
    expect(screen.getByText('読み取り専用')).toBeInTheDocument()
    expect(screen.getByText(/150 行 · 3 列 · ファイルの更新/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '前の 100 行' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: '次の 100 行' }))
    expect(await screen.findByText('s100@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '次の 100 行' })).toBeDisabled()
    expect(calls.map((c) => c.path)).toContain('/api/db/sources/d1-core/tables/staff/rows?limit=100&offset=100')
  })

  it('アプリ別の DB を選ぶと表の一覧が変わり、選んだものをハッシュに残す', async () => {
    await openDb('#db')

    const dbs = await screen.findByLabelText('DB の一覧')
    expect(within(dbs).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['dashboard の core.db', 'mypage の core.db', 'admin の core.db', 'mypage の mypage.db', 'admin の admin.db'])
    await userEvent.click(within(dbs).getByRole('button', { name: 'admin の admin.db' }))

    const list = screen.getByLabelText('表の一覧')
    await within(list).findByText('session')
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(['audit_log3', 'flyway_schema_history3', 'session3'])
    expect(window.location.hash).toBe('#db/a1-admin')
    await userEvent.click(within(list).getByRole('button', { name: /session/ }))
    expect(window.location.hash).toBe('#db/a1-admin/session')
    expect(screen.getByText('既定', { selector: 'span[title]' })).toBeInTheDocument()
  })

  it('再読み込みしても同じ DB と表を開く', async () => {
    await openDb('#db/a1-admin/session')

    const table = await screen.findByRole('table', { name: 'session の行' })
    expect(table).toHaveTextContent('6')
    expect(within(screen.getByLabelText('DB の一覧')).getByRole('button', { name: 'admin の admin.db' })).toHaveAttribute('aria-current', 'true')
  })

  it('ハッシュの DB が一覧に無ければ知らせて dashboard の core.db を開く', async () => {
    await openDb('#db/gone-0000000000-core/x')

    expect(await screen.findByText(/選んでいた DB（gone-0000000000-core）は一覧にありません/)).toBeInTheDocument()
    expect(await screen.findByRole('navigation', { name: '場所' })).toHaveTextContent('dashboard/core.db')
  })

  it('worktree の無い slot は選べず、slot を選ぶとその slot の DB を開く', async () => {
    await openDb('#db/d1-core')

    const seg = await screen.findByRole('group', { name: 'slot を選ぶ' })
    expect(within(seg).getAllByRole('button').map((b) => (b as HTMLButtonElement).disabled)).toEqual([false, false, true, true, true])
    await userEvent.click(within(seg).getByRole('button', { name: '2' }))
    expect(window.location.hash).toBe('#db/m2-core')
  })

  it('表の名前で絞る', async () => {
    await openDb('#db/d1-core')

    await userEvent.type(await screen.findByPlaceholderText('表の名前で絞る'), 'order')

    expect(within(screen.getByLabelText('表の一覧')).getAllByRole('button').map((b) => b.textContent)).toEqual(['order_line3', 'orders3'])
  })

  it('列の名前を押すと API に並べ替えを求め、もう 1 回で逆にする。隠した列は押せない', async () => {
    const calls = await openDb('#db/d1-core/staff')
    const table = await screen.findByRole('table', { name: 'staff の行' })

    await userEvent.click(within(table).getByRole('button', { name: 'email' }))
    await userEvent.click(within(table).getByRole('button', { name: /email/ }))

    const paths = calls.map((c) => c.path)
    expect(paths).toContain('/api/db/sources/d1-core/tables/staff/rows?limit=100&offset=0&sort=email&order=asc')
    expect(paths).toContain('/api/db/sources/d1-core/tables/staff/rows?limit=100&offset=0&sort=email&order=desc')
    expect(within(table).queryByRole('button', { name: /password_hash/ })).toBeNull()
  })

  it('この頁の行を絞り、/ で絞り込みの欄に移り、↑↓ で行を移る', async () => {
    await openDb('#db/d1-core/staff')
    const table = await screen.findByRole('table', { name: 'staff の行' })

    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(screen.getByRole('complementary', { name: '選んだ行' })).toHaveTextContent('行 1')
    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(screen.getByRole('complementary', { name: '選んだ行' })).toHaveTextContent('行 2')
    expect(within(table).getAllByRole('row')[2]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(document, { key: 'ArrowUp' })
    expect(screen.getByRole('complementary', { name: '選んだ行' })).toHaveTextContent('行 1')

    fireEvent.keyDown(document, { key: '/' })
    const filter = screen.getByPlaceholderText('この頁の行を絞る（どの列でも）')
    expect(filter).toHaveFocus()
    await userEvent.type(filter, 'b@ex')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    // 入力欄にいる間は ↑↓ で行を移らない
    fireEvent.keyDown(filter, { key: 'ArrowDown' })
    expect(screen.getByRole('complementary', { name: '選んだ行' })).toHaveTextContent('行 1')
  })

  it('行の詳しい表示で値と JSON をコピーし、隠した列は（隠す）で JSON では null', async () => {
    const user = userEvent.setup()
    await openDb('#db/d1-core/staff')
    const table = await screen.findByRole('table', { name: 'staff の行' })

    await user.click(within(table).getByText('b@example.com'))
    const detail = screen.getByRole('complementary', { name: '選んだ行' })
    expect(within(detail).getByText('（隠す）')).toBeInTheDocument()
    expect(within(detail).queryByRole('button', { name: 'password_hash をコピー' })).toBeNull()

    await user.click(within(detail).getByRole('button', { name: 'email をコピー' }))
    expect(await navigator.clipboard.readText()).toBe('b@example.com')
    await user.click(within(detail).getByRole('button', { name: /JSON でコピー/ }))
    expect(JSON.parse(await navigator.clipboard.readText())).toEqual({ id: '2', email: 'b@example.com', password_hash: null })
  })

  it('パスをコピーする', async () => {
    const user = userEvent.setup()
    await openDb('#db/m1-mypage')

    await user.click(await screen.findByRole('button', { name: 'パスをコピー' }))

    expect(await navigator.clipboard.readText()).toBe('/demo/repos/kotlin-mypage-app/var/mypage.db')
  })

  it('DB のファイルが無ければ error を出す', async () => {
    window.location.hash = '#db/d1-core'
    fakeApi({ 'GET /api/db/sources/d1-core/tables': { status: 404, body: { error: { code: 'DB_FILE_NOT_FOUND', message: 'core.db がありません' } } } })
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('404 DB_FILE_NOT_FOUND')
  })
  it('読み込みの間は表の一覧と行に読み込み中を出す', async () => {
    let finish!: () => void
    window.location.hash = '#db/d1-core/staff'
    fakeApi({ ...routes, 'GET /api/db/sources/d1-core/tables': () => new Promise((r) => { finish = () => r(routes['GET /api/db/sources/d1-core/tables']) }) })
    render(<App />)

    const list = await screen.findByLabelText('表の一覧')
    expect(await within(list).findByRole('status')).toHaveTextContent('読み込み中')
    expect(within(screen.getByRole('region', { name: '行' })).getByText('読み込み中…')).toHaveAttribute('role', 'status')
    await act(async () => finish())
    expect(await screen.findByRole('table', { name: 'staff の行' })).toBeInTheDocument()
    expect(within(list).queryByRole('status')).toBeNull()
  })

  it('slot の一覧を読み直しても DB の ID が同じなら、表の一覧と行を読み直さず今の中身を残す', async () => {
    const calls = fakeApi(routes)
    const go = vi.fn()
    const route = { screen: 'db' as const, dbId: 'd1-core', table: 'staff' }
    const { rerender } = render(<DbTab view={slotsView()} route={route} go={go} />)
    const table = await screen.findByRole('table', { name: 'staff の行' })
    const before = calls.length

    rerender(<DbTab view={slotsView()} route={route} go={go} />)
    rerender(<DbTab view={slotsView({ checkedAt: new Date(Date.now() + 5000).toISOString() })} route={route} go={go} />)

    expect(calls.length).toBe(before)
    expect(screen.getByRole('table', { name: 'staff の行' })).toBe(table)
  })

  it('詳しい表示は数字と短い値を折り返さず、長い値だけ折り返す', async () => {
    window.location.hash = '#db/d1-core/member'
    fakeApi({
      ...routes,
      'GET /api/db/sources/d1-core/tables/member/rows': {
        body: {
          table: 'member', total: 1, limit: 100, offset: 0, sort: { column: null, order: 'asc' },
          columns: [{ name: 'id', type: 'INTEGER', masked: false }, { name: 'public_id', type: 'TEXT', masked: false }, { name: 'created_at', type: 'TEXT', masked: false }],
          rows: [['116295946576732160', '30c2cd11-e7c1-42e6-aa9f-3d3a30a956fb', '2026-11-17T21:58:34.301Z']],
        },
      },
    })
    render(<App />)

    await userEvent.click(await screen.findByText('116295946576732160'))
    const detail = screen.getByRole('complementary', { name: '選んだ行' })
    expect(detail).toHaveClass('max-w-[440px]')
    const value = (text: string) => within(detail).getByText(text)
    expect(value('116295946576732160')).not.toHaveClass('long')
    expect(value('2026-11-17T21:58:34.301Z')).not.toHaveClass('long')
    expect(value('30c2cd11-e7c1-42e6-aa9f-3d3a30a956fb')).toHaveClass('long')
  })

  it('詳しい表示の列の名前は折り返さず、160px を超える名前だけ省略記号にして title に全部を入れる', async () => {
    const name = 'suspension_reason_for_a_very_long_column_name'
    window.location.hash = '#db/d1-core/member'
    fakeApi({
      ...routes,
      'GET /api/db/sources/d1-core/tables/member/rows': {
        body: { table: 'member', total: 1, limit: 100, offset: 0, sort: { column: null, order: 'asc' }, columns: [{ name: 'id', type: 'INTEGER', masked: false }, { name, type: 'TEXT', masked: false }], rows: [['1', 'デモ用の停止']] },
      },
    })
    render(<App />)

    await userEvent.click(await screen.findByText('デモ用の停止'))
    const detail = screen.getByRole('complementary', { name: '選んだ行' })
    const key = within(detail).getAllByText(name).find((el) => el.classList.contains('k'))!
    expect(key).toHaveAttribute('title', name)
    expect(within(screen.getByRole('table', { name: 'member の行' })).getByRole('columnheader', { name: /suspension/ }).closest('table')).toHaveClass('data-grid')
    // vitest は apps/dashboard-web を作業ディレクトリにして動く
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toContain('grid-template-columns: fit-content(160px) minmax(0, 1fr) 28px')
    expect(css).toMatch(/\.kv \.k \{[^}]*white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 160px;/)
    expect(css).not.toMatch(/table\.grid\b/)
  })

  it('同じ slot で同じファイルを指す core.db は 1 行にまとめ、アプリと起動中の api を札で出す', async () => {
    window.location.hash = '#db'
    fakeApi({ ...routes, 'GET /api/slots': () => Promise.resolve({ body: slotsView() }) })
    render(<App />)

    const dbs = await screen.findByLabelText('DB の一覧')
    expect(within(dbs).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['mypage・admin・dashboard の core.db', 'mypage の mypage.db', 'admin の admin.db'])
    expect(dbs).toHaveTextContent('slot 1 で共有')
    const shared = within(dbs).getByRole('button', { name: 'mypage・admin・dashboard の core.db' })
    expect(shared).toHaveAttribute('aria-current', 'true')
    expect(within(shared).getByText('mypage')).toHaveClass('live')
    expect(within(shared).getByText('dash')).toHaveClass('live')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('同じ slot でほかと違う core.db を指すアプリを警告し、直す行をコピーする', async () => {
    const user = userEvent.setup()
    const view = slotsView()
    view.worktrees = view.worktrees.map((w) => (w.app === 'admin' && w.slot === 2 ? wt('admin', 'a2', { branch: 'fix/order-search', slot: 2, api: true, web: false, own: true }) : w))
    window.location.hash = '#db/m2-core'
    fakeApi({ ...routes, 'GET /api/slots': () => Promise.resolve({ body: view }), 'GET /api/db/sources/m2-core/tables': tables('m2-core', 'mypage', 'core', []) })
    render(<App />)

    const dbs = await screen.findByLabelText('DB の一覧')
    expect(dbs).toHaveTextContent('slot 2 · mypage')
    expect(dbs).toHaveTextContent('slot 2 · admin だけ別')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('slot 2 の admin は、ほかのアプリと違う core.db を見ています')
    expect(alert).toHaveTextContent('/demo/repos/kotlin-admin-app-wt/a2/var/core.db')
    await user.click(within(alert).getByRole('button', { name: /直す行をコピー/ }))
    expect(await navigator.clipboard.readText()).toBe('CORE_DB_PATH=/demo/shared/slot2/core.db')
  })
})
