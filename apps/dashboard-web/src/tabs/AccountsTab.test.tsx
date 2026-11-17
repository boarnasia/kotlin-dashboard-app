import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fakeApi } from '../test/fakeApi'
import { AccountsTab } from './AccountsTab'

describe('AccountsTab', () => {
  it('管理者と会員を別々の表で出し、注記と停止中を出す', async () => {
    fakeApi({
      'GET /api/seed-accounts': {
        body: {
          dir: '/seed',
          notes: ['番号は定義の順に振ったもの', 'CLI を作り直していないとずれる'],
          staff: [
            { displayNumber: 'S-000001', email: 'admin@example.com', name: '管理者', password: 'demo-pass-001', permissions: ['member:read', 'staff:admin'], status: 'active', suspendReason: null },
            { displayNumber: 'S-000007', email: 'former@example.com', name: '停止中の管理者', password: 'demo-pass-007', permissions: ['member:read'], status: 'suspended', suspendReason: '異動' },
          ],
          users: [{ displayNumber: 'M-000010', email: 'member10@example.com', name: '佐藤 葵', password: 'demo-pass-110', status: 'suspended', suspendReason: 'テスト用に停止' }],
        },
      },
    })
    render(<AccountsTab />)

    const notes = await screen.findByRole('list', { name: '注記' })
    expect(notes).toHaveTextContent('番号は定義の順に振ったもの')
    expect(notes).toHaveTextContent('CLI を作り直していないとずれる')
    const staff = screen.getByRole('table', { name: '管理者' })
    expect(staff).toHaveTextContent('demo-pass-001')
    expect(staff).toHaveTextContent('member:read・staff:admin')
    expect(within(staff).getByText('停止中（異動）')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: '会員' })).getByText('停止中（テスト用に停止）')).toBeInTheDocument()
  })
})
