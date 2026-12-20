export const labels = {
  off: '停止中',
  starting: '起動処理中',
  on: '稼働中',
  partial: '一部稼働',
  failed: '起動失敗',
  stopping: '停止処理中',
} as const

import type { AppKey } from './api'

export type ServiceState = Exclude<keyof typeof labels, 'partial'>
export type Action = '起動' | '停止' | '再起動'
export type ServiceId = `${AppKey}.${'api' | 'web'}`
export type Service = { id: ServiceId; port: number; state: ServiceState; log?: string }
export type SlotApp = { app: AppKey; branch: string; path: string; url: string; api: Service; web: Service }
export type SlotData = { n: number; apps: SlotApp[]; shared: boolean }
export type RunOperation = (
  slot: number,
  ids: ServiceId[],
  action: Action,
  report: (id: ServiceId, state: ServiceState, log?: string) => void,
) => () => void

export const busy = (s: ServiceState) => s === 'starting' || s === 'stopping'

export function appState(api: ServiceState, web: ServiceState): keyof typeof labels {
  if (busy(api)) return api
  if (busy(web)) return web
  if (api === web) return api
  return api === 'on' || web === 'on' ? 'partial' : 'failed'
}
