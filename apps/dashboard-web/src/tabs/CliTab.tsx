import { useEffect, useState } from 'react'
import { apiGet, apiPost, type CliCommand, type CliRunResult, type SettingsResponse } from '../api'
import { buttonClass, Cell, ErrorBox, Table } from '../components'

const GROUPS = [
  { id: 'db', label: 'DB' },
  { id: 'seed', label: 'seed' },
  { id: 'list', label: '一覧（--actor S-000006 で読む）' },
] as const

type Entry = { id: number; commandId: string; result?: CliRunResult; error?: unknown }

function DataView({ data }: { data: unknown }) {
  const items = (data as { items?: unknown })?.items
  if (Array.isArray(items) && items.length > 0 && items.every((i) => i && typeof i === 'object')) {
    const keys = [...new Set(items.flatMap((i) => Object.keys(i as object)))]
    const meta = Object.entries(data as object).filter(([k]) => k !== 'items')
    return (
      <div className="space-y-1">
        {meta.length > 0 && <p className="text-xs text-gray-600">{meta.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('　')}</p>}
        <Table label="data.items" head={keys} rows={items.map((i) => keys.map((k) => <Cell value={(i as Record<string, unknown>)[k]} />))} />
      </div>
    )
  }
  return <pre className="overflow-x-auto rounded bg-gray-100 p-2 text-xs">{JSON.stringify(data, null, 2)}</pre>
}

function ResultView({ entry }: { entry: Entry }) {
  if (entry.error) return <ErrorBox error={entry.error} />
  const r = entry.result!
  const ok = r.exitCode === 0
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <code className="rounded bg-gray-100 px-1">core-cli {r.args.join(' ')}</code>
        <span className={ok ? 'text-green-700' : 'font-semibold text-red-700'}>終了コード {r.exitCode}</span>
        <span className="text-gray-500">{r.durationMs} ms</span>
      </div>
      {r.output.ok ? (
        <DataView data={r.output.data} />
      ) : (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <div className="font-semibold">{r.output.error?.code}</div>
          <div>{r.output.error?.message}</div>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-xs text-gray-600">生の JSON</summary>
        <pre className="overflow-x-auto rounded bg-gray-100 p-2 text-xs">{JSON.stringify(r.output, null, 2)}</pre>
        {r.stderr && <pre className="overflow-x-auto rounded bg-gray-100 p-2 text-xs">{r.stderr}</pre>}
      </details>
    </div>
  )
}

function ConfirmDialog({ dbPath, onCancel, onConfirm }: { dbPath: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="db reset の確認" className="fixed inset-0 flex items-center justify-center bg-black/40">
      <div className="max-w-lg space-y-3 rounded bg-white p-5 shadow-lg">
        <h2 className="font-bold">core.db を作り直しますか</h2>
        <p className="text-sm">core.db の全てのデータが消え、マイグレーションを最初から適用し直します。元には戻せません。</p>
        <p className="text-sm">対象: <code>{dbPath}</code></p>
        <div className="flex justify-end gap-2">
          <button className={buttonClass} onClick={onCancel}>取り消す</button>
          <button className="rounded bg-red-600 px-3 py-1 text-sm text-white hover:bg-red-700" onClick={onConfirm}>作り直す</button>
        </div>
      </div>
    </div>
  )
}

export function CliTab() {
  const [commands, setCommands] = useState<CliCommand[] | null>(null)
  const [dbPath, setDbPath] = useState('（CORE_DB_PATH が未設定）')
  const [params, setParams] = useState<Record<string, Record<string, string>>>({})
  const [running, setRunning] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<CliCommand | null>(null)
  const [history, setHistory] = useState<Entry[]>([])
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    apiGet<{ items: CliCommand[] }>('/api/cli/commands').then((r) => setCommands(r.items), setError)
    apiGet<SettingsResponse>('/api/settings').then(
      (s) => {
        const db = s.items.find((i) => i.name === 'CORE_DB_PATH')?.value
        if (db) setDbPath(db)
      },
      () => {},
    )
  }, [])

  const run = async (c: CliCommand, confirm = false) => {
    const raw = params[c.id] ?? {}
    const body: { params: Record<string, string>; confirm?: boolean } = {
      params: Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== '')),
    }
    if (confirm) body.confirm = true
    setRunning(c.id)
    const entry: Entry = { id: Date.now(), commandId: c.id }
    try {
      entry.result = await apiPost<CliRunResult>(`/api/cli/commands/${c.id}/runs`, body)
    } catch (e) {
      entry.error = e
    } finally {
      setRunning(null)
    }
    setHistory((h) => [entry, ...h].slice(0, 10))
  }

  const press = (c: CliCommand) => (c.requiresConfirm ? setConfirming(c) : run(c))

  if (error) return <ErrorBox error={error} />
  if (!commands) return <p>読み込み中…</p>

  return (
    <div className="flex gap-4">
      <div className="w-96 shrink-0 space-y-4">
        {GROUPS.map((g) => (
          <fieldset key={g.id} className="rounded border border-gray-200 bg-white p-3">
            <legend className="px-1 text-sm font-semibold">{g.label}</legend>
            <div className="space-y-2">
              {commands.filter((c) => c.group === g.id).map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-2">
                  <button
                    className={`${buttonClass} ${c.requiresConfirm ? 'border-red-300 text-red-700' : ''}`}
                    disabled={running !== null}
                    onClick={() => press(c)}
                  >
                    {c.label}
                  </button>
                  {c.params.map((p) => (
                    <label key={p.name} className="flex items-center gap-1 text-xs text-gray-600">
                      {p.name}
                      <input
                        aria-label={`${c.id} の ${p.name}`}
                        className="w-20 rounded border border-gray-300 px-1 py-0.5"
                        placeholder={p.kind === 'int' ? String(p.default) : p.example}
                        value={params[c.id]?.[p.name] ?? ''}
                        onChange={(e) => setParams((s) => ({ ...s, [c.id]: { ...s[c.id], [p.name]: e.target.value } }))}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </fieldset>
        ))}
        {running && <p role="status" className="text-sm text-gray-600">{running} を実行中…</p>}
      </div>
      <div className="min-w-0 flex-1 space-y-4">
        {history.length === 0 && <p className="text-sm text-gray-600">左のボタンでコマンドを実行すると、結果がここに出ます。</p>}
        {history.map((e, i) => (
          <section key={e.id} aria-label={i === 0 ? '直近の結果' : `${e.commandId} の結果`} className="rounded border border-gray-200 bg-white p-3">
            <h3 className="mb-2 text-sm font-semibold">{e.commandId}</h3>
            <ResultView entry={e} />
          </section>
        ))}
      </div>
      {confirming && (
        <ConfirmDialog
          dbPath={dbPath}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const c = confirming
            setConfirming(null)
            run(c, true)
          }}
        />
      )}
    </div>
  )
}
