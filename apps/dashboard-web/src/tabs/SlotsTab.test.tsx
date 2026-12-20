import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OperationItem, ServiceId, ServiceView, SlotsView, Worktree } from '../api'
import type { OperationEvents, OperationRequest, RunOperation, Service } from '../slotStatus'
import { fakeApi } from '../test/fakeApi'
import { mailList, ownCoreView, slotsView, wt } from '../test/fixtures'
import { SlotsTab } from './SlotsTab'

afterEach(() => {
  vi.useRealTimers()
})

function show(view: SlotsView = slotsView(), run?: RunOperation) {
  fakeApi({})
  const go = vi.fn()
  const reload = vi.fn()
  const r = render(<SlotsTab view={view} error={null} reload={reload} go={go} run={run} />)
  return { go, reload, rerender: (v: SlotsView) => r.rerender(<SlotsTab view={v} error={null} reload={reload} go={go} run={run} />) }
}

const row = (slot: number, app: string) => screen.getByLabelText(`slot ${slot} の ${app}`)
const panel = (slot: number) => screen.getByRole('region', { name: `slot ${slot}` })
const svcIn = (slot: number, app: string, name: 'API' | 'Web') => within(row(slot, app)).getByLabelText(`${app} ${name} の欄`)

/** サーバーの services を付けた一覧。指定が無いサービスはポートの待ち受けから作る。 */
function withServices(view: SlotsView, over: Partial<Record<string, Partial<ServiceView>>> = {}): SlotsView {
  const services = (w: Worktree): ServiceView[] =>
    (['api', 'web'] as const).map((k) => {
      const on = !!w[k]?.listening
      const id = `${w.app}.${k}` as ServiceId
      return { id, port: w[k]?.port ?? 0, state: on ? 'on' : 'off', managed: on, external: false, version: 1, runId: null, message: null, hasLog: false, ...over[`${w.slot}:${id}`] }
    })
  return { ...view, worktrees: view.worktrees.map((w) => (w.slotValid ? { ...w, services: services(w) } : w)) }
}

/** 呼ばれた操作を残し、テストから update・done・error を送る。 */
function fakeRun() {
  const calls: { request: OperationRequest; events: OperationEvents; cancelled: boolean }[] = []
  const run: RunOperation = (request, events) => {
    const call = { request, events, cancelled: false }
    calls.push(call)
    return () => {
      call.cancelled = true
    }
  }
  return { run, calls }
}

const svc = (id: ServiceId, state: Service['state'], version: number, o: Partial<ServiceView> = {}): ServiceView =>
  ({ id, port: 0, state, managed: true, external: false, version, runId: 'run-1', message: null, hasLog: true, ...o })
const item = (s: ServiceView, result: OperationItem['result'], o: Partial<OperationItem> = {}): OperationItem =>
  ({ id: s.id, result, code: null, message: null, service: s, ...o })

describe('SlotsTab', () => {
  it('worktree のある slot をパネルにし、無い slot は 1 行にまとめ、自分の slot に印を付ける', () => {
    show()

    expect(screen.getAllByRole('region', { name: /^slot \d$/ }).map((r) => r.getAttribute('aria-label'))).toEqual(['slot 1', 'slot 2'])
    expect(screen.getByLabelText('空いている slot')).toHaveTextContent('slot 3・4・5')
    expect(within(panel(1)).getByText('この画面')).toBeInTheDocument()
    expect(within(panel(2)).queryByText('この画面')).toBeNull()
  })

  it('行にブランチ・パス・ポート・状態を出し、dashboard は表示だけにする', () => {
    show()

    const admin2 = row(2, 'admin')
    expect(admin2).toHaveTextContent('fix/order-search')
    expect(admin2).toHaveTextContent('kotlin-admin-app-wt/a2')
    expect(within(admin2).getByRole('link', { name: '一部稼働のヘルプを別タブで開く' })).toHaveAttribute('href', '/slots/help#state-partial')
    expect(svcIn(2, 'admin', 'API')).toHaveTextContent('8202稼働中')
    expect(svcIn(2, 'admin', 'Web')).toHaveTextContent('5202停止中')
    expect(row(2, 'mypage')).toHaveTextContent('停止中')
    expect(row(1, 'dashboard')).toHaveTextContent('表示のみ')
    expect(within(row(1, 'dashboard')).queryByRole('button', { name: /起動|停止/ })).toBeNull()
    expect(within(panel(1)).getByText(/4 \/ 4 稼働/)).toBeInTheDocument()
  })

  it('Web が動いていれば開き、止まっているものの起動コマンドをコピーする', async () => {
    const user = userEvent.setup()
    show()

    expect(within(row(1, 'dashboard')).getByRole('link', { name: /^開く/ })).toHaveAttribute('href', 'https://local1.kotlin-dashboard.yamashita109.com/')
    expect(within(row(2, 'admin')).queryByRole('link', { name: /^開く/ })).toBeNull()

    await user.click(within(row(2, 'admin')).getByRole('button', { name: '起動コマンドをコピー' }))
    expect(await navigator.clipboard.readText()).toBe("cd '/demo/repos/kotlin-admin-app-wt/a2/apps/admin-web' && npm run dev")

    await user.click(within(row(2, 'mypage')).getByRole('button', { name: '起動コマンドをコピー' }))
    expect(await navigator.clipboard.readText()).toBe(
      "cd '/demo/repos/kotlin-mypage-app-wt/m2' && ./gradlew :apps:mypage-api:bootRun\ncd '/demo/repos/kotlin-mypage-app-wt/m2/apps/mypage-web' && npm run dev",
    )
  })

  it('DB を見ると、その worktree の最初の DB を選んだ DB の画面に移り、URL をコピーする', async () => {
    const user = userEvent.setup()
    const { go } = show()

    await user.click(within(row(2, 'mypage')).getByRole('button', { name: 'DB を見る' }))
    expect(go).toHaveBeenCalledWith({ screen: 'db', dbId: 'm2-core' })

    await user.click(within(row(1, 'admin')).getByRole('button', { name: 'URL をコピー' }))
    expect(await navigator.clipboard.readText()).toBe('https://local1.kotlin-admin.yamashita109.com/')
  })

  it('worktree の無い行と空いた slot は、worktree を作るコマンドをコピーする', async () => {
    const user = userEvent.setup()
    show()

    await user.click(within(row(2, 'dashboard')).getByRole('button', { name: /作るコマンドをコピー/ }))
    expect(await navigator.clipboard.readText()).toBe(
      "name=slot2 && git -C '/demo/repos/kotlin-dashboard-app' worktree add \"/demo/repos/kotlin-dashboard-app-wt/$name\"" +
        " && cp '/demo/repos/kotlin-dashboard-app/.env.example' \"/demo/repos/kotlin-dashboard-app-wt/$name/.env\"" +
        " && sed -i '' 's/^LOCAL_SLOT=.*/LOCAL_SLOT=2/' \"/demo/repos/kotlin-dashboard-app-wt/$name/.env\"",
    )
    await user.click(screen.getByRole('button', { name: /slot 3 を作るコマンドをコピー/ }))
    const all = await navigator.clipboard.readText()
    expect(all.split('\n')).toHaveLength(3)
    expect(all).toContain('LOCAL_SLOT=3')
  })

  it('同じ slot の重なりはその行に出して操作させず、不正な LOCAL_SLOT とリポジトリが無いことは下に出す', () => {
    const base = slotsView()
    const dup = wt('mypage', 'm1b', { branch: 'feature/dup', slot: 1 })
    show({
      ...base,
      worktrees: [...base.worktrees, dup, wt('admin', 'bad', { branch: 'bad', slot: null, slotRaw: '6' })],
      warnings: [
        { code: 'DUPLICATE_SLOT', message: '', app: 'mypage', slot: 1, paths: [base.worktrees[0].path, dup.path] },
        { code: 'REPO_NOT_FOUND', message: 'kotlin-x がありません', app: null, slot: null, paths: [] },
      ],
    })

    const mypage1 = row(1, 'mypage')
    expect(within(mypage1).getByRole('alert')).toHaveTextContent('worktree が 2 つあります')
    expect(mypage1).toHaveTextContent('kotlin-mypage-app-wt/m1b')
    expect(within(mypage1).queryByRole('button', { name: /停止|起動/ })).toBeNull()
    // 一括操作の分母は admin だけになる
    expect(within(panel(1)).getByText(/2 \/ 2 稼働/)).toBeInTheDocument()
    const warnings = screen.getByRole('region', { name: '警告' })
    expect(warnings).toHaveTextContent('REPO_NOT_FOUND kotlin-x がありません')
    expect(warnings).toHaveTextContent('kotlin-admin-app-wt/bad')
    expect(warnings).toHaveTextContent('今の値: 6')
  })

  it('今すぐ確かめるで読み直し、ヘルプを別タブで開ける', async () => {
    const { reload } = show()
    await userEvent.click(screen.getByRole('button', { name: '今すぐ確かめる' }))
    expect(reload).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'ヘルプ' })).toHaveAttribute('href', '/slots/help')
  })

  it('すぐログインする欄で代表のアカウントをコピーする', async () => {
    const user = userEvent.setup()
    show()

    await user.click(await screen.findByRole('button', { name: 'admin のメールとパスワードをコピー' }))
    expect(await navigator.clipboard.readText()).toBe('admin@example.com\ndemo-pass-001')
    await user.click(screen.getByRole('button', { name: 'mypage のパスワードをコピー' }))
    expect(await navigator.clipboard.readText()).toBe('demo-pass-101')
  })

  it('パスは短くして省略記号で切り、絶対パスは title に残す', () => {
    show()

    const path = within(row(2, 'mypage')).getByTestId('worktree-path')
    expect(path).toHaveTextContent(/^kotlin-mypage-app-wt\/m2$/)
    expect(path).toHaveAttribute('title', '/demo/repos/kotlin-mypage-app-wt/m2')
    expect(path).toHaveClass('truncate', 'min-w-0')
  })

  it('slot の見出しに core.db の共有とメールの数を出し、押すとメールの画面をその slot で開く', async () => {
    fakeApi({})
    const go = vi.fn()
    render(<SlotsTab view={slotsView()} error={null} reload={vi.fn()} go={go} mail={{ list: mailList(), error: null, down: false }} />)

    expect(panel(1)).toHaveTextContent('core.db 共有 · 3 アプリ')
    expect(panel(2)).toHaveTextContent('core.db 共有 · 2 アプリ')
    expect(panel(2)).toHaveTextContent('メール 1')
    await userEvent.click(within(panel(1)).getByRole('button', { name: /メール 4/ }))
    expect(go).toHaveBeenCalledWith({ screen: 'mail', mailSlot: 1 })
  })

  it('同じ slot で core.db が分かれていれば見出しに出し、Mailpit を読めなければメールの数を出さない', () => {
    fakeApi({})
    render(<SlotsTab view={ownCoreView()} error={null} reload={vi.fn()} go={vi.fn()} mail={{ list: null, error: new Error('x'), down: true }} />)

    expect(panel(1)).toHaveTextContent('core.db が 3 つに分かれています')
    expect(screen.queryByRole('button', { name: /メール/ })).toBeNull()
  })
})

describe('SlotsTab の操作', () => {
  it('残りを起動は止まっている側だけを、その worktree のパスを付けて送り、処理中は同じ対象を押せない', async () => {
    const { run, calls } = fakeRun()
    const { reload } = show(withServices(slotsView()), run)

    await userEvent.click(within(row(2, 'admin')).getByRole('button', { name: '残りを起動' }))
    expect(calls).toHaveLength(1)
    expect(calls[0].request).toEqual({ slot: 2, ids: ['admin.web'], action: '起動', worktrees: { admin: '/demo/repos/kotlin-admin-app-wt/a2' } })
    expect(svcIn(2, 'admin', 'Web')).toHaveTextContent('起動処理中')
    expect(within(row(2, 'admin')).getByRole('button', { name: 'adminを再起動' })).toBeDisabled()

    act(() => calls[0].events.done([item(svc('admin.web', 'on', 5), 'succeeded')]))
    expect(svcIn(2, 'admin', 'Web')).toHaveTextContent('稼働中')
    expect(row(2, 'admin')).toHaveTextContent('稼働中')
    expect(reload).toHaveBeenCalled()
  })

  it('一括起動・一括停止はその slot の mypage と admin だけで、dashboard とほかの slot は送らない', async () => {
    const { run, calls } = fakeRun()
    show(withServices(slotsView()), run)

    await userEvent.click(within(panel(2)).getByRole('button', { name: '一括起動' }))
    expect(calls[0].request.slot).toBe(2)
    expect(calls[0].request.ids).toEqual(['mypage.api', 'mypage.web', 'admin.web'])
    expect(calls[0].request.worktrees).toEqual({ mypage: '/demo/repos/kotlin-mypage-app-wt/m2', admin: '/demo/repos/kotlin-admin-app-wt/a2' })

    await userEvent.click(within(panel(1)).getByRole('button', { name: '一括停止' }))
    expect(calls[1].request).toMatchObject({ slot: 1, action: '停止', ids: ['mypage.api', 'mypage.web', 'admin.api', 'admin.web'] })
    expect(svcIn(1, 'dashboard', 'API')).toHaveTextContent('稼働中')
  })

  it('古い一覧の応答では起動処理中や結果を巻き戻さず、新しい version なら一覧に従う', async () => {
    const { run, calls } = fakeRun()
    const view = withServices(slotsView())
    const { rerender } = show(view, run)

    await userEvent.click(within(row(2, 'mypage')).getByRole('button', { name: 'まとめて起動' }))
    act(() => calls[0].events.update(svc('mypage.api', 'starting', 2)))
    rerender(withServices(slotsView()))
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('起動処理中')

    act(() => calls[0].events.done([item(svc('mypage.api', 'on', 3), 'succeeded'), item(svc('mypage.web', 'on', 3), 'succeeded')]))
    rerender(withServices(slotsView(), { '2:mypage.api': { state: 'starting', version: 2 } }))
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('稼働中')

    rerender(withServices(slotsView(), { '2:mypage.api': { state: 'failed', version: 4, message: '終了しました' } }))
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('起動失敗')
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('終了しました')
  })

  it('部分的な失敗はサービスごとに出し、外で起動したものは止めない', async () => {
    const { run, calls } = fakeRun()
    show(withServices(slotsView(), { '1:admin.web': { external: true, managed: false } }), run)

    await userEvent.click(within(panel(1)).getByRole('button', { name: '一括停止' }))
    expect(calls[0].request.ids).toEqual(['mypage.api', 'mypage.web', 'admin.api'])
    expect(within(panel(1)).getByRole('list', { name: 'slot 1 の操作の結果' })).toHaveTextContent('admin.web は dashboard の外で起動したので')
    expect(within(svcIn(1, 'admin', 'Web')).getByRole('button', { name: '停止' })).toBeDisabled()
    expect(svcIn(1, 'admin', 'Web')).toHaveTextContent('dashboard の外で起動')

    act(() =>
      calls[0].events.done([
        item(svc('mypage.api', 'off', 5), 'succeeded'),
        item(svc('mypage.web', 'off', 5), 'succeeded'),
        item(svc('admin.api', 'on', 5, { managed: false, external: true }), 'failed', { code: 'STOP_FAILED', message: 'ポート 8201 がまだ待ち受けています' }),
      ]),
    )
    expect(svcIn(1, 'mypage', 'API')).toHaveTextContent('停止中')
    expect(svcIn(1, 'admin', 'API')).toHaveTextContent('稼働中')
    expect(within(panel(1)).getByRole('list', { name: 'slot 1 の操作の結果' })).toHaveTextContent('slot 1 の admin.api: ポート 8201 がまだ待ち受けています')
  })

  it('送れなかったときは状態を元に戻し、通信の失敗として出す', async () => {
    const { run, calls } = fakeRun()
    show(withServices(slotsView()), run)

    await userEvent.click(within(svcIn(2, 'mypage', 'API')).getByRole('button', { name: '起動' }))
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('起動処理中')
    const { ApiError } = await import('../api')
    act(() => calls[0].events.error(new ApiError(0, 'API_UNREACHABLE', 'api に接続できません'), false))
    expect(svcIn(2, 'mypage', 'API')).toHaveTextContent('停止中')
    expect(within(panel(2)).getByRole('list', { name: 'slot 2 の操作の結果' })).toHaveTextContent('起動を送れませんでした（API_UNREACHABLE）')
  })

  it('画面を離れると結果を読むのをやめる', async () => {
    const { run, calls } = fakeRun()
    fakeApi({})
    const r = render(<SlotsTab view={withServices(slotsView())} error={null} reload={vi.fn()} go={vi.fn()} run={run} />)
    await userEvent.click(within(row(2, 'mypage')).getByRole('button', { name: 'まとめて起動' }))
    r.unmount()
    expect(calls[0].cancelled).toBe(true)
  })

  it('起動失敗はログを開いて伏せた行を出し、読めなければ理由と再試行を出す', async () => {
    const view = withServices(slotsView(), { '1:admin.api': { state: 'failed', managed: false, hasLog: true, message: '待ち受けが始まる前に終了しました' } })
    let fail = true
    fakeApi({
      'GET /api/slots/1/services/admin.api/log': () =>
        Promise.resolve(
          fail
            ? { status: 500, body: { error: { code: 'INTERNAL', message: '読めません' } } }
            : { body: { id: 'admin.api', slot: 1, runId: 'run-1', command: './gradlew --no-daemon --console=plain bootRun', state: 'failed', lines: ['password=***', 'Address already in use'], truncated: false, updatedAt: '' } },
        ),
    })
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
    render(<SlotsTab view={view} error={null} reload={vi.fn()} go={vi.fn()} run={fakeRun().run} />)

    expect(within(svcIn(1, 'admin', 'API')).getByRole('button', { name: '再試行' })).toBeEnabled()
    await userEvent.click(within(svcIn(1, 'admin', 'API')).getByRole('button', { name: 'ログを見る' }))
    expect(await screen.findByText('読めません')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: '読み直す' }))
    const body = await screen.findByLabelText('ログの本文')
    expect(body).toHaveTextContent('Address already in use')
    expect(screen.getByText(/伏せています/)).toBeInTheDocument()
  })
})
