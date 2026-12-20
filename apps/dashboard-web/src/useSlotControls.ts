import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppKey, OperationItem } from './api'
import { busy, labels, type Action, type RunOperation, type Service, type ServiceId, type SlotData } from './slotStatus'

export type Notice = { key: number; tone: 'info' | 'warn' | 'error'; text: string }
type Override = { service: Service; pending: boolean }

const MAX_NOTICES = 5
let noticeKey = 0

function itemNotice(n: number, item: OperationItem): Omit<Notice, 'key'> | null {
  const where = `slot ${n} の ${item.id}`
  if (item.result === 'failed') return { tone: 'error', text: `${where}: ${item.message ?? labels[item.service.state]}` }
  if (item.result === 'rejected') return { tone: 'warn', text: `${where}: ${item.message ?? '操作できませんでした'}` }
  if (item.result === 'skipped' && item.message) return { tone: 'info', text: `${where}: ${item.message}` }
  return null
}

/**
 * 一覧（5 秒ごとに読み直す）と、操作の結果を突き合わせる。操作中の対象と、一覧より新しい version の結果は一覧で上書きしない。
 * 古い一覧の応答で、起動処理中や稼働中を巻き戻さないため。
 */
export function useSlotControls(slot: SlotData, run: RunOperation, onSettled?: () => void) {
  const incoming = useMemo(() => new Map(slot.apps.flatMap((a) => [a.api, a.web]).map((s) => [s.id, s])), [slot])
  const [overrides, setOverrides] = useState(() => new Map<ServiceId, Override>())
  const [notices, setNotices] = useState<Notice[]>([])
  const jobs = useRef(new Set<() => void>())
  const settled = useRef(onSettled)
  settled.current = onSettled

  useEffect(() => {
    const pending = jobs.current
    return () => {
      pending.forEach((cancel) => cancel())
      pending.clear()
    }
  }, [])

  const services = useMemo(() => {
    const merged = new Map<ServiceId, Service>()
    incoming.forEach((s, id) => {
      const o = overrides.get(id)
      merged.set(id, o && (o.pending || o.service.version > s.version) ? o.service : s)
    })
    return merged
  }, [incoming, overrides])

  const operable = slot.apps.filter((a) => a.operable)
  const all = operable.flatMap((a) => [a.api.id, a.web.id])
  const stateOf = (id: ServiceId) => services.get(id)!.state
  const pendingOf = (id: ServiceId) => !!overrides.get(id)?.pending

  const notify = (list: Omit<Notice, 'key'>[]) => {
    if (list.length) setNotices((prev) => [...prev, ...list.map((x) => ({ ...x, key: ++noticeKey }))].slice(-MAX_NOTICES))
  }
  const dismiss = (key: number) => setNotices((prev) => prev.filter((x) => x.key !== key))

  function operate(ids: ServiceId[], action: Action) {
    if (ids.some((id) => !all.includes(id) || busy(stateOf(id)) || pendingOf(id))) return
    const external = ids.filter((id) => services.get(id)!.external)
    const targets = ids.filter((id) => {
      if (action === '起動') return stateOf(id) !== 'on'
      if (services.get(id)!.external) return false
      return action === '再起動' || stateOf(id) === 'on'
    })
    if (action !== '起動' && external.length) {
      notify([{ tone: 'warn', text: `slot ${slot.n} の ${external.join('・')} は dashboard の外で起動したので、${action}しません。起動した端末で止めてください` }])
    }
    if (!targets.length) return

    const worktrees: Partial<Record<AppKey, string>> = {}
    for (const a of operable) if (targets.some((id) => id.startsWith(`${a.app}.`))) worktrees[a.app] = a.wt.path

    setOverrides((prev) => {
      const next = new Map(prev)
      for (const id of targets) {
        const cur = services.get(id)!
        const state = action === '起動' || cur.state !== 'on' ? 'starting' : 'stopping'
        next.set(id, { service: { ...cur, state, message: null }, pending: true })
      }
      return next
    })

    const put = (list: Service[], pending: boolean) =>
      setOverrides((prev) => {
        const next = new Map(prev)
        for (const s of list) {
          const o = next.get(s.id)
          // 遅れて届いた古い結果で、新しい状態を巻き戻さない
          if (o && !o.pending && o.service.version > s.version) continue
          next.set(s.id, { service: s, pending })
        }
        return next
      })
    const release = (ids: ServiceId[], revert: boolean) =>
      setOverrides((prev) => {
        const next = new Map(prev)
        for (const id of ids) {
          const o = next.get(id)
          if (!o) continue
          if (revert) next.delete(id)
          else next.set(id, { ...o, pending: false })
        }
        return next
      })

    let cancel: () => void = () => {}
    let finished = false
    const finish = () => {
      finished = true
      jobs.current.delete(cancel)
      settled.current?.()
    }
    cancel = run(
      { slot: slot.n, ids: targets, action, worktrees },
      {
        update: (s) => put([s], true),
        done: (items) => {
          put(items.map((i) => i.service), false)
          release(targets.filter((id) => !items.some((i) => i.id === id)), true)
          notify(items.map((i) => itemNotice(slot.n, i)).filter((x): x is Omit<Notice, 'key'> => !!x))
          finish()
        },
        error: (e, accepted) => {
          // 受け付ける前なら何も動いていないので元に戻し、受け付けたあとなら一覧を読み直して確かめる
          release(targets, !accepted)
          notify([{
            tone: 'error',
            text: accepted
              ? `slot ${slot.n} の操作の結果を読めませんでした（${e.code}）。状態を読み直します`
              : `slot ${slot.n} の${action}を送れませんでした（${e.code}）: ${e.message}`,
          }])
          finish()
        },
      },
    )
    if (!finished) jobs.current.add(cancel)
  }

  return { all, stateOf, pendingOf, operate, services, notices, dismiss }
}
