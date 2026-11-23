import { describe, expect, it } from 'vitest'
import { formatHash, parseHash } from './hash'
import { appNames, coreGroups, liveApis, slotCore } from './slots'
import { ownCoreView, slotsView, wt } from './test/fixtures'

describe('メールの hash', () => {
  it('slot・アプリ・メールの ID を読み書きし、すべては省く', () => {
    expect(parseHash('#mail/1/mypage/abc')).toEqual({ screen: 'mail', mailSlot: 1, mailApp: 'mypage', mailId: 'abc' })
    expect(parseHash('#mail/all/all/abc')).toEqual({ screen: 'mail', mailSlot: undefined, mailApp: undefined, mailId: 'abc' })
    expect(parseHash('#mail/9/x')).toEqual({ screen: 'mail', mailSlot: undefined, mailApp: undefined, mailId: undefined })
    expect(formatHash({ screen: 'mail', mailSlot: 1 })).toBe('#mail/1')
    expect(formatHash({ screen: 'mail' })).toBe('#mail')
    expect(formatHash({ screen: 'mail', mailApp: 'admin', mailId: 'abc' })).toBe('#mail/all/admin/abc')
  })
})

describe('共有の core.db', () => {
  it('実体のパスが同じ core の DB を 1 つにし、dashboard 自身を含めばその ID を使う', () => {
    const groups = coreGroups(slotsView())

    expect(groups.map((g) => [g.realPath, appNames(g), g.id, g.self])).toEqual([
      ['/demo/shared/slot1/core.db', ['mypage', 'admin', 'dashboard'], 'd1-core', true],
      ['/demo/shared/slot2/core.db', ['mypage', 'admin'], 'm2-core', false],
    ])
    expect(liveApis(groups[0])).toEqual([{ app: 'mypage', slot: 1, port: 8101 }, { app: 'admin', slot: 1, port: 8201 }])
  })

  it('同じ slot で分かれていたら多いほうを共有にし、同じ数なら dashboard を含むほう', () => {
    const view = slotsView()
    view.worktrees = view.worktrees.map((w) => (w.app === 'admin' && w.slot === 2 ? wt('admin', 'a2', { branch: 'fix/order-search', slot: 2, own: true }) : w))
    const s2 = slotCore(view, 2)
    expect(appNames(s2.shared!)).toEqual(['mypage'])
    expect(s2.others.map(appNames)).toEqual([['admin']])

    const one = slotCore(ownCoreView(), 1)
    expect(appNames(one.shared!)).toEqual(['dashboard'])
    expect(one.others.map(appNames)).toEqual([['mypage'], ['admin']])

    view.worktrees = view.worktrees.map((w) => (w.app === 'mypage' && w.slot === 1 ? wt('mypage', 'm1', { own: true }) : w))
    const s1 = slotCore(view, 1)
    expect(appNames(s1.shared!)).toEqual(['admin', 'dashboard'])
    expect(s1.others.map(appNames)).toEqual([['mypage']])
  })
})
