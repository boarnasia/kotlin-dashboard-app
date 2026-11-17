import { useEffect, useState } from 'react'
import { apiGet, type TableInfo, type TableRows } from '../api'
import { buttonClass, Cell, ErrorBox, Table } from '../components'

const PAGE = 100

export function DbTab() {
  const [tables, setTables] = useState<TableInfo[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)
  const [rows, setRows] = useState<TableRows | null>(null)
  const [error, setError] = useState<unknown>(null)

  const loadTables = () => {
    setError(null)
    apiGet<{ items: TableInfo[] }>('/api/db/tables').then((r) => setTables(r.items), setError)
  }

  useEffect(loadTables, [])

  useEffect(() => {
    if (!selected) return
    setError(null)
    apiGet<TableRows>(`/api/db/tables/${encodeURIComponent(selected)}/rows?limit=${PAGE}&offset=${offset}`).then(setRows, setError)
  }, [selected, offset])

  const open = (name: string) => {
    setRows(null)
    setOffset(0)
    setSelected(name)
  }

  return (
    <div className="flex gap-4">
      <aside className="w-56 shrink-0 space-y-2">
        <button className={buttonClass} onClick={loadTables}>読み直す</button>
        <ul aria-label="表の一覧" className="rounded border border-gray-200 bg-white text-sm">
          {tables?.map((t) => (
            <li key={t.name}>
              <button
                onClick={() => open(t.name)}
                aria-current={selected === t.name}
                className={`flex w-full justify-between px-2 py-1 text-left hover:bg-gray-100 ${selected === t.name ? 'bg-gray-200 font-semibold' : ''}`}
              >
                <span>{t.name}</span>
                <span className="text-gray-500">{t.rowCount}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">読み取り専用で開いています。パスワードのハッシュの列は隠します。</p>
      </aside>
      <div className="min-w-0 flex-1 space-y-2">
        <ErrorBox error={error} />
        {!selected && !error && <p className="text-sm text-gray-600">左の一覧から表を選んでください。</p>}
        {rows && (
          <>
            <div className="flex items-center gap-2 text-sm">
              <span className="font-semibold">{rows.table}</span>
              <span>{rows.total === 0 ? '0 行' : `${rows.offset + 1}〜${Math.min(rows.offset + rows.rows.length, rows.total)} / ${rows.total} 行`}</span>
              <button className={buttonClass} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>前へ</button>
              <button className={buttonClass} disabled={offset + PAGE >= rows.total} onClick={() => setOffset(offset + PAGE)}>次へ</button>
            </div>
            <Table
              label={rows.table}
              head={rows.columns.map((c) => <span title={c.type}>{c.name}</span>)}
              rows={rows.rows.map((r) => r.map((v, i) => (rows.columns[i]?.masked ? <span className="text-gray-500">（隠す）</span> : <Cell value={v} />)))}
            />
          </>
        )}
      </div>
    </div>
  )
}
