import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, apiGet, serviceLogPath, type AppKey, type SeedAccountList, type ServiceLog, type SlotsView, type Worktree } from '../api'
import type { MailState } from '../App'
import { BranchIcon, CloseIcon, CopyButton, CopyIcon, CopyValue, DbIcon, ErrorBox, ExternalIcon, LinkIcon, MailIcon, RefreshIcon, WarnIcon } from '../components'
import type { Route } from '../hash'
import { runOperation } from '../slotOperations'
import { appNames, createCommand, shortPath, slotCore, SLOTS, startCommand } from '../slots'
import { appState, busy, labels, slotData, type RunOperation, type ServiceId, type SlotApp, type SlotData, type SlotRow } from '../slotStatus'
import { useSlotControls } from '../useSlotControls'
import './SlotsTab.css'

type Props = { view: SlotsView | null; error: unknown; reload: () => void; go: (r: Route) => void; mail?: MailState; run?: RunOperation }

export const HELP_PATH = '/slots/help'

const STATE_COLOR = {
  on: 'text-accent',
  off: 'text-muted',
  partial: 'text-warn',
  failed: 'text-danger',
  starting: 'text-accent',
  stopping: 'text-warn',
} as const

function Status({ state }: { state: keyof typeof labels }) {
  return (
    <span className={'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ' + STATE_COLOR[state]}>
      <span className={'dot ' + (state === 'off' ? 'off' : 'bg-current') + (state === 'starting' || state === 'stopping' ? ' animate-pulse' : '')} aria-hidden="true" />
      <a
        className="status-help"
        href={`${HELP_PATH}#state-${state}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${labels[state]}のヘルプを別タブで開く`}
        data-tip={`「${labels[state]}」の対処方法を別タブで開きます`}
      >
        {labels[state]}
      </a>
    </span>
  )
}

type LogTarget = { n: number; id: ServiceId }

/** ログはサーバーで伏せた行だけを出す。開くたびに読み、読めなければ理由と再試行を出す。 */
function LogDialog({ target, onClose }: { target: LogTarget | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [log, setLog] = useState<ServiceLog | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!target) return
    setLoading(true)
    setError(null)
    try {
      setLog(await apiGet<ServiceLog>(serviceLogPath(target.n, target.id)))
    } catch (e) {
      setLog(null)
      setError(e)
    } finally {
      setLoading(false)
    }
  }, [target])

  useEffect(() => {
    if (!target) return
    setLog(null)
    load()
    if (!dialog.current?.open) dialog.current?.showModal?.()
  }, [target, load])

  const close = () => {
    dialog.current?.close?.()
    onClose()
  }

  const noLog = error instanceof ApiError && error.code === 'NO_LOG'
  return (
    <dialog className="panel log-dialog" ref={dialog} onClose={onClose} aria-labelledby="log-title">
      <div className="flex items-start gap-3">
        <h2 id="log-title" className="m-0 text-base font-bold">
          {target ? `slot ${target.n} · ${target.id} のログ` : 'ログ'}
        </h2>
        <button type="button" className="btn icon-btn ml-auto" aria-label="ログを閉じる" onClick={close}><CloseIcon /></button>
      </div>
      {log && (
        <p className="muted my-2 text-xs">
          <code>{log.command}</code> · {labels[log.state]} · パスワード・トークン・メールアドレス・ホームのパスは伏せています
          {log.truncated && '（古い行は省いています）'}
        </p>
      )}
      {loading && <p role="status">ログを読み込んでいます…</p>}
      {noLog ? <p className="text-sm">{error instanceof ApiError ? error.message : ''}</p> : <ErrorBox error={error} />}
      {log && <pre className="mono log-body" tabIndex={0} aria-label="ログの本文">{log.lines.join('\n') || '（出力はまだありません）'}</pre>}
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn" onClick={load} disabled={loading}><RefreshIcon />読み直す</button>
        <button type="button" className="btn" onClick={close}>閉じる</button>
      </div>
    </dialog>
  )
}

function SlotPanel({ slot, view, go, mail, run, reload, current }: { slot: SlotData; view: SlotsView; go: Props['go']; mail?: MailState; run: RunOperation; reload: () => void; current: boolean }) {
  const { n } = slot
  const { all, stateOf, pendingOf, operate, services, notices, dismiss } = useSlotControls(slot, run, reload)
  const [logTarget, setLogTarget] = useState<LogTarget | null>(null)
  const svc = (id: ServiceId) => services.get(id)!

  function buttons(ids: ServiceId[], scope: string, bulk = false) {
    const active = ids.filter((i) => stateOf(i) === 'on').length
    const stoppable = ids.filter((i) => stateOf(i) === 'on' && !svc(i).external).length
    const pending = ids.some((i) => busy(stateOf(i)) || pendingOf(i))
    const target = bulk ? `${scope} の mypage と admin` : ids.length === 2 ? `${scope} の API と Web` : scope
    const wait = pending ? '処理が終わるまでお待ちください' : ''
    const externalNote = active > stoppable ? '（dashboard の外で起動したものは止めません）' : ''
    if (!ids.length) return <span className="muted text-xs">操作できるアプリがありません</span>
    return (
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={scope}>
        {(bulk || active < ids.length) && (
          <button
            type="button"
            data-tip={wait || (active === ids.length ? 'すべて稼働中です' : target + (active ? ' のうち、稼働していないサービスだけを起動します' : 'を起動します'))}
            className={'btn ' + (bulk ? '' : 'pri')}
            disabled={pending || active === ids.length}
            onClick={() => operate(ids, '起動')}
          >
            {bulk ? '一括起動' : active ? '残りを起動' : ids.length === 2 ? 'まとめて起動' : ids.every((i) => stateOf(i) === 'failed') ? '再試行' : '起動'}
          </button>
        )}
        {(bulk || active > 0) && (
          <button
            type="button"
            data-tip={wait || (!stoppable ? (active ? 'dashboard の外で起動したので止めません。起動した端末で止めてください' : '稼働中のサービスはありません') : target + 'を停止します' + externalNote + (bulk ? '。dashboard は稼働を続けます' : ''))}
            className="btn"
            disabled={pending || !stoppable}
            onClick={() => operate(ids, '停止')}
          >
            {bulk ? '一括停止' : ids.length === 2 ? 'まとめて停止' : '停止'}
          </button>
        )}
        {!bulk && active > 0 && (
          <button
            type="button"
            className={'btn ' + (ids.length === 1 ? 'icon-btn' : '')}
            data-tip={wait || (stoppable ? target + 'を停止してから起動します' + externalNote : 'dashboard の外で起動したので再起動しません')}
            aria-label={scope + 'を再起動'}
            disabled={pending || !stoppable}
            onClick={() => operate(ids, '再起動')}
          >
            <RefreshIcon />
            {ids.length === 2 && '再起動'}
          </button>
        )}
      </div>
    )
  }

  function emptyRow(row: SlotRow) {
    return (
      <div key={row.app} className="control-row" aria-label={`slot ${n} の ${row.app}`}>
        <strong>{row.app}</strong>
        <span className="muted text-[13px] control-span">{row.app} の worktree なし</span>
        <CopyButton value={createCommand(view, row.app, n)} title={createCommand(view, row.app, n)} tip={`${row.app} の worktree を slot ${n} に作るコマンドをコピーします`}>
          <CopyIcon />作るコマンドをコピー
        </CopyButton>
      </div>
    )
  }

  function row(r: SlotRow, item: SlotApp) {
    const { app, wt } = item
    const dashboard = app === 'dashboard'
    const ids = [item.api.id, item.web.id]
    const [api, web] = ids.map(stateOf)
    const state = appState(api, web)
    const command = startCommand({ ...wt, api: wt.api && { ...wt.api, listening: api === 'on' }, web: wt.web && { ...wt.web, listening: web === 'on' } })
    const firstDb = wt.databases[0]
    const duplicate = r.list.length > 1
    const meta = (
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <strong>{app}</strong>
          <Status state={state} />
        </div>
        <div className="mono flex min-w-0 items-center gap-1.5 font-semibold">
          <span className="shrink-0 text-muted"><BranchIcon /></span>
          <span className="min-w-0 truncate" title={wt.branch ?? undefined}>{wt.branch ?? `detached ${wt.head?.slice(0, 7) ?? ''}`}</span>
        </div>
        <div data-testid="worktree-path" className="mono muted min-w-0 truncate text-[11px]" title={wt.path}>{shortPath(view, wt.path)}</div>
      </div>
    )
    const cells = (['API', 'Web'] as const).map((name, j) => {
      const id = ids[j]
      const s = svc(id)
      const scope = `${app} ${name}`
      return (
        <div key={name} className="min-w-0 space-y-1.5" aria-label={`${scope} の欄`}>
          <div className="service-box">
            <span className="font-medium">{name}</span>
            <code>{s.port}</code>
            <Status state={s.state} />
          </div>
          {s.external && s.state === 'on' && !dashboard && <div className="muted text-[11px]">dashboard の外で起動</div>}
          {s.message && s.state === 'failed' && <div className="text-[11px] text-danger">{s.message}</div>}
          <div className="flex flex-wrap items-center gap-2">
            {item.operable && buttons([id], scope)}
            {!dashboard && s.hasLog && (
              <button
                type="button"
                data-tip={s.state === 'failed' ? `${scope} の起動に失敗した原因を確認します` : `${scope} の起動ログを見ます`}
                className={'log-link text-xs font-medium underline underline-offset-2 ' + (s.state === 'failed' ? 'text-danger' : 'text-ink-2')}
                onClick={() => setLogTarget({ n, id })}
              >
                ログを見る
              </button>
            )}
          </div>
        </div>
      )
    })
    const actions = dashboard ? (
      <span className="muted text-xs">表示のみ（この画面のアプリ）</span>
    ) : duplicate ? (
      <span className="text-xs text-warn">worktree が重なっているので操作できません</span>
    ) : !wt.exists ? (
      <span className="text-xs text-warn">worktree のディレクトリがありません</span>
    ) : (
      buttons(ids, app)
    )
    const links = (
      <div className="flex flex-wrap items-center gap-1.5">
        {web === 'on' && wt.url && (
          <a data-tip={`${app} の Web を別タブで開きます`} className="btn" href={wt.url} target="_blank" rel="noreferrer">開く<ExternalIcon /></a>
        )}
        {firstDb && (
          <button type="button" data-tip={`${app} の DB を DB の画面で開きます`} className="btn" onClick={() => go({ screen: 'db', dbId: firstDb.id })}>
            <DbIcon />DB を見る
          </button>
        )}
        {wt.url && (
          <CopyButton className="btn icon-btn" value={wt.url} label="URL をコピー" tip={`${app} の Web の URL をコピーします`}><LinkIcon /></CopyButton>
        )}
        {command && (
          <CopyButton className="btn icon-btn" value={command} label="起動コマンドをコピー" tip={`${app} の止まっている側の起動コマンドをコピーします。実行はしません`}><CopyIcon /></CopyButton>
        )}
      </div>
    )
    return (
      <div key={app} className="control-row" aria-label={`slot ${n} の ${app}`}>
        {meta}
        {cells}
        {actions}
        {links}
        {duplicate && (
          <div role="alert" className="warnbox control-span text-xs">
            <WarnIcon size={14} />
            <div>
              同じ slot に {app} の worktree が {r.list.length} つあります。待ち受けがどちらのものかわからないので、操作できません。
              <ul className="mono mt-1 break-all">{r.list.map((d) => <li key={d.path} title={d.path}>{shortPath(view, d.path)}</li>)}</ul>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <section aria-label={`slot ${n}`} className="panel">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="slot-label flex flex-wrap items-center gap-3">
          <strong className="text-base">slot {n}</strong>
          {current && <span className="rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">この画面</span>}
          <SlotBadges view={view} n={n} mail={mail} go={go} />
        </div>
        <span className="muted ml-auto text-xs" aria-live="polite">
          mypage・admin　{all.filter((id) => stateOf(id) === 'on').length} / {all.length} 稼働
        </span>
        {buttons(all, `slot ${n}`, true)}
      </div>
      {notices.length > 0 && (
        <ul className="notices" aria-label={`slot ${n} の操作の結果`} aria-live="polite">
          {notices.map((x) => (
            <li key={x.key} className={'notice ' + x.tone}>
              <span>{x.text}</span>
              <button type="button" className="btn icon-btn" aria-label="閉じる" onClick={() => dismiss(x.key)}><CloseIcon /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="control-row labels muted bg-page py-2 text-xs font-semibold" aria-hidden="true">
        {['アプリ / ブランチ', 'API', 'Web', 'アプリ全体', 'リンク・コピー'].map((x) => <span key={x}>{x}</span>)}
      </div>
      {slot.rows.map((r) => (r.item ? row(r, r.item) : emptyRow(r)))}
      <LogDialog target={logTarget} onClose={() => setLogTarget(null)} />
    </section>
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
          <CopyButton value={`${l.email}\n${l.pass}`} label={`${l.app} のメールとパスワードをコピー`} tip="ログイン用のメールとパスワードを改行で区切ってコピーします">メールとパスワードをコピー</CopyButton>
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
    <span className="flex flex-wrap items-center gap-1.5" aria-label={`slot ${n} の DB とメール`}>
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
    </span>
  )
}

export function SlotsTab({ view, error, reload, go, mail, run = runOperation }: Props) {
  const slots = slotData(view)
  const used = slots.map((s) => s.n)
  const free = SLOTS.filter((n) => !used.includes(n))
  const valid = view?.worktrees.filter((w) => w.slotValid) ?? []
  const invalid = view?.worktrees.filter((w) => !w.slotValid) ?? []
  const listening = valid.reduce((n, w: Worktree) => n + (w.api?.listening ? 1 : 0) + (w.web?.listening ? 1 : 0), 0)
  const otherWarnings = view?.warnings.filter((w) => w.code !== 'DUPLICATE_SLOT') ?? []

  return (
    <div className="slot-board with-help flex flex-col gap-5">
      <a className="btn pri help-link" href={HELP_PATH} target="_blank" rel="noopener noreferrer" data-tip="スロットの使い方を別タブで開きます">
        <span aria-hidden="true">?</span>ヘルプ
      </a>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[22px] font-bold">スロット</h1>
          <p className="muted mt-1 mb-0">
            3 つのリポジトリの worktree を <code>.env</code> の <code>LOCAL_SLOT</code> で並べ、mypage と admin の API・Web を起動・停止します。ポートは 5 秒ごとに確かめます。
          </p>
        </div>
        <div className="flex items-center gap-2">
          {view && <span className="muted text-xs">worktree {view.worktrees.length} つ · 起動中 {listening} / {valid.length * 2} プロセス</span>}
          <button type="button" className="btn" onClick={reload} data-tip="worktree とポートを今すぐ読み直します"><RefreshIcon />今すぐ確かめる</button>
        </div>
      </div>

      {view != null && error != null && <ErrorBox error={error} />}
      {!view && !error && <p>読み込み中…</p>}

      {view && slots.map((slot) => (
        <SlotPanel key={slot.n} slot={slot} view={view} go={go} mail={mail} run={run} reload={reload} current={view.self.slot === slot.n} />
      ))}

      {view && free.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[10px] border border-dashed border-line-dash px-4 py-3" aria-label="空いている slot">
          <span className="font-semibold">slot {free.join('・')}</span>
          <span className="muted flex-[1_1_280px] text-[13px]">どのリポジトリにも worktree がありません。worktree を作って <code>.env</code> に <code>LOCAL_SLOT</code> を書くと、ここに並びます。</span>
          <CopyButton tip={`3 アプリの worktree を slot ${free[0]} に作るコマンドをコピーします`} value={(['mypage', 'admin', 'dashboard'] as AppKey[]).map((a) => createCommand(view, a, free[0])).join('\n')}>
            <CopyIcon />slot {free[0]} を作るコマンドをコピー
          </CopyButton>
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
              <span className="min-w-0">{w.app} の <code className="break-all" title={w.path}>{shortPath(view, w.path)}</code> の <code>LOCAL_SLOT</code> が不正です（今の値: <code>{w.slotRaw}</code>）。1〜5 にしてください。操作の対象にもなりません。</span>
            </div>
          ))}
        </section>
      )}

      <QuickLogin />

      <p className="muted m-0 text-xs">
        worktree は <code>kotlin-mypage-app</code>・<code>kotlin-admin-app</code>・<code>kotlin-dashboard-app</code> の <code>git worktree list</code> から探します。
        起動は各リポジトリの README と同じ固定のコマンド（API は <code>./gradlew bootRun</code>、Web は <code>npm run dev</code>）で、dashboard を止めると dashboard が起動したものも止まります。
      </p>
    </div>
  )
}
