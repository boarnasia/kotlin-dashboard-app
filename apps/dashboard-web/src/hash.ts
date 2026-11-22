export type ScreenId = 'slots' | 'db' | 'cli' | 'accounts' | 'demo'
export type Route = { screen: ScreenId; dbId?: string; table?: string }

export const SCREENS: { id: ScreenId; label: string }[] = [
  { id: 'slots', label: 'スロット' },
  { id: 'db', label: 'DB' },
  { id: 'cli', label: 'CLI' },
  { id: 'accounts', label: 'アカウント' },
  { id: 'demo', label: 'デモの手順' },
]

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
  if (screen !== 'db') return { screen }
  return { screen, dbId: rest[0] || undefined, table: rest[1] || undefined }
}

export function formatHash(route: Route): string {
  if (route.screen !== 'db' || !route.dbId) return `#${route.screen}`
  return `#db/${encodeURIComponent(route.dbId)}${route.table ? `/${encodeURIComponent(route.table)}` : ''}`
}
