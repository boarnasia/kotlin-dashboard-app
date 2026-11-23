import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App, POLL_MS } from '../App'
import { fakeApi } from '../test/fakeApi'
import { mail, mailList } from '../test/fixtures'
import { shortTime, START_MAILPIT } from './MailTab'

const detail = (id: string) => ({
  body: { id, xTags: 'mypage, slot-1, member-registered', messageId: `<member-registered.${id}@kotlin-sample.invalid>`, text: '試験 花子 様\n\n会員登録が完了しました。\n' },
})
const routes = {
  'GET /api/mail/messages/m1': detail('m1'),
  'GET /api/mail/messages/m2': detail('m2'),
  'GET /api/mail/messages/dup1': detail('dup1'),
  'GET /api/mail/messages/dup2': detail('dup2'),
  'GET /api/mail/messages/s2': detail('s2'),
}

const open = async (hash = '#mail', extra: Parameters<typeof fakeApi>[0] = {}) => {
  window.location.hash = hash
  const calls = fakeApi({ ...routes, ...extra })
  render(<App />)
  await screen.findByRole('region', { name: '届いたメール' }).catch(() => null)
  return calls
}
const list = () => screen.getByRole('region', { name: '届いたメール' })
const rows = () => within(list()).getAllByRole('button')
const selected = () => within(list()).getByRole('button', { current: true })
const seg = (name: string) => screen.getByRole('group', { name })

afterEach(() => vi.useRealTimers())

describe('MailTab', () => {
  it('新しい順に、時刻・件名・宛先・slot とアプリと種類の札を出す', async () => {
    await open()

    expect(rows()).toHaveLength(5)
    expect(rows()[0]).toHaveTextContent('ご注文を受け付けました（O-000016）')
    expect(rows()[0]).toHaveTextContent('hanako.test@example.com')
    expect(rows()[0]).toHaveTextContent('slot 1mypage注文確認')
    expect(rows()[0]).toHaveTextContent('2 分前')
    expect(rows()[4]).toHaveTextContent('slot 2')
    expect(screen.getByText('5 / 5 通')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mailpit を開く/ })).toHaveAttribute('href', 'https://mail.kotlin-dashboard.yamashita109.com/')
  })

  it('時刻は日本時間で、今日は秒まで、昨日は昨日を付ける', () => {
    const now = Date.parse('2026-11-24T03:00:00Z') // JST 12:00
    expect(shortTime('2026-11-24T02:12:40Z', now)).toBe('11:12:40')
    expect(shortTime('2026-11-23T13:10:00Z', now)).toBe('昨日 22:10')
    expect(shortTime('2026-11-20T13:10:00Z', now)).toBe('11/20 22:10')
  })

  it('slot とアプリで絞り、ボタンに件数を出し、0 件の slot は押せない', async () => {
    await open()

    const slots = seg('slot で絞る')
    expect(within(slots).getAllByRole('button').map((b) => b.textContent)).toEqual(['すべて5', '14', '21', '30', '40', '50'])
    expect(within(slots).getByRole('button', { name: /^3/ })).toBeDisabled()
    await userEvent.click(within(slots).getByRole('button', { name: /^2/ }))

    expect(rows()).toHaveLength(1)
    expect(screen.getByText('1 / 5 通')).toBeInTheDocument()
    expect(window.location.hash).toBe('#mail/2')
    expect(within(seg('アプリで絞る')).getAllByRole('button').map((b) => b.textContent)).toEqual(['すべて1', 'mypage1', 'admin0'])
    await userEvent.click(within(seg('アプリで絞る')).getByRole('button', { name: /^admin/ }))
    expect(within(list()).getByText('絞り込みに合うメールはありません。')).toBeInTheDocument()
  })

  it('件名・宛先・注文番号で絞り、/ でその欄に移る', async () => {
    await open()

    await userEvent.keyboard('/')
    expect(screen.getByLabelText('件名・宛先・番号で絞る')).toHaveFocus()
    await userEvent.keyboard('O-000003')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('points.check@example.com')
    await userEvent.clear(screen.getByLabelText('件名・宛先・番号で絞る'))
    await userEvent.type(screen.getByLabelText('件名・宛先・番号で絞る'), 'taro.demo')
    expect(rows()).toHaveLength(2)
  })

  it('同じ Message-ID のメールに印を付け、詳しい表示に理由を出す', async () => {
    await open('#mail/all/all/dup2')

    expect(rows().filter((r) => r.textContent?.includes('同じ送信 ×2'))).toHaveLength(2)
    expect(selected()).toHaveTextContent('taro.demo@example.com')
    expect(screen.getByRole('note')).toHaveTextContent('同じ Message-ID のメールが 2 通あります')
  })

  it('選んだメールの差出人・宛先・Message-ID・X-Tags・ジョブ・本文を出し、コピーできる', async () => {
    const user = userEvent.setup()
    const calls = await open('#mail/all/all/m2')

    const aside = screen.getByRole('complementary', { name: '選んだメール' })
    expect(await within(aside).findByLabelText('本文')).toHaveTextContent('会員登録が完了しました。')
    expect(aside).toHaveTextContent('差出人no-reply@kotlin-sample.invalid')
    expect(aside).toHaveTextContent('宛先hanako.test@example.com')
    expect(aside).toHaveTextContent('Message-ID<member-registered.m2@kotlin-sample.invalid>')
    expect(aside).toHaveTextContent('X-Tagsmypage, slot-1, member-registered')
    const job = mail('m2').job!
    expect(aside).toHaveTextContent(`ジョブmember-registered-mail · 対象 ${job.targetPublicId}`)
    await user.click(within(aside).getByRole('button', { name: 'ジョブの種類と対象をコピー' }))
    expect(await navigator.clipboard.readText()).toBe(`member-registered-mail ${job.targetPublicId}`)
    await user.click(within(aside).getByRole('button', { name: 'Message-ID をコピー' }))
    expect(await navigator.clipboard.readText()).toBe('<member-registered.m2@kotlin-sample.invalid>')
    await user.click(within(aside).getByRole('button', { name: /宛先をコピー/ }))
    expect(await navigator.clipboard.readText()).toBe('hanako.test@example.com')
    expect(calls.filter((c) => c.path.startsWith('/api/mail/messages/')).map((c) => c.path)).toEqual(['/api/mail/messages/m2'])
  })

  it('ジョブが分からないメールはジョブの行を出さない', async () => {
    await open('#mail', { 'GET /api/mail/messages': { body: { total: 1, messages: [mail('x1', { kind: null, job: null, tags: ['test'], slot: null, app: null })] } }, 'GET /api/mail/messages/x1': detail('x1') })

    const aside = screen.getByRole('complementary', { name: '選んだメール' })
    expect(aside).not.toHaveTextContent('ジョブ')
    expect(within(aside).queryByRole('button', { name: 'core.db で対象を見る' })).toBeNull()
  })

  it('core.db で対象を見るで、その slot の core.db の表を DB の画面で開く', async () => {
    await open('#mail/all/all/m1')

    await userEvent.click(screen.getByRole('button', { name: 'core.db で対象を見る' }))
    expect(window.location.hash).toBe('#db/d1-core/orders')
  })

  it('↑↓ で選んだメールを移り、選んだものを hash に残す', async () => {
    await open('#mail/1')

    expect(selected()).toHaveTextContent('O-000016')
    await userEvent.keyboard('{ArrowDown}')
    expect(selected()).toHaveTextContent('会員登録が完了しました')
    expect(window.location.hash).toBe('#mail/1/all/m2')
    await userEvent.keyboard('{ArrowUp}')
    expect(window.location.hash).toBe('#mail/1/all/m1')
  })

  it('再読み込みしても同じ絞り込みとメールを開き、無いメールなら先頭を選ぶ', async () => {
    const first = await open('#mail/1/mypage/dup1')
    expect(first).toBeTruthy()
    expect(selected()).toHaveTextContent('taro.demo@example.com')
    expect(within(seg('slot で絞る')).getByRole('button', { pressed: true })).toHaveTextContent('1')
    expect(within(seg('アプリで絞る')).getByRole('button', { pressed: true })).toHaveTextContent('mypage')
  })

  it('Mailpit に繋がらなければ理由と起動のコマンドを出し、ヘッダーの件数を — にする', async () => {
    const user = userEvent.setup()
    await open('#mail', { 'GET /api/mail/messages': { status: 503, body: { error: { code: 'MAILPIT_UNREACHABLE', message: 'Mailpit に繋がりません（127.0.0.1:8025）' } } } })

    const box = await screen.findByText('Mailpit に繋がりません（127.0.0.1:8025）', { selector: '.font-semibold' })
    expect(box.closest('[role=status]')).toHaveTextContent('再試行を続けます')
    expect(screen.queryByRole('region', { name: '届いたメール' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /起動コマンドをコピー/ }))
    expect(await navigator.clipboard.readText()).toBe(START_MAILPIT)
    expect(within(screen.getByRole('navigation', { name: '画面' })).getByRole('link', { name: /メール/ })).toHaveTextContent('メール—')
  })

  it('メールの画面では 5 秒ごとに一覧を読み直す', async () => {
    vi.useFakeTimers()
    window.location.hash = '#mail'
    const calls = fakeApi(routes)
    render(<App />)
    const n = () => calls.filter((c) => c.path === '/api/mail/messages').length
    await act(() => vi.advanceTimersByTimeAsync(0))
    const before = n()
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS))
    expect(n()).toBe(before + 1)
    expect(mailList().messages).toHaveLength(5)
  })
})
