import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, apiGet, type SettingsResponse, type SlotsView } from './api'
import { Dot, ErrorBox, Logo, WarnIcon } from './components'
import { formatHash, parseHash, SCREENS, type Route } from './hash'
import { ago } from './slots'
import { AccountsTab } from './tabs/AccountsTab'
import { CliTab } from './tabs/CliTab'
import { DbTab } from './tabs/DbTab'
import { DemoTab } from './tabs/DemoTab'
import { SlotsTab } from './tabs/SlotsTab'

const STATUS_LABEL = { missing: '未設定', not_found: '見つからない', ok: '使える' } as const
export const POLL_MS = 5000

function SettingsBanner() {
  const [settings, setSettings] = useState<SettingsResponse | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    apiGet<SettingsResponse>('/api/settings').then(setSettings, setError)
  }, [])

  if (error) return <ErrorBox error={error instanceof ApiError ? error : new ApiError(0, 'API_UNREACHABLE', String(error))} />
  const problems = settings?.items.filter((s) => s.status !== 'ok') ?? []
  if (problems.length === 0) return null
  return (
    <div role="status" className="warnbox">
      <WarnIcon />
      <div>
        <div className="font-semibold">設定に問題があります（リポジトリの根の .env を直して api を起動し直してください）</div>
        <ul className="mt-1 list-disc pl-5">
          {problems.map((p) => (
            <li key={p.name}>
              <code>{p.name}</code>: {STATUS_LABEL[p.status]}
              {p.value && <> — <code>{p.value}</code></>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** スロットの画面が見えていて、ブラウザのタブも見えている間だけ 5 秒ごとに読み直す。 */
function useSlots(polling: boolean, screenKey: string) {
  const [view, setView] = useState<SlotsView | null>(null)
  const [error, setError] = useState<unknown>(null)
  const inFlight = useRef(false)

  const load = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      setView(await apiGet<SlotsView>('/api/slots'))
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    load()
  }, [load, screenKey])

  useEffect(() => {
    if (!polling) return
    let timer: ReturnType<typeof setInterval> | undefined
    const start = () => {
      clearInterval(timer)
      timer = setInterval(load, POLL_MS)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        load()
        start()
      } else {
        clearInterval(timer)
      }
    }
    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [polling, load])

  return { view, error, load }
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))
  const { view, error, load } = useSlots(route.screen === 'slots', route.screen)
  const now = useNow()

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback((next: Route, replace = false) => {
    const hash = formatHash(next)
    if (replace) window.history.replaceState(null, '', hash)
    else if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    setRoute(next)
  }, [])

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-w-0 max-w-[1360px] flex-wrap items-center gap-x-6 px-4 sm:px-6">
          <div className="flex h-14 items-center gap-2.5">
            <Logo />
            <span className="text-[15px] font-bold">kotlin dashboard</span>
            {view && (
              <span className="mono rounded-full border border-line px-2 text-[11px] text-muted" title={`この dashboard は slot ${view.self.slot} で動いています`}>
                slot {view.self.slot}
              </span>
            )}
          </div>
          {/* 電話の幅で 2 行に折り返すと縦に場所を取るので、1 行のまま横にスクロールさせる */}
          <nav className="nav -mx-4 flex min-w-0 flex-auto flex-nowrap overflow-x-auto px-4 max-sm:basis-full sm:mx-0 sm:px-0" aria-label="画面">
            {SCREENS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                aria-current={route.screen === s.id ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  go({ screen: s.id })
                }}
              >
                {s.label}
              </a>
            ))}
          </nav>
          {view && (
            <div className="flex items-center gap-3.5 pb-2 text-xs whitespace-nowrap text-muted sm:pb-0" aria-label="Caddy">
              <span className="inline-flex items-center gap-1.5">
                <Dot on={view.caddy.listening} />
                {view.caddy.listening ? 'Caddy 443 待受中' : 'Caddy 443 は待ち受けていません'}
              </span>
              <span>{ago(view.checkedAt, now)}</span>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto flex min-w-0 max-w-[1360px] flex-col gap-4 px-4 pt-5 pb-12 sm:px-6">
        <SettingsBanner />
        {error != null && !view && <ErrorBox error={error} />}
        {route.screen === 'slots' && <SlotsTab view={view} error={error} reload={load} go={go} />}
        {route.screen === 'db' && <DbTab view={view} route={route} go={go} />}
        {route.screen === 'cli' && <CliTab view={view} />}
        {route.screen === 'accounts' && <AccountsTab view={view} />}
        {route.screen === 'demo' && <DemoTab />}
      </main>
    </div>
  )
}
