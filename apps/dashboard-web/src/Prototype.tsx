import { useRef, useState } from 'react'
import {
  BranchIcon,
  CopyButton,
  CopyIcon,
  CopyValue,
  DbIcon,
  ExternalIcon,
  LinkIcon,
  Logo,
  RefreshIcon,
} from './components'
import { SCREENS } from './hash'
import { APPS, apiPortPattern, createCommand, startCommand, webPortPattern } from './slots'
import { useSlotControls } from './useSlotControls'
import './Prototype.css'

import {
  labels,
  busy,
  appState,
  type Action,
  type ServiceId,
  type RunOperation,
  type SlotApp,
  type SlotData,
} from './slotStatus'

type PreviewProps = {
  rows: boolean
  run: RunOperation
  data: {
    slots: SlotData[]
    current: number
    dashboardUrl: string
    free: number[]
    accounts: { app: string; email: string; password: string }[]
  }
}

function Status({ state, help }: { state: keyof typeof labels; help: boolean }) {
  const color = {
    on: 'text-accent',
    off: 'text-muted',
    partial: 'text-warn',
    failed: 'text-danger',
    starting: 'text-accent',
    stopping: 'text-warn',
  }
  return (
    <span className={'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ' + color[state]}>
      <span
        className={
          'dot ' +
          (state === 'off' ? 'off' : 'bg-current') +
          (['starting', 'stopping'].includes(state) ? ' animate-pulse' : '')
        }
      />
      {help ? (
        <a
          className="status-help"
          href={'/slots-b/help#state-' + state}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={labels[state] + 'のヘルプを別タブで開く'}
          data-tip={'「' + labels[state] + '」の対処方法を別タブで開きます'}
        >
          {labels[state]}
        </a>
      ) : (
        labels[state]
      )}
    </span>
  )
}

function Slot({ slot, rows, run, data }: PreviewProps & { slot: SlotData }) {
  const { n } = slot
  const { all, stateOf, operate, services: live } = useSlotControls(slot, run)
  const [log, setLog] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  function buttons(ids: ServiceId[], scope: string, bulk = false) {
    const active = ids.filter((i) => stateOf(i) === 'on').length
    const pending = ids.some((i) => busy(stateOf(i)))
    const target = bulk ? scope + ' の mypage と admin' : ids.length === 2 ? scope + ' の API と Web' : scope
    const wait = pending ? '処理が終わるまでお待ちください' : ''
    return (
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={scope}>
        {(bulk || active < ids.length) && (
          <button
            data-tip={
              wait ||
              (active === ids.length
                ? 'すべて稼働中です'
                : target + (active ? ' のうち、稼働していないサービスだけを起動します' : 'を起動します'))
            }
            className={'btn ' + (bulk ? '' : 'pri')}
            disabled={pending || active === ids.length}
            onClick={() => operate(ids, '起動')}
          >
            {bulk ? '一括起動' : active ? '残りを起動' : ids.length === 2 ? 'まとめて起動' : '起動'}
          </button>
        )}
        {(bulk || active > 0) && (
          <button
            data-tip={
              wait ||
              (!active
                ? '稼働中のサービスはありません'
                : target + 'を停止します' + (bulk ? '。dashboard は稼働を続けます' : ''))
            }
            className="btn"
            disabled={pending || !active}
            onClick={() => operate(ids, '停止')}
          >
            {bulk ? '一括停止' : ids.length === 2 ? 'まとめて停止' : '停止'}
          </button>
        )}
        {!bulk && active > 0 && (
          <button
            className={'btn ' + (ids.length === 1 ? 'icon-btn' : '')}
            data-tip={wait || target + 'を停止してから起動します'}
            title={rows ? undefined : scope + 'を再起動'}
            aria-label={scope + 'を再起動'}
            disabled={pending}
            onClick={() => operate(ids, '再起動')}
          >
            <RefreshIcon />
            {ids.length === 2 && '再起動'}
          </button>
        )}
      </div>
    )
  }
  function cell(item: SlotApp) {
    const { app, path, url, branch } = item
    const dashboard = app === 'dashboard'
    const ids = [item.api.id, item.web.id]
    const [api, web] = ids.map(stateOf)
    const state = appState(api, web)
    const command = startCommand({
      app,
      path,
      main: n === data.current,
      branch,
      head: null,
      slot: n,
      slotRaw: String(n),
      slotValid: true,
      exists: true,
      self: dashboard,
      databases: [],
      url,
      api: { port: item.api.port, listening: api === 'on' && web !== 'on' },
      web: { port: item.web.port, listening: web === 'on' && api !== 'on' },
    })
    const meta = (
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <strong className={rows ? '' : 'muted text-xs'}>{app}</strong>
          <Status help={rows} state={state} />
        </div>
        <div className="mono flex items-center gap-1.5 font-semibold">
          <BranchIcon />
          {branch}
        </div>
        <div className="mono muted truncate text-[11px]" title={path}>
          {path.slice(3)}
        </div>
      </div>
    )
    const services = ['API', 'Web'].map((name, j) => {
      const i = ids[j],
        s = j ? web : api,
        port = live.get(i)!.port
      const scope = app + ' ' + name
      return (
        <div key={name} className="min-w-0 space-y-1.5">
          <div className="service-box">
            <span className="font-medium">{name}</span>
            <code>{port}</code>
            <span className={rows ? '' : 'ml-auto'}>
              <Status help={rows} state={s} />
            </span>
            {!dashboard && !rows && (
              <select
                aria-label={scope + 'の操作'}
                disabled={busy(s)}
                value=""
                onChange={(e) => operate([i], e.target.value as Action)}
              >
                <option value="" disabled>
                  操作
                </option>
                {s === 'on' ? (
                  <>
                    <option>停止</option>
                    <option>再起動</option>
                  </>
                ) : (
                  <option>起動</option>
                )}
              </select>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!dashboard && rows && buttons([i], scope)}
            {s === 'failed' && (
              <button
                data-tip={scope + ' の起動に失敗した原因を確認します'}
                className="cursor-pointer text-xs font-medium text-danger underline underline-offset-2"
                onClick={() => {
                  setLog(live.get(i)?.log ?? 'ログがありません')
                  dialog.current?.showModal()
                }}
              >
                ログを見る
              </button>
            )}
          </div>
        </div>
      )
    })
    const actions = dashboard ? <span className="muted text-xs">表示のみ</span> : buttons(ids, app)
    const links = (
      <div className="flex flex-wrap items-center gap-1.5">
        {web === 'on' && (
          <a data-tip={app + ' の Web を別タブで開きます'} className="btn" href={url} target="_blank" rel="noreferrer">
            開く
            <ExternalIcon />
          </a>
        )}
        <a
          data-tip="元の Dashboard の DB 画面を別タブで開きます"
          className="btn"
          href={data.dashboardUrl + '#db'}
          target="_blank"
          rel="noreferrer"
        >
          <DbIcon />
          DB を見る
        </a>
        <CopyButton
          className="btn icon-btn"
          value={url}
          label="URL をコピー"
          tip={app + ' の Web の URL をコピーします'}
          title={rows ? undefined : url + ' をコピー'}
        >
          <LinkIcon />
        </CopyButton>
        <CopyButton
          className={rows || web === 'on' ? 'btn icon-btn' : 'btn'}
          value={command}
          label="起動コマンドをコピー"
          tip={app + ' の起動コマンドをコピーします。実行はしません'}
          title={rows ? undefined : command}
        >
          <CopyIcon />
          {!rows && web !== 'on' && '起動コマンドをコピー'}
        </CopyButton>
      </div>
    )
    return rows ? (
      <div key={app} className="control-row">
        {meta}
        {services}
        {actions}
        {links}
      </div>
    ) : (
      <div key={app} className="cell">
        {meta}
        <div className="grid grid-cols-2 gap-2">{services}</div>
        <div className="mt-auto">{actions}</div>
        {links}
      </div>
    )
  }
  const title = (
    <div className={'slot-label flex gap-1 ' + (rows ? 'items-center gap-3' : 'flex-col justify-center items-start')}>
      <strong className={rows ? 'text-base' : 'text-2xl'}>
        {rows ? 'slot ' : ''}
        {n}
      </strong>
      {!rows && <span className="muted text-xs">slot</span>}
      {n === data.current && (
        <span className="rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">この画面</span>
      )}
      {slot.shared && (
        <span className="muted inline-flex items-center gap-1 text-[11px]">
          <DbIcon size={12} />
          core.db 共有
        </span>
      )}
    </div>
  )
  return (
    <section aria-label={'slot ' + n} className={rows ? 'panel' : 'space-y-2'}>
      <div className={'flex flex-wrap items-center gap-3 ' + (rows ? 'px-4 py-3' : '')}>
        {rows ? title : <strong>slot {n}</strong>}
        <span className="muted ml-auto text-xs" aria-live="polite">
          mypage・admin　{all.filter((id) => stateOf(id) === 'on').length} / {all.length} 稼働
        </span>
        {buttons(all, 'slot ' + n, true)}
      </div>
      {rows && (
        <div className="control-row labels muted bg-page py-2 text-xs font-semibold">
          {['アプリ / ブランチ', 'API', 'Web', 'アプリ全体', 'リンク・コピー'].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      )}
      <div className={rows ? '' : 'slot-cards'}>
        {!rows && title}
        {slot.apps.map(cell)}
        {!slot.apps.some((a) => a.app === 'dashboard') && !rows && (
          <div className="cell empty items-start justify-center">
            <span className="muted">dashboard の worktree なし</span>
            <CopyButton value={createCommand(null, 'dashboard', n)}>
              <CopyIcon />
              作るコマンドをコピー
            </CopyButton>
          </div>
        )}
      </div>
      <dialog className="panel" ref={dialog}>
        <h2 className="font-bold">slot {n} · 起動ログ（モック）</h2>
        <pre className="mono my-4 rounded-md bg-page p-4 whitespace-pre-wrap">{log}</pre>
        <button data-tip="ログを閉じてスロットに戻ります" className="btn" onClick={() => dialog.current?.close()}>
          閉じる
        </button>
      </dialog>
    </section>
  )
}

export function Prototype({ rows, data, run }: PreviewProps) {
  const [version, reset] = useState(0)
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="preview flex flex-wrap items-center gap-x-5">
          <div className="flex h-14 items-center gap-2.5">
            <Logo />
            <b className="text-[15px]">kotlin dashboard</b>
            <span className="mono muted rounded-full border border-line px-2">slot {data.current}</span>
          </div>
          <nav className="nav flex overflow-auto">
            {SCREENS.map((s) => (
              <a
                key={s.id}
                href={s.id === 'slots' ? '#slots' : data.dashboardUrl + '#' + s.id}
                aria-current={s.id === 'slots' ? 'page' : undefined}
              >
                {s.label}
              </a>
            ))}
          </nav>
          <span className="ml-auto rounded bg-accent-soft px-2 py-1 text-xs font-semibold text-accent">
            {rows ? 'B案 · 操作優先' : 'A案 · 現行配置'}
          </span>
        </div>
      </header>
      <div className="preview">
        <main className={'flex flex-col gap-5 pt-5 pb-12' + (rows ? ' with-help' : '')}>
          {rows && (
            <a
              className="btn pri help-link"
              href="/slots-b/help"
              target="_blank"
              rel="noopener noreferrer"
              data-tip="スロットの使い方を別タブで開きます"
            >
              <span aria-hidden="true">?</span>ヘルプ
            </a>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[22px]">スロット</h1>
              <p className="muted mt-1">
                モック環境です。操作はこの画面だけに反映されます。一括操作の対象は mypage と admin です。
              </p>
            </div>
            <button
              data-tip="全スロットを最初のモック状態に戻します"
              className="btn"
              onClick={() => reset((v) => v + 1)}
            >
              <RefreshIcon />
              初期状態に戻す
            </button>
          </div>
          {!rows && (
            <div className="slot-cards labels -mb-3">
              <span />
              {APPS.map((app) => (
                <div key={app}>
                  <b>{app}</b>　
                  <code className="muted text-[11px]">
                    api {apiPortPattern(app)} · web {webPortPattern(app)}
                  </code>
                </div>
              ))}
            </div>
          )}
          {data.slots.map((slot) => (
            <Slot key={version + '-' + slot.n} slot={slot} data={data} run={run} rows={rows} />
          ))}
          {data.free.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 rounded-[10px] border border-dashed border-line-dash px-4 py-3">
              <b>slot {data.free.join('・')}</b>
              <span className="muted flex-auto text-[13px]">どのリポジトリにも worktree がありません。</span>
              <CopyButton
                tip={'3 アプリの worktree を slot ' + data.free[0] + ' に作るコマンドをコピーします'}
                value={APPS.map((a) => createCommand(null, a, data.free[0])).join('\n')}
              >
                <CopyIcon />
                slot {data.free[0]} を作るコマンドをコピー
              </CopyButton>
            </div>
          )}
          <section className="flex flex-wrap gap-3">
            <h2 className="basis-full">すぐログインする（seed のアカウント）</h2>
            {data.accounts.map(({ app, email, password }) => (
              <div key={email} className="panel flex flex-auto flex-wrap items-center justify-between gap-2 px-4 py-3">
                <b>{app}</b>
                <CopyValue value={email} label="メールをコピー" />
                <CopyValue value={password} label="パスワードをコピー" />
                <CopyButton
                  tip="ログイン用のメールとパスワードを改行で区切ってコピーします"
                  value={email + '\n' + password}
                >
                  メールとパスワードをコピー
                </CopyButton>
              </div>
            ))}
          </section>
        </main>
      </div>
    </>
  )
}
