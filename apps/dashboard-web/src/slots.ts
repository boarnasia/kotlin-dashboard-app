import type { AppKey, SlotDb, SlotsView, Worktree } from './api'

export const APPS: AppKey[] = ['mypage', 'admin', 'dashboard']
export const SLOTS = [1, 2, 3, 4, 5]
const NUMBER: Record<AppKey, number> = { mypage: 1, admin: 2, dashboard: 3 }
const REPO: Record<AppKey, string> = { mypage: 'kotlin-mypage-app', admin: 'kotlin-admin-app', dashboard: 'kotlin-dashboard-app' }

export const apiPortPattern = (app: AppKey) => `8${NUMBER[app]}0N`
export const webPortPattern = (app: AppKey) => `5${NUMBER[app]}0N`
export const appUrl = (app: AppKey, slot: number) => `https://local${slot}.kotlin-${app}.yamashita109.com/`
export const loginUrl = (app: 'mypage' | 'admin', slot: number) => `${appUrl(app, slot)}login`

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`

// mypage は api と web が同じ Gradle のプロジェクトの下にあり、:apps:mypage-api を名指しする（各リポジトリの README のとおり）
const BOOT_RUN: Record<AppKey, string> = { mypage: './gradlew :apps:mypage-api:bootRun', admin: './gradlew bootRun', dashboard: './gradlew bootRun' }

/** 止まっているもの（api・web）を起動するコマンド。端末を分けて実行するので、1 行に 1 つ。 */
export function startCommand(wt: Worktree): string {
  const lines: string[] = []
  if (!wt.api?.listening) lines.push(`cd ${q(wt.path)} && ${BOOT_RUN[wt.app]}`)
  if (!wt.web?.listening) lines.push(`cd ${q(`${wt.path}/apps/${wt.app}-web`)} && npm run dev`)
  return lines.join('\n')
}

/**
 * worktree を作り、.env.example を写して LOCAL_SLOT を書き換える。echo で足すと .env.example の
 * LOCAL_SLOT=1 と重なるため（上原の判断）。名前は name= を書き換えて使う。
 */
export function createCommand(view: SlotsView | null, app: AppKey, slot: number): string {
  const repo = view?.apps.find((a) => a.app === app)?.repoPath ?? `../${REPO[app]}`
  const wt = `${repo}-wt/$name`
  return [
    `name=slot${slot}`,
    `git -C ${q(repo)} worktree add "${wt}"`,
    `cp ${q(`${repo}/.env.example`)} "${wt}/.env"`,
    `sed -i '' 's/^LOCAL_SLOT=.*/LOCAL_SLOT=${slot}/' "${wt}/.env"`,
  ].join(' && ')
}

export type CellState = 'up' | 'partial' | 'down'
export function cellState(wt: Worktree): CellState {
  const api = !!wt.api?.listening
  const web = !!wt.web?.listening
  return api && web ? 'up' : api || web ? 'partial' : 'down'
}
export const STATE_LABEL: Record<CellState, string> = { up: '起動中', partial: '一部だけ起動', down: '停止' }

export function worktreesIn(view: SlotsView | null, slot: number, app?: AppKey): Worktree[] {
  return (view?.worktrees ?? []).filter((w) => w.slotValid && w.slot === slot && (!app || w.app === app))
}

export function findDb(view: SlotsView | null, id: string | null | undefined): { wt: Worktree; db: SlotDb } | null {
  if (!view || !id) return null
  for (const wt of view.worktrees) {
    const db = wt.databases.find((d) => d.id === id)
    if (db) return { wt, db }
  }
  return null
}

export function selfCoreDb(view: SlotsView | null): { wt: Worktree; db: SlotDb } | null {
  const wt = view?.worktrees.find((w) => w.self)
  const db = wt?.databases.find((d) => d.kind === 'core')
  return wt && db ? { wt, db } : null
}

/** 画面案のとおり、リポジトリの親からの相対で短く出す（例 kotlin-mypage-app-wt/points）。絶対パスは title とコピーに残す。 */
export function shortPath(view: SlotsView | null, path: string): string {
  const repo = view?.apps[0]?.repoPath
  if (!repo) return path
  const parent = repo.slice(0, repo.lastIndexOf('/') + 1)
  return parent && path.startsWith(parent) ? path.slice(parent.length) : path
}

export const slotLabel = (wt: Worktree) => (wt.slotValid ? `slot ${wt.slot}` : `slot 不正（${wt.slotRaw ?? ''}）`)

export function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return ''
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  return s < 60 ? `${s} 秒前に確認` : `${Math.round(s / 60)} 分前に確認`
}

export type CoreMember = { wt: Worktree; db: SlotDb }
/** 実体のパスが同じ core の DB の組。id は CLI と DB の画面で選ぶときに使う（dashboard 自身を含めばそれ）。 */
export type CoreGroup = { realPath: string; path: string; members: CoreMember[]; id: string; self: boolean }

const byApp = (a: CoreMember, b: CoreMember) => APPS.indexOf(a.wt.app) - APPS.indexOf(b.wt.app) || (a.wt.slot ?? 9) - (b.wt.slot ?? 9)

export function groupCore(members: CoreMember[]): CoreGroup[] {
  const map = new Map<string, CoreMember[]>()
  for (const m of members) {
    const key = m.db.realPath ?? m.db.path
    map.set(key, [...(map.get(key) ?? []), m])
  }
  return [...map.entries()].map(([realPath, list]) => {
    const sorted = [...list].sort(byApp)
    const self = sorted.find((m) => m.wt.self)
    const first = self ?? sorted[0]
    return { realPath, path: first.db.path, members: sorted, id: first.db.id, self: !!self }
  })
}

const coreOf = (wts: Worktree[]): CoreMember[] =>
  wts.flatMap((wt) => wt.databases.filter((d) => d.kind === 'core').map((db) => ({ wt, db })))

/** CLI の対象。slot をまたいでも同じファイルなら 1 つにする。 */
export function coreGroups(view: SlotsView | null): CoreGroup[] {
  return groupCore(coreOf(view?.worktrees ?? []))
}

/**
 * slot の core.db を、多いほう（同じ数なら dashboard を含むほう）を共有とし、ほかを「だけ別」とする。
 * 共有にしたつもりで 1 つのアプリだけ .env を直し忘れた、を見つけるため。
 */
export function slotCore(view: SlotsView | null, slot: number): { shared: CoreGroup | null; others: CoreGroup[] } {
  const groups = groupCore(coreOf(worktreesIn(view, slot)))
  const rank = (g: CoreGroup) => g.members.length * 10 + (g.members.some((m) => m.wt.app === 'dashboard') ? 1 : 0)
  const sorted = [...groups].sort((a, b) => rank(b) - rank(a) || byApp(a.members[0], b.members[0]))
  return { shared: sorted[0] ?? null, others: sorted.slice(1) }
}

export const appNames = (g: CoreGroup) => [...new Set(g.members.map((m) => m.wt.app))]

/** mypage と admin の api だけを見る。dashboard は画面を開いたときに読むだけで、開きっぱなしにしない。 */
export const liveApis = (g: CoreGroup) =>
  g.members.filter((m) => m.wt.app !== 'dashboard' && m.wt.api?.listening).map((m) => ({ app: m.wt.app, slot: m.wt.slot, port: m.wt.api!.port }))
