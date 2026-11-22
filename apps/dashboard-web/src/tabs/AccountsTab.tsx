import { useEffect, useState } from 'react'
import { apiGet, type SeedAccountList, type SlotsView } from '../api'
import { CopyValue, ErrorBox, ExternalIcon } from '../components'
import { loginUrl, SLOTS, worktreesIn } from '../slots'

// staff:admin は全ての権限を含むので、画面案のとおり 1 つにまとめて出す
const permissionsOf = (perms: string[]) => (perms.includes('staff:admin') ? ['staff:admin（すべて）'] : perms.length ? perms : ['なし'])

const status = (s: string, reason: string | null) => (s === 'active' ? '有効' : `停止${reason ? `（${reason}）` : ''}`)

export function AccountsTab({ view }: { view: SlotsView | null }) {
  const [list, setList] = useState<SeedAccountList | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [picked, setPicked] = useState<number | null>(null)

  useEffect(() => {
    apiGet<SeedAccountList>('/api/seed-accounts').then(setList, setError)
  }, [])

  const usable = (n: number) => worktreesIn(view, n, 'admin').length > 0 || worktreesIn(view, n, 'mypage').length > 0
  const fallback = view && usable(view.self.slot) ? view.self.slot : (SLOTS.find(usable) ?? 1)
  const slot = picked !== null && usable(picked) ? picked : fallback

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[22px] font-bold">seed のアカウント</h1>
          <p className="muted mt-1 mb-0">seed の定義ファイルから読みます。どの slot の core.db も <code>seed all</code> で同じ中身になります。値を押すとコピーします。</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">ログインを開く slot</span>
          <div className="seg" role="group" aria-label="ログインを開く slot">
            {SLOTS.map((n) => (
              <button key={n} type="button" aria-pressed={slot === n} disabled={!usable(n)} onClick={() => setPicked(n)}>{n}</button>
            ))}
          </div>
        </div>
      </div>

      <ErrorBox error={error} />
      {!list && !error && <p>読み込み中…</p>}
      {list && (
        <>
          <ul aria-label="注記" className="muted m-0 list-disc pl-5 text-xs">
            {list.notes.map((n) => <li key={n}>{n}</li>)}
            <li>定義の場所: <code className="break-all">{list.dir}</code></li>
          </ul>

          <section aria-labelledby="staff" className="panel overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3.5 py-3">
              <h2 id="staff" className="m-0 text-[15px]">管理者</h2>
              <span className="muted text-xs">admin にログインする · {list.staff.length} 人</span>
              <a className="btn sm ml-auto" href={loginUrl('admin', slot)} target="_blank" rel="noreferrer">admin を開く（slot {slot}）<ExternalIcon /></a>
            </div>
            <div className="overflow-x-auto">
              <table className="acc" aria-label="管理者">
                <thead><tr><th scope="col">番号</th><th scope="col">名前</th><th scope="col">メールアドレス</th><th scope="col">パスワード</th><th scope="col">権限</th><th scope="col">状態</th></tr></thead>
                <tbody>
                  {list.staff.map((s) => (
                    <tr key={s.displayNumber} className={s.status === 'active' ? '' : 'off'}>
                      <td className="mono whitespace-nowrap">{s.displayNumber}</td>
                      <td>{s.name}</td>
                      <td className="whitespace-nowrap"><CopyValue value={s.email} label={`${s.email} をコピー`} /></td>
                      <td className="whitespace-nowrap"><CopyValue value={s.password} label={`${s.email} のパスワードをコピー`} /></td>
                      <td className="min-w-[180px]">{permissionsOf(s.permissions).map((p) => <span key={p} className="perm">{p}</span>)}</td>
                      <td className="whitespace-nowrap">{status(s.status, s.suspendReason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="members" className="panel overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3.5 py-3">
              <h2 id="members" className="m-0 text-[15px]">会員</h2>
              <span className="muted text-xs">mypage にログインする · {list.users.length} 人</span>
              <a className="btn sm ml-auto" href={loginUrl('mypage', slot)} target="_blank" rel="noreferrer">mypage を開く（slot {slot}）<ExternalIcon /></a>
            </div>
            <div className="overflow-x-auto">
              <table className="acc" aria-label="会員">
                <thead><tr><th scope="col">番号</th><th scope="col">名前</th><th scope="col">メールアドレス</th><th scope="col">パスワード</th><th scope="col">状態</th></tr></thead>
                <tbody>
                  {list.users.map((u) => (
                    <tr key={u.displayNumber} className={u.status === 'active' ? '' : 'off'}>
                      <td className="mono whitespace-nowrap">{u.displayNumber}</td>
                      <td>{u.name}</td>
                      <td className="whitespace-nowrap"><CopyValue value={u.email} label={`${u.email} をコピー`} /></td>
                      <td className="whitespace-nowrap"><CopyValue value={u.password} label={`${u.email} のパスワードをコピー`} /></td>
                      <td className="whitespace-nowrap">{status(u.status, u.suspendReason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
