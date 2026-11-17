import { useEffect, useState } from 'react'
import { apiGet, type SeedAccountList } from '../api'
import { ErrorBox, Table } from '../components'

function Status({ status, reason }: { status: string; reason: string | null }) {
  if (status === 'active') return <>有効</>
  return <span className="font-semibold text-red-700">停止中{reason && `（${reason}）`}</span>
}

export function AccountsTab() {
  const [list, setList] = useState<SeedAccountList | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    apiGet<SeedAccountList>('/api/seed-accounts').then(setList, setError)
  }, [])

  if (error) return <ErrorBox error={error} />
  if (!list) return <p>読み込み中…</p>
  return (
    <div className="space-y-4">
      <ul aria-label="注記" className="list-disc space-y-1 rounded border border-gray-200 bg-white p-3 pl-8 text-sm text-gray-700">
        {list.notes.map((n) => <li key={n}>{n}</li>)}
        <li>定義の場所: <code>{list.dir}</code></li>
      </ul>
      <h2 className="font-bold">管理者（{list.staff.length} 人）</h2>
      <Table
        label="管理者"
        head={['番号', 'メールアドレス', '名前', 'パスワード', '権限', '状態']}
        rows={list.staff.map((s) => [s.displayNumber, s.email, s.name, <code>{s.password}</code>, <span className="inline-block max-w-sm whitespace-normal">{s.permissions.join('・') || 'なし'}</span>,<Status status={s.status} reason={s.suspendReason} />])}
      />
      <h2 className="font-bold">会員（{list.users.length} 人）</h2>
      <Table
        label="会員"
        head={['番号', 'メールアドレス', '名前', 'パスワード', '状態']}
        rows={list.users.map((u) => [u.displayNumber, u.email, u.name, <code>{u.password}</code>, <Status status={u.status} reason={u.suspendReason} />])}
      />
    </div>
  )
}
