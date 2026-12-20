import { ApiError, apiGet, apiPost, operationPath, operationsPath, type OperationView, type ServiceId } from './api'
import { ACTION_KEY, type RunOperation } from './slotStatus'

export const OPERATION_POLL_MS = 700
// 一時的に読めないだけで操作を諦めないよう、続けて失敗したときだけ通信の失敗にする
const MAX_POLL_FAILURES = 4

/** 操作を送り、終わるまで結果を読み直す。解除してもサーバーの操作は止まらず、読むのをやめるだけ。 */
export const runOperation: RunOperation = (request, events) => {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  const seen = new Map<ServiceId, number>()

  const emit = (op: OperationView) => {
    for (const item of op.items) {
      const s = item.service
      if (seen.get(s.id) === s.version) continue
      seen.set(s.id, s.version)
      events.update(s)
    }
  }

  const follow = (op: OperationView) => {
    if (stopped) return
    emit(op)
    if (op.done) {
      events.done(op.items)
      return
    }
    timer = setTimeout(async () => {
      try {
        const next = await apiGet<OperationView>(operationPath(op.id))
        failures = 0
        follow(next)
      } catch (e) {
        if (stopped) return
        failures++
        const error = e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e))
        if (failures >= MAX_POLL_FAILURES || error.code === 'UNKNOWN_OPERATION') events.error(error, true)
        else follow({ ...op, items: [] })
      }
    }, OPERATION_POLL_MS)
  }

  apiPost<OperationView>(operationsPath(request.slot), {
    action: ACTION_KEY[request.action],
    targets: request.ids,
    worktrees: request.worktrees,
  }).then(follow, (e) => {
    if (!stopped) events.error(e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e)), false)
  })

  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
