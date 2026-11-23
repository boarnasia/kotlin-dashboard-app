import { useEffect, useState } from 'react'
import { apiGet, apiPost, type CliCommand, type CliRunResult, type SlotsView } from '../api'
import { Cell, ErrorBox, Table, WarnIcon } from '../components'
import { appNames, type CoreGroup, coreGroups, liveApis } from '../slots'

const GROUPS = [
  { id: 'flow', label: 'よく使う流れ' },
  { id: 'db', label: 'DB' },
  { id: 'seed', label: 'seed' },
  { id: 'list', label: '一覧（--actor S-000006 で読む）' },
] as const

// 画面案の表示。CLI のコマンドの形を大きく出し、何をするかを下に添える
const SHOW: Record<string, { t: string; d: string }> = {
  'db-reset-seed': { t: '作り直して seed を入れる', d: 'db reset --yes → seed all を続けて実行します' },
  'db-status': { t: 'db status', d: '適用済みの migration を見る' },
  'db-migrate': { t: 'db migrate', d: '無ければ作り、足りない migration を当てる' },
  'db-reset': { t: 'db reset --yes', d: '中身を消して作り直す' },
  'seed-all': { t: 'seed all', d: '会員・管理者・商品・お知らせを入れる' },
  'user-list': { t: 'user list', d: '会員' },
  'item-list': { t: 'item list', d: '商品' },
  'order-list': { t: 'order list', d: '注文' },
  'notice-list': { t: 'notice list', d: 'お知らせ' },
  'notice-visible': { t: 'notice visible', d: '公開中' },
  'stock-history': { t: 'stock history', d: '在庫の履歴' },
}
const show = (c: CliCommand) => SHOW[c.id] ?? { t: c.label, d: '' }

type Target = CoreGroup
type Entry = {
  id: number
  command: CliCommand
  params: Record<string, string>
  target: Target | null
  at: Date
  result?: CliRunResult
  error?: unknown
}

/** 同じファイルを指す core.db は 1 つの対象にする。dashboard 自身を含むもの、slot、アプリの順。 */
function coreTargets(view: SlotsView | null): Target[] {
  const slotOf = (t: Target) => t.members[0].wt.slot ?? 9
  return coreGroups(view).sort((a, b) => Number(b.self) - Number(a.self) || slotOf(a) - slotOf(b))
}

const slotText = (t: Target) => {
  const slots = [...new Set(t.members.map((m) => (m.wt.slotValid ? m.wt.slot : null)))]
  return slots.length === 1 && slots[0] !== null ? `slot ${slots[0]}` : slots.every((n) => n !== null) ? `slot ${slots.join('・')}` : 'slot 不正'
}

const targetLabel = (t: Target) => {
  if (t.members.length > 1) return `${slotText(t)} の共有の core.db（${appNames(t).join('・')}）${t.self ? '（CLI の既定）' : ''}`
  const { wt } = t.members[0]
  return `${slotText(t)} · ${wt.app}${t.self ? '（CLI の既定）' : ''}${wt.branch && !t.self ? ` · ${wt.branch}` : ''}`
}

const shortTarget = (e: Entry) => {
  const t = e.target
  if (t && t.members.length > 1) return `${slotText(t)} · 共有`
  const r = e.result?.target
  if (r) return `slot ${r.slot ?? '?'} · ${r.app}`
  return t ? `${slotText(t)} · ${t.members[0].wt.app}` : ''
}

const isScalar = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v)
const isObjectList = (v: unknown): v is Record<string, unknown>[] =>
  Array.isArray(v) && v.length > 0 && v.every((i) => i !== null && typeof i === 'object' && !Array.isArray(i))

function ObjectTable({ label, items }: { label: string; items: Record<string, unknown>[] }) {
  const keys = [...new Set(items.flatMap((i) => Object.keys(i)))]
  return <Table label={label} head={keys} rows={items.map((i) => keys.map((k) => <Cell value={i[k]} />))} />
}

/**
 * data の形は コマンドごとに違うので、値が文字や数字の項目は 1 行の要約に、オブジェクトの配列は表にする
 * （db status の migrations など）。ほかの形は整形した JSON で出し、生の JSON はボタンの中に残す。
 */
function DataView({ data, targetPath }: { data: unknown; targetPath?: string }) {
  if (isObjectList(data)) return <ObjectTable label="data" items={data} />
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return <pre className="m-0 overflow-x-auto p-3.5 text-xs">{JSON.stringify(data, null, 2)}</pre>
  }
  const entries = Object.entries(data as Record<string, unknown>)
  // 対象のパスは見出しの下に出しているので、同じ値の path は要約に重ねて出さない
  const scalars = entries.filter(([k, v]) => isScalar(v) && !(k === 'path' && v === targetPath))
  const lists = entries.filter(([, v]) => isObjectList(v)) as [string, Record<string, unknown>[]][]
  const rest = entries.filter(([, v]) => !isScalar(v) && !isObjectList(v))
  return (
    <div>
      {scalars.length > 0 && (
        <div aria-label="要約" className="muted px-3.5 py-2 text-xs break-all">
          {scalars.map(([k, v], i) => (
            <span key={k}>{i > 0 && ' · '}{k} <span className="mono text-ink">{v === null ? 'null' : String(v)}</span></span>
          ))}
        </div>
      )}
      {lists.map(([k, v]) => (
        <div key={k}>
          {k !== 'items' && <div className="mono muted border-t border-line-soft px-3.5 pt-2 pb-1 text-[11px] font-semibold">{k}</div>}
          <ObjectTable label={`data.${k}`} items={v} />
        </div>
      ))}
      {rest.length > 0 && (
        <pre className="m-0 overflow-x-auto border-t border-line-soft p-3.5 text-xs">{JSON.stringify(Object.fromEntries(rest), null, 2)}</pre>
      )}
      {entries.length === 0 && <div className="muted px-3.5 py-2 text-xs">data は空です</div>}
    </div>
  )
}

function ResultView({ entry, onAgain, busy }: { entry: Entry; onAgain: () => void; busy: boolean }) {
  const [raw, setRaw] = useState(false)
  if (entry.error) return <ErrorBox error={entry.error} />
  const r = entry.result!
  const ok = r.exitCode === 0
  return (
    <div className="panel overflow-hidden" role="region" aria-label="直近の結果">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-line px-3.5 py-3">
        <code className="rounded bg-hover px-1.5 py-0.5 text-[13px] break-all">core-cli {r.args.join(' ')}</code>
        <span className={`text-xs font-semibold ${ok ? 'text-accent' : 'text-warn'}`}>終了コード {r.exitCode}</span>
        <span className="mono muted text-[11px]">{r.durationMs.toLocaleString()} ms</span>
        <span className="muted text-xs">{shortTarget(entry)}</span>
        <div className="ml-auto flex gap-1.5">
          <button type="button" className="btn" disabled={busy} onClick={onAgain}>もう一度</button>
          <button type="button" className="btn" aria-pressed={raw} onClick={() => setRaw(!raw)}>生の JSON</button>
        </div>
      </div>
      {r.steps.length > 1 && (
        <ol aria-label="続けて実行したもの" className="m-0 list-none border-b border-line px-3.5 py-2 text-xs">
          {r.steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              <code>core-cli {s.args.join(' ')}</code>
              <span className={s.exitCode === 0 ? 'text-accent' : 'text-warn'}>終了コード {s.exitCode}</span>
            </li>
          ))}
        </ol>
      )}
      {r.target && <div className="mono muted px-3.5 pt-2 text-[11px] break-all">{r.target.path}</div>}
      {raw ? (
        <pre className="m-0 overflow-x-auto p-3.5 text-xs">{JSON.stringify(r.output, null, 2)}{r.stderr ? `\n\n${r.stderr}` : ''}</pre>
      ) : r.output.ok ? (
        <DataView data={r.output.data} targetPath={r.target?.path} />
      ) : (
        <div role="alert" className="errbox m-3.5">
          <div className="mono font-semibold">{r.output.error?.code}</div>
          <div>{r.output.error?.message}</div>
        </div>
      )}
    </div>
  )
}

function ConfirmDialog({ command, target, onCancel, onConfirm }: { command: CliCommand; target: Target | null; onCancel: () => void; onConfirm: () => void }) {
  const seed = command.id === 'db-reset-seed'
  return (
    <div role="dialog" aria-modal="true" aria-label={`${show(command).t} の確認`} className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="panel flex max-w-lg flex-col gap-3 p-5 shadow-lg">
        <h2 className="m-0 text-base font-bold">core.db を作り直しますか</h2>
        <p className="m-0 text-sm">
          core.db の全てのデータが消え、マイグレーションを最初から適用し直します{seed ? '。続けて seed all で会員・管理者・商品・お知らせを入れます' : ''}。元には戻せません。
        </p>
        {target && <p className="m-0 text-sm">対象: {targetLabel(target)}</p>}
        <code className="rounded bg-hover p-2 break-all">{target?.path ?? '（CORE_DB_PATH）'}</code>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onCancel}>取り消す</button>
          <button type="button" className="btn danger" onClick={onConfirm}>{seed ? '作り直して seed を入れる' : '作り直す'}</button>
        </div>
      </div>
    </div>
  )
}

export function CliTab({ view }: { view: SlotsView | null }) {
  const [commands, setCommands] = useState<CliCommand[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [params, setParams] = useState<Record<string, string>>({})
  const [running, setRunning] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<{ command: CliCommand; params: Record<string, string>; target: Target | null } | null>(null)
  const [history, setHistory] = useState<Entry[]>([])
  const [shown, setShown] = useState<number | null>(null)

  useEffect(() => {
    apiGet<{ items: CliCommand[] }>('/api/cli/commands').then((r) => setCommands(r.items), setError)
  }, [])

  const targets = coreTargets(view)
  const target = targets.find((t) => t.id === targetId) ?? targets.find((t) => t.self) ?? targets[0] ?? null
  const live = target ? liveApis(target) : []

  const paramsFor = (c: CliCommand) =>
    Object.fromEntries(c.params.map((p) => [p.name, params[p.name] ?? '']).filter(([, v]) => v !== '')) as Record<string, string>

  const run = async (command: CliCommand, p: Record<string, string>, t: Target | null, confirm = false) => {
    const body: { params: Record<string, string>; confirm?: boolean; target?: string } = { params: p }
    if (confirm) body.confirm = true
    // dashboard 自身の core.db は target を省き、api の設定の CORE_DB_PATH に任せる
    if (t && !t.self) body.target = t.id
    setRunning(command.id)
    const entry: Entry = { id: Date.now() + Math.random(), command, params: p, target: t, at: new Date() }
    try {
      entry.result = await apiPost<CliRunResult>(`/api/cli/commands/${command.id}/runs`, body)
    } catch (e) {
      entry.error = e
    } finally {
      setRunning(null)
    }
    setHistory((h) => [entry, ...h].slice(0, 30))
    setShown(entry.id)
  }

  const press = (command: CliCommand, p = paramsFor(command), t: Target | null = target) =>
    command.requiresConfirm ? setConfirming({ command, params: p, target: t }) : run(command, p, t)

  if (error) return <ErrorBox error={error} />
  if (!commands) return <p>読み込み中…</p>

  const current = history.find((e) => e.id === shown) ?? history[0]
  const listCommands = commands.filter((c) => c.group === 'list')
  const hasItem = listCommands.some((c) => c.params.some((p) => p.name === 'item'))

  const cmdButton = (c: CliCommand) => {
    const s = show(c)
    return (
      <button key={c.id} type="button" className={`cmd ${c.requiresConfirm ? 'warn' : ''}`} disabled={running !== null} onClick={() => press(c)} aria-label={s.t}>
        <span className="flex items-center gap-1.5">
          {/* 等幅はコマンドの名前だけ。「作り直して seed を入れる」のような文は本文の文字にする */}
          <span className={c.group === 'flow' ? 't prose' : 't'}>{s.t}</span>
          {c.group !== 'list' && <span className={`tag ${c.writes ? 'w' : 'r'}`}>{c.writes ? '書き込む' : '読む'}{c.requiresConfirm ? ' · 確認あり' : ''}</span>}
        </span>
        {s.d && <span className="d">{s.d}</span>}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5">
        <label htmlFor="target" className="font-semibold">対象の core.db</label>
        <select
          id="target"
          className="input h-[34px] w-full sm:w-auto sm:min-w-[280px]"
          value={target?.id ?? ''}
          onChange={(e) => setTargetId(e.target.value)}
        >
          {targets.map((t) => <option key={t.id} value={t.id}>{targetLabel(t)}</option>)}
        </select>
        <code className="muted min-w-0 flex-[1_1_320px] truncate" title={target?.path}>{target?.path ?? '（slot の一覧を読み込み中）'}</code>
        {live.length === 1 && (
          <div role="status" className="warnbox basis-full">
            <WarnIcon />
            <span>{live[0].app} の api が slot {live[0].slot} で起動中です（<code>{live[0].port}</code>）。書き込むコマンドを実行すると、開いている画面のデータが変わります。</span>
          </div>
        )}
        {live.length > 1 && (
          <div role="status" className="warnbox basis-full">
            <WarnIcon />
            <div>
              <div className="font-semibold">この core.db を {live.length} つの api が開いています</div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {live.map((a) => <span key={a.port} className="inline-flex items-center gap-1.5"><span className="dot on" aria-hidden="true" />{a.app} <code>{a.port}</code></span>)}
              </div>
              <div className="mt-1.5">書き込むコマンドを実行すると、開いている画面のデータが変わります。<code>db reset</code> の前に止めてください。</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-labelledby="cmds" className="flex w-full flex-col gap-3.5 md:w-auto md:max-w-[380px] md:flex-[1_1_320px]">
          <h2 id="cmds" className="m-0 text-sm font-bold">コマンド</h2>
          {GROUPS.map((g) => {
            const list = commands.filter((c) => c.group === g.id)
            if (list.length === 0) return null
            return (
              <div key={g.id} role="group" aria-label={g.label} className="flex flex-col gap-1.5">
                <div className="muted text-[11px] font-semibold">{g.label}</div>
                {g.id === 'list' ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">{list.map(cmdButton)}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {(['limit', 'offset'] as const).map((name) => {
                        const spec = list.flatMap((c) => c.params).find((p) => p.name === name)
                        return (
                          <label key={name} className="muted flex items-center gap-1">
                            {name}
                            <input className="input h-7 w-16 px-2 text-xs" value={params[name] ?? ''} placeholder={spec?.kind === 'int' ? String(spec.default) : ''} onChange={(e) => setParams((s) => ({ ...s, [name]: e.target.value }))} />
                          </label>
                        )
                      })}
                      {hasItem && (
                        <label className="muted flex items-center gap-1">
                          item（stock history）
                          <input className="input h-7 w-24 px-2 text-xs" value={params.item ?? ''} placeholder="I-000001" onChange={(e) => setParams((s) => ({ ...s, item: e.target.value }))} />
                        </label>
                      )}
                    </div>
                  </>
                ) : (
                  list.map(cmdButton)
                )}
              </div>
            )
          })}
          {running && <p role="status" className="muted m-0 text-sm">{running} を実行中…</p>}
        </section>

        <section aria-labelledby="out" className="flex min-w-0 flex-[999_1_560px] flex-col gap-2.5">
          <div className="flex items-baseline justify-between">
            <h2 id="out" className="m-0 text-sm font-bold">結果</h2>
            <span className="muted text-xs">この画面を開いている間だけ残します</span>
          </div>
          {!current && <p className="muted m-0 text-sm">左のボタンでコマンドを実行すると、結果がここに出ます。</p>}
          {current && <ResultView key={current.id} entry={current} busy={running !== null} onAgain={() => press(current.command, current.params, current.target)} />}
          {history.length > 0 && (
            <div className="panel overflow-hidden" aria-label="履歴">
              <div className="muted border-b border-line px-3.5 py-2 text-[11px] font-semibold">履歴</div>
              {history.map((e) => {
                const code = e.result ? e.result.exitCode : null
                return (
                  <button key={e.id} type="button" className="hist" aria-current={e.id === current?.id} onClick={() => setShown(e.id)}>
                    <span className={`w-[52px] font-semibold ${code === 0 ? 'text-accent' : 'text-warn'}`}>{code ?? '—'}</span>
                    <code className="flex-1">
                      {show(e.command).t}
                      {e.result && !e.result.output.ok && <span className="muted"> {e.result.output.error?.code}</span>}
                      {e.error instanceof Error && <span className="muted"> {(e.error as { code?: string }).code ?? e.error.message}</span>}
                    </code>
                    <span className="muted">{shortTarget(e)}</span>
                    <span className="mono muted">{e.result ? `${e.result.durationMs.toLocaleString()} ms` : ''}</span>
                    <span className="muted">{e.at.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {confirming && (
        <ConfirmDialog
          command={confirming.command}
          target={confirming.target}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const c = confirming
            setConfirming(null)
            run(c.command, c.params, c.target, true)
          }}
        />
      )}
    </div>
  )
}
