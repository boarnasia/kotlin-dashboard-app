import type { ReactNode } from 'react'
import { ApiError } from './api'

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  const e = error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', String(error))
  return (
    <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
      <div className="font-semibold">
        {e.status > 0 && <span>{e.status} </span>}
        <span>{e.code}</span>
      </div>
      <div>{e.message}</div>
    </div>
  )
}

export function Cell({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-gray-400">null</span>
  if (typeof value === 'object') return <code className="text-xs">{JSON.stringify(value)}</code>
  return <>{String(value)}</>
}

export function Table({ head, rows, label }: { head: ReactNode[]; rows: ReactNode[][]; label?: string }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="min-w-full border-collapse text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className="border border-gray-300 bg-gray-100 px-2 py-1 text-left font-medium whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="odd:bg-white even:bg-gray-50">
              {r.map((c, j) => (
                <td key={j} className="border border-gray-200 px-2 py-1 align-top whitespace-nowrap">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export const buttonClass =
  'rounded border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50'
