import type { ApiError, AppKey, OperationItem, ServiceId, ServiceStateKey, ServiceView, SlotsView, Worktree } from './api'
import { APPS, SLOTS, worktreesIn } from './slots'

export const labels = {
  off: '停止中',
  starting: '起動処理中',
  on: '稼働中',
  partial: '一部稼働',
  failed: '起動失敗',
  stopping: '停止処理中',
} as const

export type { ServiceId }
export type ServiceState = ServiceStateKey
export type Action = '起動' | '停止' | '再起動'
export const ACTION_KEY = { 起動: 'start', 停止: 'stop', 再起動: 'restart' } as const

export type Service = Omit<ServiceView, 'state'> & { state: ServiceState }
/** 操作できるのは、その slot にちょうど 1 つある mypage・admin の worktree だけ。dashboard と重なりは表示のみ。 */
export type SlotApp = { app: AppKey; wt: Worktree; api: Service; web: Service; operable: boolean }
export type SlotRow = { app: AppKey; list: Worktree[]; item: SlotApp | null }
export type SlotData = { n: number; rows: SlotRow[]; apps: SlotApp[] }

export type OperationRequest = { slot: number; ids: ServiceId[]; action: Action; worktrees: Partial<Record<AppKey, string>> }
/**
 * update はサーバーが返したサービスの状態、done は全ての対象の結果を 1 回、error は通信や要求の失敗。
 * accepted は、サーバーが操作を受け付けたあとの失敗か（受け付けていれば、状態は読み直すまでわからない）。
 */
export type OperationEvents = {
  update: (service: Service) => void
  done: (items: OperationItem[]) => void
  error: (error: ApiError, accepted: boolean) => void
}
export type RunOperation = (request: OperationRequest, events: OperationEvents) => () => void

export const busy = (s: ServiceState) => s === 'starting' || s === 'stopping'

export function appState(api: ServiceState, web: ServiceState): keyof typeof labels {
  if (busy(api)) return api
  if (busy(web)) return web
  if (api === web) return api
  return api === 'on' || web === 'on' ? 'partial' : 'failed'
}

/** 前の版の api の応答には services が無いので、ポートの待ち受けから作る。 */
function serviceOf(wt: Worktree, kind: 'api' | 'web'): Service {
  const id = `${wt.app}.${kind}` as ServiceId
  const found = wt.services?.find((s) => s.id === id)
  if (found) return found
  const port = wt[kind]
  const on = !!port?.listening
  return { id, port: port?.port ?? 0, state: on ? 'on' : 'off', managed: false, external: on, version: 0, runId: null, message: null, hasLog: false }
}

export function slotData(view: SlotsView | null): SlotData[] {
  return SLOTS.filter((n) => worktreesIn(view, n).length > 0).map((n) => {
    const rows = APPS.map((app) => {
      const list = worktreesIn(view, n, app)
      const wt = list[0]
      const item: SlotApp | null =
        list.length > 0
          ? { app, wt, api: serviceOf(wt, 'api'), web: serviceOf(wt, 'web'), operable: app !== 'dashboard' && list.length === 1 && wt.exists }
          : null
      return { app, list, item }
    })
    return { n, rows, apps: rows.flatMap((r) => (r.item ? [r.item] : [])) }
  })
}
