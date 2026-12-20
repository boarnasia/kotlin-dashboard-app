import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError } from './api'

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  const e = error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', String(error))
  return (
    <div role="alert" className="errbox">
      <div className="font-semibold">
        {e.status > 0 && <span>{e.status} </span>}
        <span className="mono">{e.code}</span>
      </div>
      <div>{e.message}</div>
    </div>
  )
}

export function Cell({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="null">null</span>
  if (typeof value === 'object') return <>{JSON.stringify(value)}</>
  return <>{String(value)}</>
}

export function Table({ head, rows, label }: { head: ReactNode[]; rows: ReactNode[][]; label?: string }) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="data-grid">
        <thead>
          <tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** クリップボードが使えないとき（権限が無いなど）は、値を選んだ状態の入力欄を出して手でコピーしてもらう。 */
export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    window.prompt('コピーできませんでした。選んだ状態の値を手でコピーしてください', value)
    return false
  }
}

function useCopied(): [boolean, (value: string) => Promise<void>] {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async (value: string) => {
    if (await copyText(value)) {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1500)
    }
  }
  return [copied, copy]
}

/** 文字のボタン（例「URL をコピー」）。押すとコピーし、少しの間「コピーしました」と出す。 */
export function CopyButton({ value, label, children, className = 'btn', title, tip }: { tip?: string; value: string; label?: string; children: ReactNode; className?: string; title?: string }) {
  const [copied, copy] = useCopied()
  return (
    <button type="button" className={className} aria-label={label} title={title} data-tip={tip} onClick={() => copy(value)}>
      {children}
      <span role="status" className="sr-only">{copied ? 'コピーしました' : ''}</span>
      {copied && <span aria-hidden="true" className="text-xs text-accent">✓</span>}
    </button>
  )
}

/** 値そのものを押すとコピーする（アカウントの表のメールアドレスなど）。 */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, copy] = useCopied()
  return (
    <button type="button" className="copy-val" aria-label={label} onClick={() => copy(value)}>
      {value}
      {copied ? <span className="text-xs text-accent">コピーしました</span> : <CopyIcon size={12} />}
    </button>
  )
}

export function Dot({ on }: { on: boolean }) {
  return <span className={on ? 'dot on' : 'dot off'} aria-hidden="true" />
}

type IconProps = { size?: number }
const svg = (size: number, children: ReactNode, viewBox = '0 0 16 16', width = 1.5) => (
  <svg width={size} height={size} viewBox={viewBox} fill="none" stroke="currentColor" strokeWidth={width} aria-hidden="true">{children}</svg>
)

export const CopyIcon = ({ size = 13 }: IconProps) =>
  svg(size, <><rect x="5" y="5" width="8.5" height="8.5" rx="1.5" /><path d="M3 10.5V3.5A1 1 0 0 1 4 2.5h6.5" /></>)
export const LinkIcon = ({ size = 13 }: IconProps) =>
  svg(size, <><path d="M6.5 9.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.8.8" /><path d="M9.5 6.5a3 3 0 0 0-4.2 0L3 8.8A3 3 0 0 0 7.2 13l.8-.8" /></>)
export const ExternalIcon = ({ size = 12 }: IconProps) => svg(size, <path d="M4.5 2.5h5v5M9.5 2.5 3 9" />, '0 0 12 12')
export const RefreshIcon = ({ size = 14 }: IconProps) => svg(size, <><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" /><path d="M13.5 2.5v3h-3" /></>, '0 0 16 16', 1.6)
export const DbIcon = ({ size = 14 }: IconProps) =>
  svg(size, <><ellipse cx="8" cy="3.5" rx="5.5" ry="2" /><path d="M2.5 3.5v9c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2v-9" /><path d="M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2" /></>, '0 0 16 16', 1.4)
export const BranchIcon = ({ size = 14 }: IconProps) =>
  svg(size, <><circle cx="4.5" cy="3.5" r="1.75" /><circle cx="4.5" cy="12.5" r="1.75" /><circle cx="11.5" cy="5.5" r="1.75" /><path d="M4.5 5.25v5.5M11.5 7.25c0 2.5-2 3-7 3.5" /></>)
export const MailIcon = ({ size = 12 }: IconProps) => svg(size, <><rect x="1.5" y="3" width="13" height="10" rx="1.5" /><path d="m2 4 6 5 6-5" /></>, '0 0 16 16', 1.4)
export const WarnIcon = ({ size = 16 }: IconProps) => svg(size, <><path d="M8 1.75 15 14H1z" /><path d="M8 6.5v3.5M8 11.75v.5" /></>)
export const CloseIcon = ({ size = 12 }: IconProps) => svg(size, <path d="M3 3l6 6M9 3 3 9" />, '0 0 12 12', 1.6)
export const PrevIcon = ({ size = 12 }: IconProps) => svg(size, <path d="M7.5 2.5 4 6l3.5 3.5" />, '0 0 12 12', 1.6)
export const NextIcon = ({ size = 12 }: IconProps) => svg(size, <path d="M4.5 2.5 8 6 4.5 9.5" />, '0 0 12 12', 1.6)

export function Logo() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="1.5" y="1.5" width="7" height="7" rx="1.5" fill="#18181B" />
      <rect x="11.5" y="1.5" width="7" height="7" rx="1.5" fill="none" stroke="#18181B" strokeWidth="1.5" />
      <rect x="1.5" y="11.5" width="7" height="7" rx="1.5" fill="none" stroke="#18181B" strokeWidth="1.5" />
      <rect x="11.5" y="11.5" width="7" height="7" rx="1.5" fill="#1F4FD1" />
    </svg>
  )
}
