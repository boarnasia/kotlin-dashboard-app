import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SlotsView } from '../api'
import { fakeApi } from '../test/fakeApi'
import { mailList, ownCoreView, slotsView, wt } from '../test/fixtures'
import { SlotsTab } from './SlotsTab'

function show(view: SlotsView = slotsView()) {
  fakeApi({})
  const go = vi.fn()
  const reload = vi.fn()
  render(<SlotsTab view={view} error={null} reload={reload} go={go} />)
  return { go, reload }
}

const cell = (slot: number, app: string) => screen.getByLabelText(`slot ${slot} の ${app}`)

describe('SlotsTab', () => {
  it('worktree のある slot を行にし、無い slot は 1 行にまとめ、自分の slot に印を付ける', () => {
    show()

    const rows = within(screen.getByRole('table', { name: 'スロットとアプリ' })).getAllByRole('row')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([null, 'slot 1', 'slot 2', null])
    expect(rows[3]).toHaveTextContent('slot 3・4・5')
    expect(within(rows[1]).getByText('この画面')).toBeInTheDocument()
    expect(within(rows[2]).queryByText('この画面')).toBeNull()
  })

  it('マスにブランチ・パス・ポート・状態を出す', () => {
    show()

    const admin2 = cell(2, 'admin')
    expect(admin2).toHaveTextContent('fix/order-search')
    expect(admin2).toHaveTextContent('kotlin-admin-app-wt/a2')
    expect(admin2).toHaveTextContent('一部だけ起動')
    expect(admin2).toHaveTextContent('api8202起動中')
    expect(admin2).toHaveTextContent('web5202停止')
    expect(cell(1, 'mypage')).toHaveTextContent('起動中')
    expect(cell(2, 'mypage')).toHaveTextContent('停止')
  })

  it('起動していれば開く、そうでなければ止まっているものの起動コマンドをコピーする', async () => {
    const user = userEvent.setup()
    show()

    const open = within(cell(1, 'dashboard')).getByRole('link', { name: /開く/ })
    expect(open).toHaveAttribute('href', 'https://local1.kotlin-dashboard.yamashita109.com/')
    expect(within(cell(2, 'admin')).queryByRole('link', { name: /開く/ })).toBeNull()

    await user.click(within(cell(2, 'admin')).getByRole('button', { name: /起動コマンドをコピー/ }))
    expect(await navigator.clipboard.readText()).toBe("cd '/demo/repos/kotlin-admin-app-wt/a2/apps/admin-web' && npm run dev")

    await user.click(within(cell(2, 'mypage')).getByRole('button', { name: /起動コマンドをコピー/ }))
    expect(await navigator.clipboard.readText()).toBe(
      "cd '/demo/repos/kotlin-mypage-app-wt/m2' && ./gradlew :apps:mypage-api:bootRun\ncd '/demo/repos/kotlin-mypage-app-wt/m2/apps/mypage-web' && npm run dev",
    )
  })

  it('DB を見ると、その worktree の最初の DB を選んだ DB の画面に移る', async () => {
    const { go } = show()

    await userEvent.click(within(cell(2, 'mypage')).getByRole('button', { name: 'DB を見る' }))

    expect(go).toHaveBeenCalledWith({ screen: 'db', dbId: 'm2-core' })
  })

  it('URL をコピーする', async () => {
    const user = userEvent.setup()
    show()

    await user.click(within(cell(1, 'admin')).getByRole('button', { name: 'URL をコピー' }))

    expect(await navigator.clipboard.readText()).toBe('https://local1.kotlin-admin.yamashita109.com/')
  })

  it('worktree の無いマスは、.env.example を写して LOCAL_SLOT を書き換えるコマンドをコピーする', async () => {
    const user = userEvent.setup()
    show()

    await user.click(within(cell(2, 'dashboard')).getByRole('button', { name: /作るコマンドをコピー/ }))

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

  it('同じ slot の重なりはそのマスに、不正な LOCAL_SLOT とリポジトリが無いことは表の下に出す', () => {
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

    const mypage1 = cell(1, 'mypage')
    expect(within(mypage1).getByRole('alert')).toHaveTextContent('worktree が 2 つあります')
    expect(mypage1).toHaveTextContent('kotlin-mypage-app-wt/m1b')
    const warnings = screen.getByRole('region', { name: '警告' })
    expect(warnings).toHaveTextContent('REPO_NOT_FOUND kotlin-x がありません')
    expect(warnings).toHaveTextContent('kotlin-admin-app-wt/bad')
    expect(warnings).toHaveTextContent('今の値: 6')
  })

  it('今すぐ確かめるで読み直す', async () => {
    const { reload } = show()
    await userEvent.click(screen.getByRole('button', { name: '今すぐ確かめる' }))
    expect(reload).toHaveBeenCalled()
  })

  it('すぐログインする欄で代表のアカウントをコピーする', async () => {
    const user = userEvent.setup()
    show()

    await user.click(await screen.findByRole('button', { name: 'admin のメールとパスワードをコピー' }))
    expect(await navigator.clipboard.readText()).toBe('admin@example.com\ndemo-pass-001')
    await user.click(screen.getByRole('button', { name: 'mypage のパスワードをコピー' }))
    expect(await navigator.clipboard.readText()).toBe('demo-pass-101')
  })
  it('幅 375 でもはみ出さないよう、マスと中の要素は縮み、パスは短くして省略記号で切る', () => {
    show()

    for (const app of ['mypage', 'admin', 'dashboard']) {
      const c = cell(1, app)
      expect(c).toHaveClass('min-w-0')
      expect(c.parentElement).toHaveClass('min-w-0')
      // 列の見出しが消える電話の幅でもわかるよう、マスの中にアプリの名前と状態を出す
      expect(c).toHaveTextContent(app)
      expect(c).toHaveTextContent('起動中')
    }
    const path = within(cell(2, 'mypage')).getByTestId('worktree-path')
    expect(path).toHaveTextContent(/^kotlin-mypage-app-wt\/m2$/)
    expect(path).toHaveAttribute('title', '/demo/repos/kotlin-mypage-app-wt/m2')
    expect(path).toHaveClass('truncate', 'min-w-0')
    expect(within(cell(1, 'mypage')).getByTestId('worktree-path')).toHaveTextContent(/^kotlin-mypage-app$/)
  })

  it('slot の見出しに core.db の共有とメールの数を出し、押すとメールの画面をその slot で開く', async () => {
    fakeApi({})
    const go = vi.fn()
    const mail = { list: mailList(), error: null, down: false }
    render(<SlotsTab view={slotsView()} error={null} reload={vi.fn()} go={go} mail={mail} />)

    const s1 = screen.getByRole('rowheader', { name: /^1/ })
    expect(s1).toHaveTextContent('core.db 共有 · 3 アプリ')
    expect(screen.getByRole('rowheader', { name: /^2/ })).toHaveTextContent('core.db 共有 · 2 アプリ')
    expect(screen.getByRole('rowheader', { name: /^2/ })).toHaveTextContent('メール 1')
    await userEvent.click(within(s1).getByRole('button', { name: /メール 4/ }))
    expect(go).toHaveBeenCalledWith({ screen: 'mail', mailSlot: 1 })
  })

  it('同じ slot で core.db が分かれていれば見出しに出し、Mailpit を読めなければメールの数を出さない', () => {
    const view = ownCoreView()
    fakeApi({})
    render(<SlotsTab view={view} error={null} reload={vi.fn()} go={vi.fn()} mail={{ list: null, error: new Error('x'), down: true }} />)

    expect(screen.getByRole('rowheader', { name: /^1/ })).toHaveTextContent('core.db が 3 つに分かれています')
    expect(screen.queryByRole('button', { name: /メール/ })).toBeNull()
  })
})
