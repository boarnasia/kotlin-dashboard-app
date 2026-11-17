import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { fakeApi } from './test/fakeApi'

describe('App', () => {
  it('ハッシュが無ければデモの手順を開き、選んだタブをハッシュに残す', async () => {
    fakeApi({ 'GET /api/cli/commands': { body: { items: [] } } })
    render(<App />)

    expect(screen.getByRole('tab', { name: 'デモの手順' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', { name: 'CLI' }))

    expect(window.location.hash).toBe('#cli')
    expect(screen.getByRole('tab', { name: 'CLI' })).toHaveAttribute('aria-selected', 'true')
  })

  it('再読み込みしたときはハッシュのタブを開き、知らないハッシュはデモの手順', () => {
    fakeApi({ 'GET /api/seed-accounts': { body: { dir: '/x', notes: [], staff: [], users: [] } } })
    window.location.hash = '#accounts'
    const { unmount } = render(<App />)
    expect(screen.getByRole('tab', { name: 'seed のアカウント' })).toHaveAttribute('aria-selected', 'true')
    unmount()

    window.location.hash = '#nothing'
    render(<App />)
    expect(screen.getByRole('tab', { name: 'デモの手順' })).toHaveAttribute('aria-selected', 'true')
  })

  it('ok でない設定を画面の上に出す', async () => {
    fakeApi({
      'GET /api/settings': {
        body: {
          items: [
            { name: 'CORE_CLI_PATH', value: '/wrong/core-cli', status: 'not_found' },
            { name: 'CORE_DB_PATH', value: null, status: 'missing' },
            { name: 'CORE_SEED_DIR', value: '/seed', status: 'ok' },
          ],
          cliTimeoutSeconds: 60,
        },
      },
    })
    render(<App />)

    const banner = await screen.findByRole('status')
    expect(banner).toHaveTextContent('CORE_CLI_PATH: 見つからない — /wrong/core-cli')
    expect(banner).toHaveTextContent('CORE_DB_PATH: 未設定')
    expect(banner).not.toHaveTextContent('CORE_SEED_DIR')
  })

  it('api に接続できなければそう出す', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('API_UNREACHABLE')
    expect(screen.getByRole('alert')).toHaveTextContent('./gradlew bootRun')
  })
})
