import type { AppKey, SeedAccountList, SlotDb, SlotsView, Worktree } from '../api'

const base = '/demo/repos'
const ports = { mypage: 1, admin: 2, dashboard: 3 } as const

type WtOpts = { branch?: string; slot?: number | null; slotRaw?: string; api?: boolean; web?: boolean; self?: boolean; main?: boolean; path?: string; sources?: Partial<Record<string, 'env' | 'default'>> }

export function wt(app: AppKey, id: string, o: WtOpts = {}): Worktree {
  const slot = o.slot === undefined ? 1 : o.slot
  const path = o.path ?? `${base}/kotlin-${app}-app${o.main === false || (o.branch && o.branch !== 'main') ? `-wt/${id}` : ''}`
  const kinds = app === 'mypage' ? ['core', 'mypage'] : app === 'admin' ? ['core', 'admin'] : ['core']
  const databases: SlotDb[] = kinds.map((k) => ({
    id: `${id}-${k}`, kind: k as SlotDb['kind'], file: `${k}.db`, path: `${path}/var/${k}.db`,
    source: o.sources?.[k] ?? 'env', exists: true, modifiedAt: '2026-11-22T05:02:11.000Z',
  }))
  return {
    app, path, exists: true, main: o.main ?? (o.branch ?? 'main') === 'main', self: !!o.self,
    branch: o.branch ?? 'main', head: '016d786db9d1b28f86681224296f1d467d545b76',
    slot, slotRaw: o.slotRaw ?? (slot === null ? '6' : String(slot)), slotValid: slot !== null,
    api: slot === null ? null : { port: 8000 + ports[app] * 100 + slot, listening: o.api ?? true },
    web: slot === null ? null : { port: 5000 + ports[app] * 100 + slot, listening: o.web ?? true },
    url: slot === null ? null : `https://local${slot}.kotlin-${app}.yamashita109.com/`,
    databases,
  }
}

export function slotsView(over: Partial<SlotsView> = {}): SlotsView {
  return {
    checkedAt: new Date().toISOString(),
    self: { app: 'dashboard', slot: 1, worktreePath: `${base}/kotlin-dashboard-app` },
    caddy: { port: 443, listening: true },
    apps: (['mypage', 'admin', 'dashboard'] as AppKey[]).map((app, i) => ({ app, number: i + 1, repo: `kotlin-${app}-app`, repoPath: `${base}/kotlin-${app}-app`, found: true })),
    worktrees: [
      wt('mypage', 'm1'),
      wt('mypage', 'm2', { branch: 'feature/points', slot: 2, api: false, web: false }),
      wt('admin', 'a1', { sources: { admin: 'default' } }),
      wt('admin', 'a2', { branch: 'fix/order-search', slot: 2, api: true, web: false }),
      wt('dashboard', 'd1', { self: true }),
    ],
    warnings: [],
    ...over,
  }
}

export const seedAccounts: SeedAccountList = {
  dir: '/demo/seed',
  notes: ['番号は空の core.db に seed all を入れたときのもの', 'CLI を作り直していないと実際の seed とずれる'],
  staff: [
    { displayNumber: 'S-000001', email: 'admin@example.com', name: '管理者', password: 'demo-pass-001', permissions: ['member:read', 'staff:admin'], status: 'active', suspendReason: null },
    { displayNumber: 'S-000007', email: 'former@example.com', name: '停止中の管理者', password: 'demo-pass-007', permissions: ['member:read'], status: 'suspended', suspendReason: '異動' },
  ],
  users: [
    { displayNumber: 'M-000001', email: 'member01@example.com', name: '青木 一郎', password: 'demo-pass-101', status: 'active', suspendReason: null },
    { displayNumber: 'M-000010', email: 'member10@example.com', name: '佐藤 葵', password: 'demo-pass-110', status: 'suspended', suspendReason: 'テスト用に停止' },
  ],
}
