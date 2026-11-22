import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { copyText, CopyButton, CopyValue } from './components'

describe('コピーの部品', () => {
  it('ボタンを押すと値がクリップボードに入り、コピーしましたと出す', async () => {
    const user = userEvent.setup()
    render(<CopyButton value="https://local1.kotlin-admin.yamashita109.com/" label="URL をコピー">URL</CopyButton>)

    await user.click(screen.getByRole('button', { name: 'URL をコピー' }))

    expect(await navigator.clipboard.readText()).toBe('https://local1.kotlin-admin.yamashita109.com/')
    expect(screen.getByRole('status')).toHaveTextContent('コピーしました')
  })

  it('値を押すとその値をコピーする', async () => {
    const user = userEvent.setup()
    render(<CopyValue value="demo-pass-101" label="member01@example.com のパスワードをコピー" />)

    await user.click(screen.getByRole('button', { name: 'member01@example.com のパスワードをコピー' }))

    expect(await navigator.clipboard.readText()).toBe('demo-pass-101')
  })

  it('クリップボードが使えなければ値を選んだ入力欄を出す', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } })
    const prompt = vi.fn(() => null)
    vi.stubGlobal('prompt', prompt)

    expect(await copyText('abc')).toBe(false)
    expect(prompt).toHaveBeenCalledWith(expect.any(String), 'abc')
  })
})
