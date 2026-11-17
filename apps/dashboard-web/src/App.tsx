import { useEffect, useState } from 'react'
import { ApiError, apiGet, type SettingsResponse } from './api'
import { ErrorBox } from './components'
import { AccountsTab } from './tabs/AccountsTab'
import { CliTab } from './tabs/CliTab'
import { DbTab } from './tabs/DbTab'
import { DemoTab } from './tabs/DemoTab'

const TABS = [
  { id: 'demo', label: 'デモの手順' },
  { id: 'cli', label: 'CLI' },
  { id: 'db', label: 'core.db' },
  { id: 'accounts', label: 'seed のアカウント' },
] as const

type TabId = (typeof TABS)[number]['id']

function tabFromHash(): TabId {
  const id = window.location.hash.replace(/^#/, '')
  return TABS.find((t) => t.id === id)?.id ?? 'demo'
}

const STATUS_LABEL = { missing: '未設定', not_found: '見つからない', ok: '使える' } as const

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
    <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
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
  )
}

export function App() {
  const [tab, setTab] = useState<TabId>(tabFromHash)

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const select = (id: TabId) => {
    window.location.hash = id
    setTab(id)
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white px-6 py-3">
        <h1 className="text-lg font-bold">kotlin dashboard <span className="text-sm font-normal text-gray-500">手元の開発用（データは架空）</span></h1>
        <nav role="tablist" className="mt-2 flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => select(t.id)}
              className={`rounded-t px-3 py-1 text-sm ${tab === t.id ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main className="space-y-4 px-6 py-4">
        <SettingsBanner />
        <section role="tabpanel">
          {tab === 'demo' && <DemoTab />}
          {tab === 'cli' && <CliTab />}
          {tab === 'db' && <DbTab />}
          {tab === 'accounts' && <AccountsTab />}
        </section>
      </main>
    </div>
  )
}
