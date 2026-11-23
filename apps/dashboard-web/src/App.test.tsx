import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App, POLL_MS } from './App'
import { fakeApi } from './test/fakeApi'
import { slotsView } from './test/fixtures'

const nav = () => screen.getByRole('navigation', { name: '画面' })
const current = () => within(nav()).getByRole('link', { current: 'page' })

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
const setVisibility = (v: DocumentVisibilityState) => {
  visibility = v
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  vi.useRealTimers()
  visibility = 'visible'
})

describe('App', () => {
  it('ハッシュが無ければスロットを開き、ヘッダーの 6 つで切り替えてハッシュに残す', async () => {
    fakeApi({ 'GET /api/cli/commands': { body: { items: [] } } })
    render(<App />)

    await within(nav()).findByText('5')
    expect(within(nav()).getAllByRole('link').map((a) => a.textContent)).toEqual(['スロット', 'DB', 'CLI', 'メール5', 'アカウント', 'デモの手順'])
    expect(current()).toHaveTextContent('スロット')
    expect(await screen.findByRole('heading', { level: 1, name: 'スロット' })).toBeInTheDocument()

    await userEvent.click(within(nav()).getByRole('link', { name: 'CLI' }))
    expect(window.location.hash).toBe('#cli')
    expect(current()).toHaveTextContent('CLI')
  })

  it('再読み込みしたときはハッシュの画面を開き、前の版のハッシュも使え、知らないハッシュはスロット', async () => {
    fakeApi({ 'GET /api/cli/commands': { body: { items: [] } } })
    window.location.hash = '#cli'
    const first = render(<App />)
    expect(current()).toHaveTextContent('CLI')
    first.unmount()

    window.location.hash = '#accounts'
    const second = render(<App />)
    expect(current()).toHaveTextContent('アカウント')
    expect(await screen.findByRole('heading', { level: 1, name: 'seed のアカウント' })).toBeInTheDocument()
    second.unmount()

    window.location.hash = '#nothing'
    render(<App />)
    expect(current()).toHaveTextContent('スロット')
  })

  it('ヘッダーに自分の slot と Caddy と Mailpit の待ち受けを出す', async () => {
    fakeApi({ 'GET /api/slots': { body: slotsView({ caddy: { port: 443, listening: false }, self: { app: 'dashboard', slot: 2, worktreePath: '/x' } }) } })
    render(<App />)

    expect(await screen.findByText('slot 2', { selector: 'span[title]' })).toBeInTheDocument()
    const caddy = screen.getByLabelText('待ち受け')
    expect(caddy).toHaveTextContent('Caddy 443 は待ち受けていません')
    expect(caddy).toHaveTextContent('Mailpit 1025 · 8025')
    expect(caddy).toHaveTextContent('秒前に確認')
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

    const banner = await screen.findByText(/設定に問題があります/)
    const box = banner.closest('[role=status]')!
    expect(box).toHaveTextContent('CORE_CLI_PATH: 見つからない — /wrong/core-cli')
    expect(box).toHaveTextContent('CORE_DB_PATH: 未設定')
    expect(box).not.toHaveTextContent('CORE_SEED_DIR')
  })

  it('api に接続できなければそう出す', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    render(<App />)

    const alerts = await screen.findAllByRole('alert')
    expect(alerts[0]).toHaveTextContent('API_UNREACHABLE')
    expect(alerts[0]).toHaveTextContent('./gradlew bootRun')
  })

  it('スロットの画面は 5 秒ごとに読み直し、タブが隠れている間は止め、戻るとすぐ読む', async () => {
    vi.useFakeTimers()
    const calls = fakeApi({})
    const slotCalls = () => calls.filter((c) => c.path === '/api/slots').length
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(slotCalls()).toBe(1)

    await act(() => vi.advanceTimersByTimeAsync(POLL_MS))
    expect(slotCalls()).toBe(2)

    act(() => setVisibility('hidden'))
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    expect(slotCalls()).toBe(2)

    act(() => setVisibility('visible'))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(slotCalls()).toBe(3)
  })

  it('スロット以外の画面では読み直さない', async () => {
    vi.useFakeTimers()
    window.location.hash = '#accounts'
    const calls = fakeApi({})
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(20_000))

    expect(calls.filter((c) => c.path === '/api/slots').length).toBe(1)
  })
  it('ヘッダーの切り替えは折り返さず 1 行のまま横にスクロールする', () => {
    fakeApi({})
    render(<App />)

    expect(nav()).toHaveClass('flex-nowrap', 'overflow-x-auto', 'min-w-0')
    // vitest は apps/dashboard-web を作業ディレクトリにして動く
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/\.nav a \{ flex: none; white-space: nowrap;/)
    expect(css).toMatch(/\.cell \{ min-width: 0;/)
  })

  it('ロゴの SVG を favicon にする', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />')
    expect(readFileSync('public/favicon.svg', 'utf8')).toContain('#1F4FD1')
  })

  it('Mailpit を止めていればヘッダーに停止と出す', async () => {
    fakeApi({ 'GET /api/slots': { body: slotsView({ mailpit: { smtp: { port: 1025, listening: false }, web: { port: 8025, listening: false } } }) } })
    render(<App />)

    expect(await screen.findByText('Mailpit 停止')).toBeInTheDocument()
  })

  it('api を起動し直す前の応答（mailpit と realPath が無い）でも開ける', async () => {
    const old = slotsView()
    delete (old as Partial<typeof old>).mailpit
    old.worktrees.forEach((w) => w.databases.forEach((d) => delete d.realPath))
    fakeApi({ 'GET /api/slots': { body: old }, 'GET /api/mail/messages': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'そのパスはありません' } } } })
    render(<App />)

    expect(await screen.findByText('Caddy 443 待受中')).toBeInTheDocument()
    expect(screen.queryByText(/Mailpit/)).toBeNull()
    expect(within(nav()).getByRole('link', { name: /メール/ })).toHaveTextContent('メール—')
  })
})
