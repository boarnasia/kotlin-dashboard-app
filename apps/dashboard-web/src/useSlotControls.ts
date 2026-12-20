import { useEffect, useRef, useState } from 'react'
import { busy, type Action, type RunOperation, type ServiceId, type SlotData } from './slotStatus'

export function useSlotControls(slot: SlotData, run: RunOperation) {
  const [services, setServices] = useState(
    () => new Map(slot.apps.flatMap((app) => [app.api, app.web]).map((service) => [service.id, service])),
  )
  const jobs = useRef(new Set<() => void>())
  useEffect(() => {
    const pending = jobs.current
    return () => {
      pending.forEach((cancel) => cancel())
      pending.clear()
    }
  }, [])

  const all = slot.apps.filter((a) => a.app !== 'dashboard').flatMap((a) => [a.api.id, a.web.id])
  const stateOf = (id: ServiceId) => services.get(id)!.state

  function operate(ids: ServiceId[], action: Action) {
    if (ids.some((id) => !all.includes(id) || busy(stateOf(id)))) return
    const targets = ids.filter(
      (id) => action === '再起動' || (action === '停止' ? stateOf(id) === 'on' : stateOf(id) !== 'on'),
    )
    if (!targets.length) return

    const remaining = new Set(targets)
    let cancel: (() => void) | undefined
    cancel = run(slot.n, targets, action, (id, state, log) => {
      if (!remaining.has(id)) return
      setServices((prev) => new Map(prev).set(id, { ...prev.get(id)!, state, log }))
      if (!busy(state)) remaining.delete(id)
      if (!remaining.size && cancel) jobs.current.delete(cancel)
    })
    if (remaining.size) jobs.current.add(cancel)
  }

  return { all, stateOf, operate, services }
}
