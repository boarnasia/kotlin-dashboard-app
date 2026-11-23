import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CliRunResult } from '../api'
import { fakeApi } from '../test/fakeApi'
import { ownCoreView, slotsView } from '../test/fixtures'
import { CliTab } from './CliTab'

const limit = { name: 'limit', kind: 'int', min: 1, max: 500, default: 50, required: false }
const offset = { name: 'offset', kind: 'int', min: 0, max: null, default: 0, required: false }
const commands = {
  items: [
    { id: 'db-reset-seed', label: '作り直して seed を入れる', group: 'flow', requiresConfirm: true, writes: true, params: [] },
    { id: 'db-status', label: 'db status', group: 'db', requiresConfirm: false, writes: false, params: [] },
    { id: 'db-reset', label: 'db reset --yes', group: 'db', requiresConfirm: true, writes: true, params: [] },
    { id: 'seed-all', label: 'seed all', group: 'seed', requiresConfirm: false, writes: true, params: [] },
    { id: 'user-list', label: '会員の一覧（user list）', group: 'list', requiresConfirm: false, writes: false, params: [limit, offset] },
    { id: 'stock-history', label: '在庫の履歴（stock history）', group: 'list', requiresConfirm: false, writes: false,
      params: [{ name: 'item', kind: 'pattern', pattern: 'I-\\d{6}', example: 'I-000001', required: true }, limit, offset] },
  ],
}

const target = (app: string, slot: number, path: string) => ({ id: 'x', app, slot, branch: 'main', path })
const result = (commandId: string, args: string[], output: CliRunResult['output'], o: Partial<CliRunResult> = {}) => {
  const exitCode = o.exitCode ?? 0
  return {
    body: {
      commandId, args, exitCode, durationMs: 812, output, stderr: '',
      steps: [{ args, exitCode, durationMs: 812, output, stderr: '' }],
      target: target('dashboard', 1, '/demo/repos/kotlin-dashboard-app/var/core.db'),
      ...o,
    },
  }
}
const ok = (command: string, data: unknown = {}) => ({ contractVersion: 1, ok: true, command, data })

function show(routes: Parameters<typeof fakeApi>[0] = {}, view = ownCoreView()) {
  const calls = fakeApi({ 'GET /api/cli/commands': { body: commands }, ...routes })
  render(<CliTab view={view} />)
  return calls
}
const posts = (calls: ReturnType<typeof fakeApi>) => calls.filter((c) => c.method === 'POST')

describe('CliTab', () => {
  it('コマンドを組に分け、読む・書き込む・確認ありの印を付ける', async () => {
    show()

    const flow = await screen.findByRole('group', { name: 'よく使う流れ' })
    expect(within(flow).getByRole('button')).toHaveTextContent('作り直して seed を入れる書き込む · 確認ありdb reset --yes → seed all を続けて実行します')
    const db = screen.getByRole('group', { name: 'DB' })
    expect(within(db).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['db status', 'db reset --yes'])
    expect(within(db).getByRole('button', { name: 'db status' })).toHaveTextContent('読む')
    expect(within(screen.getByRole('group', { name: 'seed' })).getByRole('button')).toHaveTextContent('書き込む')
    expect(within(screen.getByRole('group', { name: '一覧（--actor S-000006 で読む）' })).getByRole('button', { name: 'user list' })).toBeInTheDocument()
  })

  it('対象の既定は dashboard 自身の core.db で、target を省いて実行する', async () => {
    const calls = show({ 'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status')) })

    const select = await screen.findByLabelText('対象の core.db')
    expect((select as HTMLSelectElement).selectedOptions[0]).toHaveTextContent('slot 1 · dashboard（CLI の既定）')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'slot 1 · dashboard（CLI の既定）', 'slot 1 · mypage · main', 'slot 1 · admin · main', 'slot 2 · mypage · feature/points', 'slot 2 · admin · fix/order-search',
    ])
    expect(screen.getByText('/demo/repos/kotlin-dashboard-app/var/core.db', { selector: 'code' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'db status' }))

    expect(await screen.findByText('終了コード 0')).toBeInTheDocument()
    expect(posts(calls)[0].body).toEqual({ params: {} })
  })

  it('mypage の core.db を選ぶと target にその ID を入れ、パスを出す', async () => {
    const calls = show({ 'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status')) })

    await userEvent.selectOptions(await screen.findByLabelText('対象の core.db'), 'slot 2 · mypage · feature/points')
    expect(screen.getByText('/demo/repos/kotlin-mypage-app-wt/m2/var/core.db', { selector: 'code' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'db status' }))

    await screen.findByText('終了コード 0')
    expect(posts(calls)[0].body).toEqual({ params: {}, target: 'm2-core' })
  })

  it('対象のアプリの api が起動中なら警告を出し、書き込むコマンドは押せる', async () => {
    show()

    await userEvent.selectOptions(await screen.findByLabelText('対象の core.db'), 'slot 1 · mypage · main')

    expect(screen.getByRole('status')).toHaveTextContent('mypage の api が slot 1 で起動中です（8101）')
    expect(screen.getByRole('button', { name: 'seed all' })).toBeEnabled()
    await userEvent.selectOptions(screen.getByLabelText('対象の core.db'), 'slot 2 · mypage · feature/points')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('一覧を実行すると items を表で出し、引数・終了コード・対象を出す', async () => {
    const calls = show({
      'POST /api/cli/commands/user-list/runs': result('user-list', ['user', 'list', '--actor', 'S-000006', '--limit', '10', '--offset', '0', '--json'], ok('user list', {
        items: [{ displayNumber: 'M-000001', email: 'member01@example.com', name: '青木 一郎', status: 'active', createdBy: { type: 'staff', id: '1' } }], total: 10, limit: 10, offset: 0,
      })),
    })

    await userEvent.type(await screen.findByPlaceholderText('50'), '10')
    await userEvent.click(screen.getByRole('button', { name: 'user list' }))

    const res = await screen.findByRole('region', { name: '直近の結果' })
    expect(within(res).getByText('終了コード 0')).toBeInTheDocument()
    expect(res).toHaveTextContent('core-cli user list --actor S-000006 --limit 10 --offset 0 --json')
    expect(res).toHaveTextContent('slot 1 · dashboard')
    const table = within(res).getByRole('table', { name: 'data.items' })
    expect(table).toHaveTextContent('member01@example.com')
    expect(table).toHaveTextContent('{"type":"staff","id":"1"}')
    expect(res).toHaveTextContent('total 10')
    expect(posts(calls)[0].body).toEqual({ params: { limit: '10' } })
  })

  it('CLI の失敗は終了コードと error を、dashboard の失敗は状態コードと error を出す', async () => {
    show({
      'POST /api/cli/commands/user-list/runs': result('user-list', ['user', 'list'], { contractVersion: 1, ok: false, command: 'user list', error: { code: 'FORBIDDEN', message: '権限がありません' } }, { exitCode: 7 }),
      'POST /api/cli/commands/db-status/runs': { status: 409, body: { error: { code: 'CLI_BUSY', message: '別のコマンドを実行中です', runningCommandId: 'seed-all' } } },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'user list' }))
    const res = await screen.findByRole('region', { name: '直近の結果' })
    expect(res).toHaveTextContent('終了コード 7')
    expect(within(res).getByRole('alert')).toHaveTextContent('FORBIDDEN権限がありません')

    await userEvent.click(screen.getByRole('button', { name: 'db status' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('409 CLI_BUSY別のコマンドを実行中です')
    expect(within(screen.getByLabelText('履歴')).getAllByRole('button')[0]).toHaveTextContent('db status CLI_BUSY')
  })

  it('実行中は全てのボタンを押せない', async () => {
    let finish!: () => void
    show({
      'POST /api/cli/commands/seed-all/runs': () => new Promise((resolve) => { finish = () => resolve(result('seed-all', ['seed', 'all'], ok('seed all'))) }),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'seed all' }))
    expect(screen.getByRole('button', { name: 'db status' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '作り直して seed を入れる' })).toBeDisabled()
    finish()
    expect(await screen.findByText('終了コード 0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'db status' })).toBeEnabled()
  })

  it('db reset は対象を示して確認を求め、取り消したら呼ばない', async () => {
    const calls = show({ 'POST /api/cli/commands/db-reset/runs': result('db-reset', ['db', 'reset', '--yes', '--json'], ok('db reset')) })

    await userEvent.click(await screen.findByRole('button', { name: 'db reset --yes' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('全てのデータが消え')
    expect(dialog).toHaveTextContent('slot 1 · dashboard')
    expect(dialog).toHaveTextContent('/demo/repos/kotlin-dashboard-app/var/core.db')
    await userEvent.click(within(dialog).getByRole('button', { name: '取り消す' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(posts(calls)).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'db reset --yes' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '作り直す' }))
    expect(await screen.findByText('終了コード 0')).toBeInTheDocument()
    expect(posts(calls)).toEqual([{ method: 'POST', path: '/api/cli/commands/db-reset/runs', body: { params: {}, confirm: true } }])
  })

  it('作り直して seed を入れるは 1 回の確認で 1 回だけ求め、2 つの終了コードを出す', async () => {
    const reset = ok('db reset')
    const seed = ok('seed all')
    const calls = show({
      'POST /api/cli/commands/db-reset-seed/runs': result('db-reset-seed', ['seed', 'all', '--json'], seed, {
        steps: [
          { args: ['db', 'reset', '--yes', '--json'], exitCode: 0, durationMs: 400, output: reset, stderr: '' },
          { args: ['seed', 'all', '--json'], exitCode: 0, durationMs: 412, output: seed, stderr: '' },
        ],
        target: target('mypage', 2, '/demo/repos/kotlin-mypage-app-wt/m2/var/core.db'),
      }),
    })

    await userEvent.selectOptions(await screen.findByLabelText('対象の core.db'), 'slot 2 · mypage · feature/points')
    await userEvent.click(screen.getByRole('button', { name: '作り直して seed を入れる' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('slot 2 · mypage')
    expect(dialog).toHaveTextContent('/demo/repos/kotlin-mypage-app-wt/m2/var/core.db')
    await userEvent.click(within(dialog).getByRole('button', { name: '作り直して seed を入れる' }))

    const steps = await screen.findByRole('list', { name: '続けて実行したもの' })
    expect(steps).toHaveTextContent('core-cli db reset --yes --json終了コード 0')
    expect(steps).toHaveTextContent('core-cli seed all --json終了コード 0')
    expect(posts(calls)).toEqual([{ method: 'POST', path: '/api/cli/commands/db-reset-seed/runs', body: { params: {}, confirm: true, target: 'm2-core' } }])
  })

  it('履歴は新しい順に、コマンド・対象・時間を出し、押すとその結果を出す', async () => {
    show({
      'POST /api/cli/commands/seed-all/runs': result('seed-all', ['seed', 'all', '--json'], ok('seed all'), { target: target('mypage', 1, '/m1/var/core.db') }),
      'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status'), { target: target('admin', 2, '/a2/var/core.db') }),
    })

    await userEvent.selectOptions(await screen.findByLabelText('対象の core.db'), 'slot 1 · mypage · main')
    await userEvent.click(screen.getByRole('button', { name: 'seed all' }))
    await screen.findByText('core-cli seed all --json')
    await userEvent.selectOptions(screen.getByLabelText('対象の core.db'), 'slot 2 · admin · fix/order-search')
    await userEvent.click(screen.getByRole('button', { name: 'db status' }))
    await screen.findByText('core-cli db status --json')

    const items = within(screen.getByLabelText('履歴')).getAllByRole('button')
    expect(items.map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^0db statusslot 2 · admin812 ms\d\d:\d\d$/),
      expect.stringMatching(/^0seed allslot 1 · mypage812 ms\d\d:\d\d$/),
    ])
    await userEvent.click(items[1])
    expect(screen.getByRole('region', { name: '直近の結果' })).toHaveTextContent('core-cli seed all --json')
  })
  it('items 以外の data も、文字や数字は 1 行の要約に、オブジェクトの配列は表にし、生の JSON はボタンの中', async () => {
    const data = {
      path: '/demo/core.db', currentVersion: '7', pendingCount: 0,
      migrations: [{ version: '1', description: 'init', applied: true }, { version: '7', description: 'notice', applied: true }],
    }
    show({ 'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status', data)) })

    await userEvent.click(await screen.findByRole('button', { name: 'db status' }))

    const res = await screen.findByRole('region', { name: '直近の結果' })
    expect(within(res).getByLabelText('要約')).toHaveTextContent('path /demo/core.db · currentVersion 7 · pendingCount 0')
    const table = within(res).getByRole('table', { name: 'data.migrations' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(res).not.toHaveTextContent('"migrations"')
    await userEvent.click(within(res).getByRole('button', { name: '生の JSON' }))
    expect(res).toHaveTextContent('"migrations"')
  })

  it('等幅はコマンドの名前だけで、見出しは太字', async () => {
    show()

    const flow = await screen.findByRole('button', { name: '作り直して seed を入れる' })
    expect(flow.querySelector('.t')).toHaveClass('prose')
    expect(screen.getByRole('button', { name: 'db status' }).querySelector('.t')).not.toHaveClass('prose')
    expect(screen.getByRole('heading', { name: 'コマンド' })).toHaveClass('font-bold')
    expect(screen.getByRole('heading', { name: '結果' })).toHaveClass('font-bold')
  })
  it('表は 1 つの table の thead と tbody で、見出しと中身の列の数と並びが合う', async () => {
    const migrations = [
      { version: '1', description: 'init', state: 'applied', installedAt: '2026-11-17T21:58:30.000Z' },
      { version: '7', description: 'notice', state: 'applied', installedAt: '2026-11-17T21:58:31.000Z' },
    ]
    const items = [
      { displayNumber: 'M-000001', email: 'member01@example.com', name: '青木 一郎', status: 'active' },
      { displayNumber: 'M-000002', email: 'member02@example.com', name: '石田 花子', status: 'active' },
    ]
    show({
      'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status', { currentVersion: '7', migrations })),
      'POST /api/cli/commands/user-list/runs': result('user-list', ['user', 'list'], ok('user list', { items, total: 2 })),
    })

    const check = (table: HTMLElement, keys: string[], rows: Record<string, string>[]) => {
      // grid は Tailwind の display: grid と重なり、見出しと中身の列がずれる
      expect(table).toHaveClass('data-grid')
      expect(table).not.toHaveClass('grid')
      expect(table.querySelectorAll('thead')).toHaveLength(1)
      expect(table.querySelectorAll('tbody')).toHaveLength(1)
      expect([...table.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(keys)
      const body = [...table.querySelectorAll('tbody tr')]
      expect(body).toHaveLength(rows.length)
      body.forEach((tr, i) => expect([...tr.querySelectorAll('td')].map((td) => td.textContent)).toEqual(keys.map((k) => rows[i][k])))
    }

    await userEvent.click(await screen.findByRole('button', { name: 'db status' }))
    check(await screen.findByRole('table', { name: 'data.migrations' }), ['version', 'description', 'state', 'installedAt'], migrations)

    await userEvent.click(screen.getByRole('button', { name: 'user list' }))
    check(await screen.findByRole('table', { name: 'data.items' }), ['displayNumber', 'email', 'name', 'status'], items)
  })

  it('要約からは、対象のパスと同じ値の path を外す', async () => {
    const path = '/demo/repos/kotlin-dashboard-app/var/core.db'
    show({ 'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status', { path, currentVersion: '7', pendingCount: 0 })) })

    await userEvent.click(await screen.findByRole('button', { name: 'db status' }))

    const res = await screen.findByRole('region', { name: '直近の結果' })
    expect(within(res).getByLabelText('要約')).toHaveTextContent(/^currentVersion 7 · pendingCount 0$/)
    expect(within(res).getAllByText(path)).toHaveLength(1)
  })

  it('同じファイルを指す core.db は 1 つの対象にまとめ、既定で選び、開いている全ての api を警告する', async () => {
    const calls = show({ 'POST /api/cli/commands/db-status/runs': result('db-status', ['db', 'status', '--json'], ok('db status')) }, slotsView())

    const select = await screen.findByLabelText('対象の core.db')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'slot 1 の共有の core.db（mypage・admin・dashboard）（CLI の既定）', 'slot 2 の共有の core.db（mypage・admin）',
    ])
    expect(screen.getByText('/demo/shared/slot1/core.db', { selector: 'code' })).toBeInTheDocument()
    const warn = screen.getByRole('status')
    expect(warn).toHaveTextContent('この core.db を 2 つの api が開いています')
    expect(warn).toHaveTextContent('mypage 8101')
    expect(warn).toHaveTextContent('admin 8201')
    await userEvent.click(screen.getByRole('button', { name: 'db status' }))
    await screen.findByText('終了コード 0')
    expect(posts(calls)[0].body).toEqual({ params: {} })

    await userEvent.selectOptions(select, 'slot 2 の共有の core.db（mypage・admin）')
    expect(screen.getByRole('status')).toHaveTextContent('admin の api が slot 2 で起動中です（8202）')
    await userEvent.click(screen.getByRole('button', { name: 'db status' }))
    await screen.findAllByText('終了コード 0')
    expect(posts(calls)[1].body).toEqual({ params: {}, target: 'm2-core' })
  })
})
