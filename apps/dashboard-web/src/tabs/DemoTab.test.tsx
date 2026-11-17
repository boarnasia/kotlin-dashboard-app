import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DemoTab } from './DemoTab'

describe('DemoTab', () => {
  it('docs/kotlin-demo.md の見出し・表・コードを整形して出す', () => {
    const { container } = render(<DemoTab />)

    expect(screen.getByRole('heading', { level: 1, name: 'Kotlin 試作の CLI デモ手順' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'seed で入るアカウント' })).toBeInTheDocument()
    expect(screen.getAllByRole('table')[0]).toHaveTextContent('dashboard@example.com')
    expect(container.querySelector('pre code')).toHaveTextContent('installDist')
  })
})
