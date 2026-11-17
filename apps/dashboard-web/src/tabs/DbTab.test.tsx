import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi } from '../test/fakeApi'
import { DbTab } from './DbTab'

const columns = [
  { name: 'id', type: 'INTEGER', masked: false },
  { name: 'email', type: 'TEXT', masked: false },
  { name: 'password_hash', type: 'TEXT', masked: true },
]

describe('DbTab', () => {
  it('表を選ぶと行を出し、隠した列は（隠す）にし、ページを送れる', async () => {
    const page = (offset: number) => ({
      body: {
        table: 'staff', columns, total: 150, limit: 100, offset,
        rows: [[String(115575700000000000 + offset), `s${offset}@example.com`, null]],
      },
    })
    const calls = fakeApi({
      'GET /api/db/tables': { body: { path: '/demo/core.db', items: [{ name: 'member', rowCount: 10, columns: [] }, { name: 'staff', rowCount: 150, columns }] } },
      'GET /api/db/tables/staff/rows?limit=100&offset=0': page(0),
      'GET /api/db/tables/staff/rows?limit=100&offset=100': page(100),
    })
    render(<DbTab />)

    const list = await screen.findByRole('list', { name: '表の一覧' })
    expect(list).toHaveTextContent('member10')
    await userEvent.click(within(list).getByRole('button', { name: /staff/ }))

    const table = await screen.findByRole('table', { name: 'staff' })
    expect(table).toHaveTextContent('s0@example.com')
    expect(within(table).getByText('（隠す）')).toBeInTheDocument()
    expect(screen.getByText('1〜1 / 150 行')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '前へ' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: '次へ' }))
    expect(await screen.findByText('s100@example.com')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '次へ' })).toBeDisabled()
    expect(calls.map((c) => c.path)).toContain('/api/db/tables/staff/rows?limit=100&offset=100')
  })

  it('core.db が無ければ error を出す', async () => {
    fakeApi({ 'GET /api/db/tables': { status: 404, body: { error: { code: 'CORE_DB_NOT_FOUND', message: 'core.db がありません' } } } })
    render(<DbTab />)

    expect(await screen.findByRole('alert')).toHaveTextContent('404 CORE_DB_NOT_FOUND')
  })
})
