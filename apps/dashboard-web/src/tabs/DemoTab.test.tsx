import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DemoTab } from './DemoTab'

describe('DemoTab', () => {
  it('docs/kotlin-demo.md の見出し・表・コードを整形して出す', () => {
    const { container } = render(<DemoTab />)

    expect(screen.getByRole('heading', { level: 1, name: 'Kotlin 試作の CLI デモ手順' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'seed で入るアカウント' })).toBeInTheDocument()
    expect(screen.getAllByRole('table').some((t) => t.textContent?.includes('dashboard@example.com'))).toBe(true)
    expect(container.querySelector('pre code')).toHaveTextContent('installDist')
  })

  it('3 アプリの slot 1 の URL を表で出し、前のポートは書かない', () => {
    const { container } = render(<DemoTab />)

    const table = screen.getByRole('heading', { level: 2, name: 'アプリの URL（slot 1）' }).nextElementSibling
    for (const app of ['mypage', 'admin', 'dashboard']) {
      expect(table).toHaveTextContent(`https://local1.kotlin-${app}.yamashita109.com/`)
    }
    for (const port of ['5101', '5201', '5301']) expect(table).toHaveTextContent(`http://127.0.0.1:${port}/`)
    expect(container.textContent).not.toMatch(/8081|8082|8090|5181|5182|5190/)
  })
})
