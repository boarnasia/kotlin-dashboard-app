import { useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, dbRowsPath, dbTablesPath, type DbTables, type SlotsView, type TableRows } from '../api'
import { CloseIcon, CopyButton, CopyIcon, DbIcon, ErrorBox, NextIcon, PrevIcon, RefreshIcon, WarnIcon } from '../components'
import type { Route } from '../hash'
import { APPS, appNames, type CoreGroup, findDb, groupCore, selfCoreDb, slotCore, SLOTS, worktreesIn } from '../slots'

const PAGE = 100
const MASK = '••••••'

type Props = { view: SlotsView | null; route: Route; go: (r: Route, replace?: boolean) => void }
type Sort = { column: string | null; order: 'asc' | 'desc' }

const isTyping = (el: Element | null) => !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || (el as HTMLElement).isContentEditable)

function formatTime(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  const time = d.toLocaleTimeString('ja-JP', { hour12: false })
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('ja-JP')} ${time}`
}

// 数字（内部 ID など）と、1 行に収まる短い値は折り返さない
const LONG = 28
const isLong = (v: unknown) => typeof v !== 'number' && !/^-?\d+(\.\d+)?$/.test(display(v)) && display(v).length > LONG

function display(v: unknown): string {
  return typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)
}

export function DbTab({ view, route, go }: Props) {
  const fallback = selfCoreDb(view)
  const requested = findDb(view, route.dbId)
  const missing = !!view && !!route.dbId && !requested
  const current = requested ?? fallback
  const dbId = current?.db.id ?? null

  const [tables, setTables] = useState<DbTables | null>(null)
  const [tablesError, setTablesError] = useState<unknown>(null)
  const [rows, setRows] = useState<TableRows | null>(null)
  const [rowsError, setRowsError] = useState<unknown>(null)
  const [offset, setOffset] = useState(0)
  const [sort, setSort] = useState<Sort>({ column: null, order: 'asc' })
  const [tableFilter, setTableFilter] = useState('')
  const [rowFilter, setRowFilter] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const rowFilterRef = useRef<HTMLInputElement>(null)

  // slot の一覧を読み直しても DB の ID が同じなら、表の一覧と行を空にせず今の中身を残す
  const shownDb = useRef<string | null>(null)
  useEffect(() => {
    if (!dbId) return
    let stale = false
    if (shownDb.current !== dbId) {
      setTables(null)
      setRows(null)
    }
    shownDb.current = dbId
    setTablesError(null)
    apiGet<DbTables>(dbTablesPath(dbId)).then((t) => !stale && setTables(t), (e) => !stale && setTablesError(e))
    return () => {
      stale = true
    }
  }, [dbId, reloadKey])

  const tableNames = tables?.items.map((t) => t.name) ?? []
  const table = route.table && tableNames.includes(route.table) ? route.table : tableNames.includes('member') ? 'member' : tableNames[0]

  useEffect(() => {
    setOffset(0)
    setSort({ column: null, order: 'asc' })
    setRowFilter('')
    setSelected(null)
  }, [dbId, table])

  useEffect(() => {
    if (!dbId || !table || !tables) return
    let stale = false
    setRowsError(null)
    apiGet<TableRows>(dbRowsPath(dbId, table, { limit: PAGE, offset, sort: sort.column, order: sort.order })).then(
      (r) => !stale && setRows(r),
      (e) => {
        if (stale) return
        setRows(null)
        setRowsError(e)
      },
    )
    return () => {
      stale = true
    }
  }, [dbId, table, tables, offset, sort])

  const filtered = useMemo(() => {
    if (!rows) return []
    const f = rowFilter.trim().toLowerCase()
    const all = rows.rows.map((r, i) => ({ r, i }))
    if (!f) return all
    return all.filter(({ r }) => r.some((v, j) => !rows.columns[j]?.masked && v !== null && display(v).toLowerCase().includes(f)))
  }, [rows, rowFilter])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(document.activeElement)) return
      if (e.key === '/') {
        e.preventDefault()
        rowFilterRef.current?.focus()
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && filtered.length > 0) {
        e.preventDefault()
        const pos = filtered.findIndex((x) => x.i === selected)
        const next = e.key === 'ArrowDown' ? Math.min(filtered.length - 1, pos + 1) : Math.max(0, pos === -1 ? 0 : pos - 1)
        setSelected(filtered[next].i)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [filtered, selected])

  if (!view) return <p>読み込み中…</p>
  if (!current) return <ErrorBox error={new Error('見せられる DB がありません。スロットの画面で worktree を確かめてください')} />

  const slot = current.wt.slot
  const { shared, others } = slot
    ? slotCore(view, slot)
    : { shared: groupCore(current.wt.databases.filter((d) => d.kind === 'core').map((db) => ({ wt: current.wt, db })))[0] ?? null, others: [] as CoreGroup[] }
  const coreRows: { group: CoreGroup; label: string; off: boolean }[] = [
    ...(shared ? [{ group: shared, label: shared.members.length > 1 ? `slot ${slot} で共有` : `slot ${slot ?? '不正'} · ${appNames(shared).join('・')}`, off: false }] : []),
    ...others.map((g) => ({ group: g, label: `slot ${slot} · ${appNames(g).join('・')} だけ別`, off: true })),
  ]
  const currentGroup = coreRows.find((r) => r.group.members.some((m) => m.db.id === current.db.id))?.group
  const open = (id: string, t?: string) => go({ screen: 'db', dbId: id, table: t })
  const pickSlot = (n: number) => {
    const list = worktreesIn(view, n).sort((a, b) => APPS.indexOf(a.app) - APPS.indexOf(b.app))
    const db = list[0]?.databases[0]
    if (db) open(db.id)
  }
  const tf = tableFilter.trim().toLowerCase()
  const shownTables = tables?.items.filter((t) => !tf || t.name.toLowerCase().includes(tf)) ?? []
  const selRow = rows && selected !== null ? rows.rows[selected] : null
  const rowJson = (r: unknown[]) => JSON.stringify(Object.fromEntries(rows!.columns.map((c, j) => [c.name, c.masked ? null : r[j]])), null, 2)
  const sortBy = (name: string) => {
    setOffset(0)
    setSort((s) => (s.column === name ? { column: name, order: s.order === 'asc' ? 'desc' : 'asc' } : { column: name, order: 'asc' }))
  }
  const sortLabel = sort.column ? `${sort.column} ${sort.order === 'desc' ? '↓' : '↑'}` : 'rowid ↑'

  return (
    <div className="flex flex-wrap items-start gap-4">
      {missing && (
        <div role="alert" className="warnbox basis-full">選んでいた DB（{route.dbId}）は一覧にありません。dashboard の core.db を開いています。</div>
      )}
      <aside aria-label="DB と表" className="flex w-full flex-col gap-3.5 md:w-auto md:max-w-[280px] md:flex-[1_1_260px]">
        <div className="panel flex flex-col gap-2.5 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">slot</span>
            <div className="seg" role="group" aria-label="slot を選ぶ">
              {SLOTS.map((n) => {
                const has = worktreesIn(view, n).some((w) => w.databases.length > 0)
                return (
                  <button key={n} type="button" disabled={!has} aria-pressed={slot === n} title={has ? `slot ${n}` : `slot ${n} に worktree はありません`} onClick={() => pickSlot(n)}>
                    {n}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex flex-col gap-0.5" aria-label="DB の一覧">
            {coreRows.map(({ group, label, off }) => (
              <div key={group.realPath}>
                <div className={`grp ${off ? 'off' : ''}`}>{label}</div>
                <button
                  type="button"
                  className="src"
                  aria-current={group.members.some((m) => m.db.id === current.db.id)}
                  aria-label={`${appNames(group).join('・')} の core.db`}
                  title={group.path}
                  onClick={() => open(group.id, route.table)}
                >
                  <span className={off ? 'text-warn' : undefined}><DbIcon /></span>
                  <span className="mono text-xs">core.db</span>
                  {!group.members[0].db.exists && <span className="muted text-[11px]">無い</span>}
                  <span className="who">
                    {group.members.map((m) => (
                      <span key={m.db.id} className={m.wt.api?.listening ? 'live' : undefined} title={m.wt.api?.listening ? `${m.wt.app} の api 起動中（${m.wt.api.port}）` : `${m.wt.app} の api 停止`}>
                        {m.wt.app === 'dashboard' ? 'dash' : m.wt.app}
                      </span>
                    ))}
                  </span>
                </button>
              </div>
            ))}
            {(slot ? worktreesIn(view, slot) : [current.wt])
              .filter((w) => w.databases.some((d) => d.kind !== 'core'))
              .sort((a, b) => APPS.indexOf(a.app) - APPS.indexOf(b.app))
              .map((w) => (
                <div key={w.path}>
                  <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-0.5 text-[11px] font-semibold text-muted">
                    <span className={w.api?.listening ? 'dot on' : 'dot off'} aria-hidden="true" />
                    {w.app}
                    <span className="mono text-[10px] font-normal">{w.branch}</span>
                  </div>
                  {w.databases.filter((d) => d.kind !== 'core').map((d) => (
                    <button key={d.id} type="button" className="src" aria-current={d.id === current.db.id} aria-label={`${w.app} の ${d.file}`} onClick={() => open(d.id, route.table)}>
                      <DbIcon />
                      <span className="mono text-xs">{d.file}</span>
                      <span className="muted ml-auto text-[11px]">
                        {!d.exists ? '無い' : d.kind === 'mypage' ? 'カート・セッション' : d.kind === 'admin' ? '監査・セッション' : ''}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
          </div>
          {shared && others.map((g) => (
            <div key={g.realPath} role="alert" className="flex flex-col gap-2">
              <div className="note">
                <WarnIcon size={14} />
                <div className="min-w-0">
                  <div className="font-semibold">slot {slot} の {appNames(g).join('・')} は、ほかのアプリと違う core.db を見ています</div>
                  <div className="break-all">
                    {appNames(g).join('・')}: <code title={g.path}>{g.path}</code>
                    <br />
                    ほか: <code title={shared.path}>{shared.path}</code>
                  </div>
                  <div className="mt-1.5">{appNames(g).join('・')} の <code>.env</code> の <code>CORE_DB_PATH</code> を、ほかと同じパスにしてください。</div>
                </div>
              </div>
              <CopyButton className="btn self-start" value={`CORE_DB_PATH=${shared.path}`} title={`CORE_DB_PATH=${shared.path}`}><CopyIcon />直す行をコピー（CORE_DB_PATH=…）</CopyButton>
            </div>
          ))}
        </div>

        <div className="panel flex flex-col gap-2 p-3">
          <label htmlFor="tf" className="text-xs font-semibold">表 <span className="muted font-normal">{tables ? `${tables.items.length} 個` : ''}</span></label>
          <input id="tf" className="input" type="search" placeholder="表の名前で絞る" value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} />
          <div className="flex max-h-[520px] flex-col gap-px overflow-y-auto" aria-label="表の一覧">
            {!tables && !tablesError && <p role="status" className="muted m-0 px-2.5 py-1 text-xs">読み込み中…</p>}
            {shownTables.map((t) => (
              <button key={t.name} type="button" className="tbl" aria-current={t.name === table} onClick={() => open(current.db.id, t.name)}>
                <span className="mono text-xs">{t.name}</span>
                <span className="cnt">{t.rowCount}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section aria-label="行" className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <nav aria-label="場所" className="mono flex flex-wrap items-center gap-1.5 text-[13px]">
            <span className="muted">slot {slot ?? '不正'}</span><span className="muted">/</span>
            <span className="muted">{currentGroup && currentGroup.members.length > 1 ? '共有' : current.wt.app}</span><span className="muted">/</span>
            <span className="muted">{current.db.file}</span><span className="muted">/</span>
            <strong className="text-[15px]">{table ?? '—'}</strong>
          </nav>
          <span className="rounded border border-line-strong px-1.5 text-[11px] font-semibold text-ink-2">読み取り専用</span>
          <span className="muted text-xs">
            {rows ? `${rows.total} 行 · ${rows.columns.length} 列 · ` : ''}ファイルの更新 {formatTime(tables?.file.modifiedAt ?? current.db.modifiedAt)}
          </span>
          <div className="flex min-w-0 items-center gap-1.5 md:ml-auto">
            <span className="mono muted max-w-[360px] truncate text-[11px]" title={current.db.path}>{current.db.path}</span>
            <span className="rounded bg-hover px-1.5 text-[11px] text-muted" title="パスの出どころ">{current.db.source === 'env' ? '.env' : '既定'}</span>
            <CopyButton className="btn icon-btn" value={current.db.path} label="パスをコピー"><CopyIcon /></CopyButton>
            <button type="button" className="btn" onClick={() => setReloadKey((k) => k + 1)}><RefreshIcon size={13} />読み直す</button>
          </div>
        </div>

        <ErrorBox error={tablesError ?? rowsError} />

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="rf" className="sr-only">この頁の行を絞る</label>
          <input id="rf" ref={rowFilterRef} className="input max-w-[420px] flex-[1_1_280px]" type="search" placeholder="この頁の行を絞る（どの列でも）" value={rowFilter} onChange={(e) => setRowFilter(e.target.value)} />
          <span className="muted text-xs">
            並べ替え: 列の名前を押す（今は <code>{sortLabel}</code>）· <span className="kbd">/</span> で絞り込み · <span className="kbd">↑↓</span> で行を移る
          </span>
          {rows && (
            <div className="ml-auto flex items-center gap-1.5 text-xs">
              <span className="mono">{rows.total === 0 ? '0' : `${rows.offset + 1}–${rows.offset + rows.rows.length}`} / {rows.total}</span>
              <button type="button" className="btn icon-btn" aria-label={`前の ${PAGE} 行`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}><PrevIcon /></button>
              <button type="button" className="btn icon-btn" aria-label={`次の ${PAGE} 行`} disabled={offset + PAGE >= rows.total} onClick={() => setOffset(offset + PAGE)}><NextIcon /></button>
            </div>
          )}
        </div>

        {!rows && !tablesError && !rowsError && (
          <div role="status" className="panel muted p-6 text-[13px]">{tables && !table ? 'この DB に表はありません。' : '読み込み中…'}</div>
        )}

        {rows && (
          <div className="flex flex-wrap items-start gap-3">
            <div className="panel max-h-[640px] min-w-0 flex-[999_1_480px] overflow-auto">
              <table className="data-grid pick" aria-label={`${rows.table} の行`}>
                <thead>
                  <tr>
                    <th scope="col" className="text-right">#</th>
                    {rows.columns.map((c) => (
                      <th key={c.name} scope="col" aria-sort={sort.column === c.name ? (sort.order === 'asc' ? 'ascending' : 'descending') : undefined}>
                        {c.masked ? (
                          <span>{c.name}</span>
                        ) : (
                          <button type="button" className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 font-semibold text-ink" onClick={() => sortBy(c.name)}>
                            {c.name}
                            <span className="muted font-normal">{sort.column === c.name ? (sort.order === 'asc' ? '↑' : '↓') : ''}</span>
                          </button>
                        )}
                        <span className="ty">{c.type}{c.masked ? ' · 隠す' : ''}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(({ r, i }) => (
                    <tr key={i} aria-selected={selected === i} onClick={() => setSelected(i)}>
                      <td className="rn">{rows.offset + i + 1}</td>
                      {r.map((v, j) =>
                        rows.columns[j]?.masked ? (
                          <td key={j} className="mask" title="隠しています">{MASK}</td>
                        ) : v === null ? (
                          <td key={j} className="null">null</td>
                        ) : (
                          <td key={j} title={display(v)}>{display(v)}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && <p className="muted m-0 p-6 text-[13px]">{rows.rows.length === 0 ? 'この表に行はありません。' : '絞り込みに合う行はありません。'}</p>}
            </div>

            {selRow && selected !== null && (
              <aside aria-label="選んだ行" className="panel min-w-0 max-w-[440px] flex-[1_1_420px] px-4 py-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <h2 className="m-0 text-sm">行 {rows.offset + selected + 1}</h2>
                  <div className="flex gap-1.5">
                    <CopyButton value={rowJson(selRow)}>JSON でコピー</CopyButton>
                    <button type="button" className="btn icon-btn" aria-label="閉じる" onClick={() => setSelected(null)}><CloseIcon /></button>
                  </div>
                </div>
                <div className="kv">
                  {rows.columns.map((c, j) => {
                    const v = selRow[j]
                    return [
                      <div key={`${c.name}-k`} className="k" title={c.name}>{c.name}</div>,
                      <div key={`${c.name}-v`} className={c.masked ? 'v mask' : v === null ? 'v null' : isLong(v) ? 'v long' : 'v'} title={c.masked || v === null ? undefined : display(v)}>
                        {c.masked ? '（隠す）' : v === null ? 'null' : display(v)}
                      </div>,
                      <div key={`${c.name}-c`}>
                        {!c.masked && <CopyButton className="copy-icon" value={v === null ? 'null' : display(v)} label={`${c.name} をコピー`}><CopyIcon size={12} /></CopyButton>}
                      </div>,
                    ]
                  })}
                </div>
                <p className="muted mt-2.5 mb-0 text-[11px]">パスワードのハッシュの列は、API が値を返しません。</p>
              </aside>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
