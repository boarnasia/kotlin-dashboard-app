import { useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, MAILPIT_URL, type MailDetail, type MailSummary, type SlotsView } from '../api'
import type { MailState } from '../App'
import { CopyButton, CopyIcon, Dot, ErrorBox, ExternalIcon, WarnIcon } from '../components'
import type { MailApp, Route } from '../hash'
import { SLOTS, slotCore } from '../slots'

type Props = { view: SlotsView | null; mail: MailState; route: Route; go: (r: Route, replace?: boolean) => void }

const APPS: MailApp[] = ['mypage', 'admin']
export const START_MAILPIT = 'docker compose -f ops/compose.yaml up -d mailpit'
const KIND_LABEL: Record<string, string> = { 'member-registered': '会員登録完了', 'order-placed': '注文確認' }
// 対象を DB の画面で開くときの表。core.db の表の名前
const KIND_TABLE: Record<string, string> = { 'member-registered': 'member', 'order-placed': 'orders' }

const isTyping = (el: Element | null) => !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || (el as HTMLElement).isContentEditable)

const JST = 'Asia/Tokyo'
const day = (t: number) => new Date(t).toLocaleDateString('ja-JP', { timeZone: JST })
const clock = (t: number, seconds: boolean) =>
  new Date(t).toLocaleTimeString('ja-JP', { timeZone: JST, hour12: false, hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) })

/** 一覧の時刻は日本時間。今日は秒まで、昨日は「昨日」、それより前は月日を付ける。 */
export function shortTime(iso: string | null, now: number): string {
  if (!iso) return '—'
  const t = Date.parse(iso)
  if (day(t) === day(now)) return clock(t, true)
  if (day(t) === day(now - 86_400_000)) return `昨日 ${clock(t, false)}`
  const d = new Date(t).toLocaleDateString('ja-JP', { timeZone: JST, month: 'numeric', day: 'numeric' })
  return `${d} ${clock(t, false)}`
}

function fullTime(iso: string | null): string {
  if (!iso) return '—'
  const t = Date.parse(iso)
  const d = new Date(t).toLocaleDateString('sv-SE', { timeZone: JST })
  return `${d} ${clock(t, true)}（日本時間）`
}

function agoText(iso: string | null, now: number): string {
  if (!iso) return ''
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return `${s} 秒前`
  if (s < 3600) return `${Math.floor(s / 60)} 分前`
  if (s < 86_400) return `${Math.floor(s / 3600)} 時間前`
  return `${Math.floor(s / 86_400)} 日前`
}

const addresses = (m: MailSummary) => m.to.map((a) => a.address).join(', ')
const jobText = (m: MailSummary) => (m.job ? `${m.job.type}${m.job.targetPublicId ? ` · 対象 ${m.job.targetPublicId}` : ''}` : '')
const jobCopy = (m: MailSummary) => (m.job ? [m.job.type, m.job.targetPublicId].filter(Boolean).join(' ') : '')

function MailpitDown({ message }: { message: string }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border border-[#E9B27A] bg-surface px-4 py-3.5">
      <Dot on={false} />
      <div className="min-w-0 flex-[1_1_360px]">
        <div className="font-semibold">Mailpit に繋がりません（127.0.0.1:8025）</div>
        <div className="muted text-[13px]">{message}</div>
        <div className="muted text-[13px]">mypage のメールのジョブは、送れない間は再試行を続けます。上限まで失敗すると止まり、core.db の <code>scheduled_tasks</code> に残ります。</div>
      </div>
      <CopyButton className="btn pri" value={START_MAILPIT}><CopyIcon />起動コマンドをコピー</CopyButton>
      <code className="muted basis-full text-[11px]">{START_MAILPIT}</code>
    </div>
  )
}

export function MailTab({ view, mail, route, go }: Props) {
  const [q, setQ] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [details, setDetails] = useState<Record<string, MailDetail | { error: unknown }>>({})
  const qRef = useRef<HTMLInputElement>(null)
  const slot = route.mailSlot ?? null
  const app = route.mailApp ?? null

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const all = mail.list?.messages ?? []
  const query = q.trim().toLowerCase()
  const pass = (m: MailSummary, ignore?: 'slot' | 'app') =>
    (ignore === 'slot' || slot === null || m.slot === slot) &&
    (ignore === 'app' || app === null || m.app === app) &&
    (!query || `${m.subject} ${addresses(m)}`.toLowerCase().includes(query))
  const shown = all.filter((m) => pass(m))
  const dupCount = useMemo(() => {
    const n = new Map<string, number>()
    for (const m of all) if (m.messageId) n.set(m.messageId, (n.get(m.messageId) ?? 0) + 1)
    return n
  }, [all])
  const dupOf = (m: MailSummary) => (m.messageId ? (dupCount.get(m.messageId) ?? 0) : 0)

  const selected = shown.find((m) => m.id === route.mailId) ?? shown[0] ?? null
  const to = (r: Partial<Route>, replace = false) =>
    go({ screen: 'mail', mailSlot: slot ?? undefined, mailApp: app ?? undefined, mailId: selected?.id, ...r }, replace)

  const selectedId = selected?.id
  useEffect(() => {
    if (!selectedId || details[selectedId]) return
    let stale = false
    apiGet<MailDetail>(`/api/mail/messages/${encodeURIComponent(selectedId)}`).then(
      (d) => !stale && setDetails((s) => ({ ...s, [selectedId]: d })),
      (e) => !stale && setDetails((s) => ({ ...s, [selectedId]: { error: e } })),
    )
    return () => {
      stale = true
    }
  }, [selectedId, details])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(document.activeElement)) return
      if (e.key === '/') {
        e.preventDefault()
        qRef.current?.focus()
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length > 0) {
        e.preventDefault()
        const pos = shown.findIndex((m) => m.id === selected?.id)
        const next = e.key === 'ArrowDown' ? Math.min(shown.length - 1, pos + 1) : Math.max(0, pos - 1)
        go({ screen: 'mail', mailSlot: slot ?? undefined, mailApp: app ?? undefined, mailId: shown[next].id }, true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [shown, selected, slot, app, go])

  const detail = selected ? details[selected.id] : undefined
  const loaded = detail && !('error' in detail) ? detail : null
  const coreDb = selected?.slot ? slotCore(view, selected.slot).shared : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-[22px] font-bold">メール</h1>
          <p className="muted mt-1 mb-0">手元の Mailpit に届いたメールです。外へは送っていません。<code>X-Tags</code> の slot とアプリで絞れます。</p>
        </div>
        <a className="btn" href={MAILPIT_URL} target="_blank" rel="noreferrer">Mailpit を開く<ExternalIcon /></a>
      </div>

      {mail.down && <MailpitDown message={(mail.error as Error).message} />}
      {!mail.down && mail.error != null && <ErrorBox error={mail.error} />}
      {!mail.list && mail.error == null && <p role="status">読み込み中…</p>}

      {mail.list && (
        <>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold">slot</span>
              <div className="seg cnt-seg" role="group" aria-label="slot で絞る">
                {[null, ...SLOTS].map((n) => {
                  const c = all.filter((m) => (n === null || m.slot === n) && pass(m, 'slot')).length
                  return (
                    <button key={n ?? 'all'} type="button" aria-pressed={slot === n} disabled={n !== null && c === 0} onClick={() => to({ mailSlot: n ?? undefined, mailId: undefined })}>
                      {n ?? 'すべて'}<span className="n">{c}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold">アプリ</span>
              <div className="seg cnt-seg" role="group" aria-label="アプリで絞る">
                {[null, ...APPS].map((a) => (
                  <button key={a ?? 'all'} type="button" aria-pressed={app === a} onClick={() => to({ mailApp: a ?? undefined, mailId: undefined })}>
                    {a ?? 'すべて'}<span className="n">{all.filter((m) => (a === null || m.app === a) && pass(m, 'app')).length}</span>
                  </button>
                ))}
              </div>
            </div>
            <label htmlFor="mq" className="sr-only">件名・宛先・番号で絞る</label>
            <input id="mq" ref={qRef} className="input max-w-[360px] flex-[1_1_240px]" type="search" placeholder="件名・宛先・番号で絞る（/）" value={q} onChange={(e) => setQ(e.target.value)} />
            <span className="muted ml-auto text-xs">{shown.length} / {all.length} 通</span>
          </div>

          <div className="flex flex-wrap items-start gap-4">
            <section aria-label="届いたメール" className="panel min-w-0 flex-[1_1_520px] overflow-hidden">
              <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-3 border-b border-line bg-hover px-3.5 py-2 text-xs font-semibold">
                <span>受けた時刻</span><span>件名・宛先</span>
              </div>
              {shown.map((m) => {
                const n = dupOf(m)
                return (
                  <button key={m.id} type="button" className="mrow" aria-current={m.id === selected?.id} onClick={() => to({ mailId: m.id }, true)}>
                    <span className="flex flex-col">
                      <span className="mono text-xs tabular-nums">{shortTime(m.receivedAt, now)}</span>
                      <span className="muted text-[11px]">{agoText(m.receivedAt, now)}</span>
                    </span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate font-semibold">{m.subject || '（件名なし）'}</span>
                        {n > 1 && <span className="dup" title="同じ Message-ID のメールがほかにもあります">同じ送信 ×{n}</span>}
                      </span>
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="mono muted mr-1 min-w-0 text-[11px] break-all">{addresses(m)}</span>
                        {m.slot && <span className="mtag">slot {m.slot}</span>}
                        {m.app && <span className="mtag app">{m.app}</span>}
                        {m.kind && <span className="mtag kind">{KIND_LABEL[m.kind] ?? m.kind}</span>}
                      </span>
                    </span>
                  </button>
                )
              })}
              {shown.length === 0 && <div className="muted px-4 py-7 text-center text-[13px]">{all.length === 0 ? 'Mailpit にメールはありません。' : '絞り込みに合うメールはありません。'}</div>}
              <div className="muted border-t border-[#EFEEE9] bg-[#FBFBF9] px-3.5 py-2 text-[11px]">
                新しい順 · Mailpit は 500 通を超えると古いものから消します · <span className="kbd">↑</span> <span className="kbd">↓</span> で移る
              </div>
            </section>

            {selected && (
              <aside aria-label="選んだメール" className="panel flex min-w-0 max-w-[560px] flex-[1_1_420px] flex-col gap-3.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="m-0 text-base [text-wrap:balance]">{selected.subject || '（件名なし）'}</h2>
                    <div className="muted text-xs">{fullTime(selected.receivedAt)}</div>
                  </div>
                  <a className="btn sm" href={MAILPIT_URL} target="_blank" rel="noreferrer">Mailpit で見る</a>
                </div>
                <div className="mkv">
                  <span className="k">差出人</span><span className="v">{selected.from?.address ?? '—'}</span><span />
                  <span className="k">宛先</span><span className="v">{addresses(selected) || '—'}</span><span />
                  <span className="k">Message-ID</span><span className="v">{loaded?.messageId ?? selected.messageId ?? '—'}</span>
                  {selected.messageId ? (
                    <CopyButton className="btn icon-btn h-[26px] w-[26px]" value={loaded?.messageId ?? selected.messageId} label="Message-ID をコピー" title="Message-ID をコピー"><CopyIcon size={12} /></CopyButton>
                  ) : <span />}
                  <span className="k">X-Tags</span><span className="v">{loaded?.xTags ?? selected.tags.join(', ')}</span><span />
                  {selected.job && (
                    <>
                      <span className="k">ジョブ</span><span className="v">{jobText(selected)}</span>
                      <CopyButton className="btn icon-btn h-[26px] w-[26px]" value={jobCopy(selected)} label="ジョブの種類と対象をコピー" title="ジョブの種類と対象をコピー"><CopyIcon size={12} /></CopyButton>
                    </>
                  )}
                </div>
                {dupOf(selected) > 1 && (
                  <div className="note" role="note">
                    <WarnIcon size={14} />
                    <span>同じ Message-ID のメールが {dupOf(selected)} 通あります。送った直後に記録が残らず、ジョブがもう一度動いたときに起きます（同じ送信の繰り返しです）。</span>
                  </div>
                )}
                <div>
                  <div className="mb-1.5 text-xs font-semibold">本文（text）</div>
                  {detail && 'error' in detail ? (
                    <ErrorBox error={detail.error} />
                  ) : (
                    <pre aria-label="本文" className="mono m-0 max-h-[360px] overflow-y-auto rounded-lg bg-page px-3.5 py-3 text-xs leading-[1.7] break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {!loaded ? '読み込み中…' : loaded.text ?? 'text の本文がありません。Mailpit で見てください。'}
                    </pre>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {coreDb && selected.kind && (
                    <button type="button" className="btn" onClick={() => go({ screen: 'db', dbId: coreDb.id, table: KIND_TABLE[selected.kind!] })}>core.db で対象を見る</button>
                  )}
                  {selected.to.length > 0 && <CopyButton value={addresses(selected)}>宛先をコピー</CopyButton>}
                </div>
              </aside>
            )}
          </div>
        </>
      )}

      <p className="muted m-0 text-xs">dashboard-api が 127.0.0.1:8025 の Mailpit の API を読みます（ブラウザから Mailpit へは直接繋ぎません）。ここから消したり送ったり、既読にしたりはしません。</p>
    </div>
  )
}
