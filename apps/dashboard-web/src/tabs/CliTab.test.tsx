import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi } from '../test/fakeApi'
import { CliTab } from './CliTab'

const limit = { name: 'limit', kind: 'int', min: 1, max: 500, default: 50, required: false }
const offset = { name: 'offset', kind: 'int', min: 0, max: null, default: 0, required: false }
const commands = {
  items: [
    { id: 'db-status', label: 'db status', group: 'db', requiresConfirm: false, writes: false, params: [] },
    { id: 'db-reset', label: 'db reset --yes', group: 'db', requiresConfirm: true, writes: true, params: [] },
    { id: 'seed-all', label: 'seed all', group: 'seed', requiresConfirm: false, writes: true, params: [] },
    { id: 'user-list', label: '会員の一覧（user list）', group: 'list', requiresConfirm: false, writes: false, params: [limit, offset] },
    { id: 'stock-history', label: '在庫の履歴（stock history）', group: 'list', requiresConfirm: false, writes: false,
      params: [{ name: 'item', kind: 'pattern', pattern: 'I-\\d{6}', example: 'I-000001', required: true }, limit, offset] },
  ],
}

const run = (commandId: string, args: string[], output: unknown, exitCode = 0) => ({
  body: { commandId, args, exitCode, durationMs: 812, output, stderr: '' },
})

describe('CliTab', () => {
  it('コマンドを組ごとにボタンで出す', async () => {
    fakeApi({ 'GET /api/cli/commands': { body: commands } })
    render(<CliTab />)

    const db = (await screen.findByText('DB')).closest('fieldset')!
    expect(within(db).getAllByRole('button').map((b) => b.textContent)).toEqual(['db status', 'db reset --yes'])
    expect(within(screen.getByText('seed').closest('fieldset')!).getByRole('button')).toHaveTextContent('seed all')
    expect(screen.getByLabelText('stock-history の item')).toHaveAttribute('placeholder', 'I-000001')
  })

  it('一覧を実行すると items を表で出し、引数と終了コードを出す', async () => {
    const calls = fakeApi({
      'GET /api/cli/commands': { body: commands },
      'POST /api/cli/commands/user-list/runs': run('user-list', ['user', 'list', '--actor', 'S-000006', '--limit', '10', '--offset', '0', '--json'], {
        contractVersion: 1, ok: true, command: 'user list',
        data: { items: [{ displayNumber: 'M-000001', email: 'member01@example.com', name: '青木 一郎', status: 'active', createdBy: { type: 'staff', id: '1' } }], total: 10, limit: 10, offset: 0 },
      }),
    })
    render(<CliTab />)

    await userEvent.type(await screen.findByLabelText('user-list の limit'), '10')
    await userEvent.click(screen.getByRole('button', { name: '会員の一覧（user list）' }))

    const result = await screen.findByRole('region', { name: '直近の結果' })
    expect(within(result).getByText('終了コード 0')).toBeInTheDocument()
    expect(result).toHaveTextContent('core-cli user list --actor S-000006 --limit 10 --offset 0 --json')
    const table = within(result).getByRole('table', { name: 'data.items' })
    expect(table).toHaveTextContent('displayNumber')
    expect(table).toHaveTextContent('member01@example.com')
    expect(table).toHaveTextContent('{"type":"staff","id":"1"}')
    expect(result).toHaveTextContent('total: 10')
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ params: { limit: '10' } })
  })

  it('実行中は全てのボタンを押せない', async () => {
    let finish!: () => void
    fakeApi({
      'GET /api/cli/commands': { body: commands },
      'POST /api/cli/commands/seed-all/runs': () => new Promise((resolve) => {
        finish = () => resolve(run('seed-all', ['seed', 'all', '--json'], { contractVersion: 1, ok: true, command: 'seed all', data: { modules: [] } }))
      }),
    })
    render(<CliTab />)

    await userEvent.click(await screen.findByRole('button', { name: 'seed all' }))

    expect(screen.getByRole('status')).toHaveTextContent('seed-all を実行中')
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled()
    finish()
    expect(await screen.findByText('終了コード 0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'db status' })).toBeEnabled()
  })

  it('CLI の失敗は終了コードと error を出す', async () => {
    fakeApi({
      'GET /api/cli/commands': { body: commands },
      'POST /api/cli/commands/user-list/runs': run('user-list', ['user', 'list'], {
        contractVersion: 1, ok: false, command: 'user list', error: { code: 'FORBIDDEN', message: '管理者 S-000006 がいません' },
      }, 7),
    })
    render(<CliTab />)

    await userEvent.click(await screen.findByRole('button', { name: '会員の一覧（user list）' }))

    expect(await screen.findByText('終了コード 7')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('FORBIDDEN')
    expect(screen.getByRole('alert')).toHaveTextContent('管理者 S-000006 がいません')
  })

  it('dashboard の失敗は状態コードと error を出す', async () => {
    fakeApi({
      'GET /api/cli/commands': { body: commands },
      'POST /api/cli/commands/db-status/runs': { status: 409, body: { error: { code: 'CLI_BUSY', message: '別のコマンド（seed-all）を実行中です', runningCommandId: 'seed-all' } } },
    })
    render(<CliTab />)

    await userEvent.click(await screen.findByRole('button', { name: 'db status' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('409 CLI_BUSY')
    expect(alert).toHaveTextContent('別のコマンド（seed-all）を実行中です')
  })

  it('db reset は確認を求め、取り消したら呼ばない', async () => {
    const calls = fakeApi({
      'GET /api/cli/commands': { body: commands },
      'POST /api/cli/commands/db-reset/runs': run('db-reset', ['db', 'reset', '--yes', '--json'], { contractVersion: 1, ok: true, command: 'db reset', data: { appliedCount: 7 } }),
    })
    render(<CliTab />)

    await userEvent.click(await screen.findByRole('button', { name: 'db reset --yes' }))
    const dialog = screen.getByRole('dialog', { name: 'db reset の確認' })
    expect(dialog).toHaveTextContent('全てのデータが消え')
    expect(await within(dialog).findByText('/demo/core.db')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: '取り消す' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'db reset --yes' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '作り直す' }))

    expect(await screen.findByText('終了コード 0')).toBeInTheDocument()
    const posts = calls.filter((c) => c.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0]).toEqual({ method: 'POST', path: '/api/cli/commands/db-reset/runs', body: { params: {}, confirm: true } })
  })
})
