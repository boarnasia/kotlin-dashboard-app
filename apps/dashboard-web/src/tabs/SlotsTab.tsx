import { useEffect, useState } from 'react'
import { apiGet, type AppKey, type SeedAccountList, type SlotsView, type Worktree } from '../api'
import type { MailState } from '../App'
import { BranchIcon, CopyButton, CopyIcon, CopyValue, DbIcon, ErrorBox, ExternalIcon, LinkIcon, MailIcon, RefreshIcon, WarnIcon } from '../components'
import type { Route } from '../hash'
import { APPS, apiPortPattern, appNames, cellState, createCommand, shortPath, slotCore, SLOTS, startCommand, STATE_LABEL, webPortPattern, worktreesIn } from '../slots'

type Props = { view: SlotsView | null; error: unknown; reload: () => void; go: (r: Route) => void; mail?: MailState }

const STATE_COLOR = { up: 'text-accent', partial: 'text-warn', down: 'text-muted' } as const

function PortBox({ name, port, listening }: { name: string; port: number; listening: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-md bg-page px-2 py-1.5 text-xs">
      <span className={listening ? 'dot on' : 'dot off'} aria-hidden="true" />
      <span>{name}</span>
      <code>{port}</code>
      <span className="muted ml-auto">{listening ? '起動中' : '停止'}</span>
    </div>
  )
}

function WorktreeCell({ view, wt, duplicates, go }: { view: SlotsView; wt: Worktree; duplicates: Worktree[]; go: Props['go'] }) {
  const state = cellState(wt)
  const firstDb = wt.databases[0]
  return (
    <div className="cell min-w-0 flex-1" aria-label={`slot ${wt.slot} の ${wt.app}`}>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="muted text-[11px] font-semibold">{wt.app}</div>
          <div className="flex min-w-0 items-center gap-1.5 font-semibold">
            <span className="shrink-0 text-muted"><BranchIcon /></span>
            <span className="mono min-w-0 truncate text-[13px]" title={wt.branch ?? undefined}>{wt.branch ?? `detached ${wt.head?.slice(0, 7) ?? ''}`}</span>
          </div>
          <div data-testid="worktree-path" className="mono muted min-w-0 truncate text-[11px]" title={wt.path}>{shortPath(view, wt.path)}</div>
        </div>
        <span className={`shrink-0 text-xs font-semibold whitespace-nowrap ${STATE_COLOR[state]}`}>{STATE_LABEL[state]}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {wt.api && <PortBox name="api" {...wt.api} />}
        {wt.web && <PortBox name="web" {...wt.web} />}
      </div>
      {duplicates.length > 1 && (
        <div role="alert" className="warnbox text-xs">
          <WarnIcon size={14} />
          <div>
            同じ slot に {wt.app} の worktree が {duplicates.length} つあります。待ち受けがどちらのものかはわかりません。
            <ul className="mono mt-1 break-all">{duplicates.map((d) => <li key={d.path} title={d.path}>{shortPath(view, d.path)}</li>)}</ul>
          </div>
        </div>
      )}
      {!wt.exists && <p className="text-xs text-warn">worktree のディレクトリがありません（git worktree prune で消せます）</p>}
      <div className="mt-auto flex flex-wrap gap-1.5">
        {state === 'up' ? (
          <a className="btn pri" href={wt.url ?? '#'} target="_blank" rel="noreferrer">開く<ExternalIcon /></a>
        ) : (
          <CopyButton value={startCommand(wt)} title={startCommand(wt)}><CopyIcon />起動コマンドをコピー</CopyButton>
        )}
        {firstDb && <button type="button" className="btn" onClick={() => go({ screen: 'db', dbId: firstDb.id })}>DB を見る</button>}
        {wt.url && <CopyButton className="btn icon-btn" value={wt.url} label="URL をコピー" title={`${wt.url} をコピー`}><LinkIcon /></CopyButton>}
      </div>
    </div>
  )
}

function QuickLogin() {
  const [list, setList] = useState<SeedAccountList | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    apiGet<SeedAccountList>('/api/seed-accounts').then(setList, setError)
  }, [])

  const member = list?.users.find((u) => u.displayNumber === 'M-000001')
  const staff = list?.staff.find((s) => s.displayNumber === 'S-000001')
  const logins = [
    member && { app: 'mypage', email: member.email, pass: member.password },
    staff && { app: 'admin', email: staff.email, pass: staff.password },
  ].filter((l): l is { app: string; email: string; pass: string } => !!l)

  return (
    <section aria-labelledby="quick" className="mt-2 flex flex-wrap gap-3">
      <h2 id="quick" className="m-0 basis-full text-sm font-semibold">すぐログインする（seed のアカウント）</h2>
      <ErrorBox error={error} />
      {logins.map((l) => (
        <div key={l.app} className="panel flex min-w-0 flex-[1_1_380px] flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3">
          <span className="w-16 font-semibold">{l.app}</span>
          <span className="flex-auto"><CopyValue value={l.email} label={`${l.app} の ${l.email} をコピー`} /></span>
          <CopyValue value={l.pass} label={`${l.app} のパスワードをコピー`} />
          <CopyButton value={`${l.email}\n${l.pass}`} label={`${l.app} のメールとパスワードをコピー`}>メールとパスワードをコピー</CopyButton>
        </div>
      ))}
    </section>
  )
}

/** core.db を共有しているか（分かれていれば警告）と、Mailpit の tag:slot-N の件数。 */
function SlotBadges({ view, n, mail, go }: { view: SlotsView; n: number; mail?: MailState; go: Props['go'] }) {
  const { shared, others } = slotCore(view, n)
  const count = mail?.list?.messages.filter((m) => m.slot === n).length
  return (
    <div className="mt-1.5 flex flex-col items-start gap-1 max-md:mt-0 max-md:ml-auto max-md:flex-row max-md:flex-wrap max-md:justify-end">
      {others.length > 0 ? (
        <span className="chip warn px-1.5 py-0.5 text-[11px] whitespace-normal" role="note" title={others.map((g) => `${appNames(g).join('・')}: ${g.path}`).join('\n')}>core.db が {others.length + 1} つに分かれています</span>
      ) : shared && shared.members.length > 1 ? (
        <span className="chip items-start bg-hover px-1.5 py-0.5 text-[11px] whitespace-normal text-ink-2" title={shared.path}><span className="mt-0.5 shrink-0"><DbIcon size={12} /></span><span>core.db 共有 · {appNames(shared).length} アプリ</span></span>
      ) : null}
      {count !== undefined && (
        <button type="button" className={`chip mail px-1.5 py-0.5 text-[11px] ${count === 0 ? 'zero' : ''}`} title={`Mailpit の tag:slot-${n}`} onClick={() => go({ screen: 'mail', mailSlot: n })}>
          <MailIcon size={12} />メール {count}
        </button>
      )}
    </div>
  )
}

export function SlotsTab({ view, error, reload, go, mail }: Props) {
  const valid = view?.worktrees.filter((w) => w.slotValid) ?? []
  const used = SLOTS.filter((n) => worktreesIn(view, n).length > 0)
  const free = SLOTS.filter((n) => !used.includes(n))
  const invalid = view?.worktrees.filter((w) => !w.slotValid) ?? []
  const listening = valid.reduce((n, w) => n + (w.api?.listening ? 1 : 0) + (w.web?.listening ? 1 : 0), 0)
  const otherWarnings = view?.warnings.filter((w) => w.code !== 'DUPLICATE_SLOT') ?? []

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[22px] font-bold">スロット</h1>
          <p className="muted mt-1 mb-0">3 つのリポジトリの worktree を、<code>.env</code> の <code>LOCAL_SLOT</code> で並べています。ポートは 5 秒ごとに確かめます。</p>
        </div>
        <div className="flex items-center gap-2">
          {view && <span className="muted text-xs">worktree {view.worktrees.length} つ · 起動中 {listening} / {valid.length * 2} プロセス</span>}
          <button type="button" className="btn" onClick={reload}><RefreshIcon />今すぐ確かめる</button>
        </div>
      </div>

      {view != null && error != null && <ErrorBox error={error} />}
      {!view && !error && <p>読み込み中…</p>}

      {view && (
        <div role="table" aria-label="スロットとアプリ" className="flex min-w-0 flex-col gap-3">
          <div role="row" className="hidden flex-wrap gap-3 px-0.5 md:flex">
            <div role="columnheader" className="flex-[0_0_96px]" />
            {APPS.map((app) => (
              <div key={app} role="columnheader" className="flex min-w-0 flex-[1_1_300px] items-baseline gap-2">
                <span className="font-semibold">{app}</span>
                <span className="mono muted text-[11px]">api {apiPortPattern(app)} · web {webPortPattern(app)}</span>
              </div>
            ))}
          </div>

          {used.map((n) => (
            <div key={n} role="row" aria-label={`slot ${n}`} className="flex flex-wrap items-stretch gap-3">
              <div role="rowheader" className="flex flex-[0_0_96px] flex-col justify-center gap-0.5 pl-0.5 max-md:flex-[1_0_100%] max-md:flex-row max-md:items-baseline max-md:gap-2">
                <span className="text-[28px] leading-none font-bold tabular-nums">{n}</span>
                <span className="muted text-xs">slot</span>
                {view.self.slot === n && <span className="mt-1.5 self-start rounded bg-accent-soft px-1.5 text-[11px] font-semibold text-accent max-md:mt-0 max-md:self-auto">この画面</span>}
                <SlotBadges view={view} n={n} mail={mail} go={go} />
              </div>
              {APPS.map((app: AppKey) => {
                const list = worktreesIn(view, n, app)
                return (
                  <div key={app} role="cell" className="flex min-w-0 flex-[1_1_300px]">
                    {list.length > 0 ? (
                      <WorktreeCell view={view} wt={list[0]} duplicates={list} go={go} />
                    ) : (
                      <div className="cell empty min-w-0 flex-1 items-start justify-center gap-2" aria-label={`slot ${n} の ${app}`}>
                        <span className="muted text-[13px]">{app} の worktree なし</span>
                        <CopyButton value={createCommand(view, app, n)} title={createCommand(view, app, n)}><CopyIcon />作るコマンドをコピー</CopyButton>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}

          {free.length > 0 && (
            <div role="row" className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border border-dashed border-line-dash px-4 py-3">
              <span role="rowheader" className="font-semibold">slot {free.join('・')}</span>
              <span role="cell" className="muted flex-[1_1_280px] text-[13px]">どのリポジトリにも worktree がありません。worktree を作って <code>.env</code> に <code>LOCAL_SLOT</code> を書くと、ここに並びます。</span>
              <CopyButton value={APPS.map((a) => createCommand(view, a, free[0])).join('\n')}><CopyIcon />slot {free[0]} を作るコマンドをコピー</CopyButton>
            </div>
          )}
        </div>
      )}

      {(invalid.length > 0 || otherWarnings.length > 0) && (
        <section aria-label="警告" className="flex flex-col gap-2">
          {otherWarnings.map((w, i) => (
            <div key={i} role="alert" className="warnbox"><WarnIcon /><span><code>{w.code}</code> {w.message}</span></div>
          ))}
          {invalid.map((w) => (
            <div key={w.path} role="alert" className="warnbox">
              <WarnIcon />
              <span className="min-w-0">{w.app} の <code className="break-all" title={w.path}>{shortPath(view, w.path)}</code> の <code>LOCAL_SLOT</code> が不正です（今の値: <code>{w.slotRaw}</code>）。1〜5 にしてください。</span>
            </div>
          ))}
        </section>
      )}

      <QuickLogin />

      <p className="muted m-0 text-xs">worktree は <code>kotlin-mypage-app</code>・<code>kotlin-admin-app</code>・<code>kotlin-dashboard-app</code> の <code>git worktree list</code> から探します。同じ slot に 2 つあるときは、そのマスに警告を出します。</p>
    </div>
  )
}
