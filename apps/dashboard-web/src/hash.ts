export type ScreenId = 'slots' | 'db' | 'cli' | 'mail' | 'accounts' | 'demo'
export type MailApp = 'mypage' | 'admin'
export type Route = {
  screen: ScreenId
  dbId?: string
  table?: string
  mailSlot?: number
  mailApp?: MailApp
  mailId?: string
}

export const SCREENS: { id: ScreenId; label: string }[] = [
  { id: 'slots', label: 'スロット' },
  { id: 'db', label: 'DB' },
  { id: 'cli', label: 'CLI' },
  { id: 'mail', label: 'メール' },
  { id: 'accounts', label: 'アカウント' },
  { id: 'demo', label: 'デモの手順' },
]

const MAIL_APPS: MailApp[] = ['mypage', 'admin']

/** 前の版の #demo・#cli・#db・#accounts はそのまま同じ画面になる。知らないハッシュはスロット。 */
export function parseHash(hash: string): Route {
  const [head, ...rest] = hash.replace(/^#/, '').split('/').map((p) => {
    try {
      return decodeURIComponent(p)
    } catch {
      return p
    }
  })
  const screen = SCREENS.find((s) => s.id === head)?.id ?? 'slots'
  if (screen === 'db') return { screen, dbId: rest[0] || undefined, table: rest[1] || undefined }
  if (screen === 'mail') {
    const slot = /^[1-5]$/.test(rest[0] ?? '') ? Number(rest[0]) : undefined
    const app = MAIL_APPS.find((a) => a === rest[1])
    return { screen, mailSlot: slot, mailApp: app, mailId: rest[2] || undefined }
  }
  return { screen }
}

export function formatHash(route: Route): string {
  if (route.screen === 'mail') {
    const parts = [route.mailSlot ? String(route.mailSlot) : 'all', route.mailApp ?? 'all', route.mailId ?? '']
    while (parts.length > 0 && (parts[parts.length - 1] === '' || parts[parts.length - 1] === 'all')) parts.pop()
    return parts.length === 0 ? '#mail' : `#mail/${parts.map(encodeURIComponent).join('/')}`
  }
  if (route.screen !== 'db' || !route.dbId) return `#${route.screen}`
  return `#db/${encodeURIComponent(route.dbId)}${route.table ? `/${encodeURIComponent(route.table)}` : ''}`
}
