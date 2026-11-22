import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi } from '../test/fakeApi'
import { slotsView } from '../test/fixtures'
import { AccountsTab } from './AccountsTab'

describe('AccountsTab', () => {
  it('管理者と会員を別々の表で出し、注記と停止中を出す', async () => {
    fakeApi({})
    render(<AccountsTab view={slotsView()} />)

    const notes = await screen.findByRole('list', { name: '注記' })
    expect(notes).toHaveTextContent('番号は空の core.db に seed all を入れたときのもの')
    expect(notes).toHaveTextContent('CLI を作り直していないと実際の seed とずれる')
    const staff = screen.getByRole('table', { name: '管理者' })
    expect(staff).toHaveTextContent('demo-pass-001')
    // staff:admin は全てを含むので 1 つにまとめる
    const adminRow = within(staff).getByText('S-000001').closest('tr')!
    expect(within(adminRow).getAllByText(/:/, { selector: '.perm' }).map((p) => p.textContent)).toEqual(['staff:admin（すべて）'])
    // 番号・メールアドレス・パスワードは折り返さず、権限の列の中で折り返す
    const cells = within(adminRow).getAllByRole('cell')
    for (const i of [0, 2, 3]) expect(cells[i]).toHaveClass('whitespace-nowrap')
    expect(cells[4]).not.toHaveClass('whitespace-nowrap')
    expect(within(staff).getByText('停止（異動）').closest('tr')).toHaveClass('off')
    expect(within(screen.getByRole('table', { name: '会員' })).getByText('停止（テスト用に停止）')).toBeInTheDocument()
  })

  it('メールアドレスとパスワードを押すとコピーする', async () => {
    const user = userEvent.setup()
    fakeApi({})
    render(<AccountsTab view={slotsView()} />)

    await user.click(await screen.findByRole('button', { name: 'member01@example.com のパスワードをコピー' }))
    expect(await navigator.clipboard.readText()).toBe('demo-pass-101')
    await user.click(screen.getByRole('button', { name: 'admin@example.com をコピー' }))
    expect(await navigator.clipboard.readText()).toBe('admin@example.com')
  })

  it('選んだ slot のログインの URL にし、worktree の無い slot は選べない', async () => {
    fakeApi({})
    render(<AccountsTab view={slotsView()} />)

    const seg = await screen.findByRole('group', { name: 'ログインを開く slot' })
    expect(within(seg).getAllByRole('button').map((b) => (b as HTMLButtonElement).disabled)).toEqual([false, false, true, true, true])
    expect(await screen.findByRole('link', { name: /admin を開く/ })).toHaveAttribute('href', 'https://local1.kotlin-admin.yamashita109.com/login')

    await userEvent.click(within(seg).getByRole('button', { name: '2' }))

    expect(within(seg).getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: 'admin を開く（slot 2）' })).toHaveAttribute('href', 'https://local2.kotlin-admin.yamashita109.com/login')
    expect(screen.getByRole('link', { name: 'mypage を開く（slot 2）' })).toHaveAttribute('href', 'https://local2.kotlin-mypage.yamashita109.com/login')
  })
})
