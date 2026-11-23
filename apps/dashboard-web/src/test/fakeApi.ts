import { vi } from 'vitest'
import { mailList, seedAccounts, slotsView } from './fixtures'

type Reply = { status?: number; body: unknown } | (() => Promise<{ status?: number; body: unknown }>)
export type Call = { method: string; path: string; body: unknown }

export const okSettings = {
  items: [
    { name: 'CORE_CLI_PATH', value: '/demo/core-cli', status: 'ok' },
    { name: 'CORE_DB_PATH', value: '/demo/core.db', status: 'ok' },
    { name: 'CORE_SEED_DIR', value: '/demo/seed', status: 'ok' },
  ],
  cliTimeoutSeconds: 60,
}

// どの画面も開いたときに読むので、指定が無ければこれを返す
const defaults: Record<string, Reply> = {
  'GET /api/settings': { body: okSettings },
  'GET /api/slots': () => Promise.resolve({ body: slotsView() }),
  'GET /api/seed-accounts': { body: seedAccounts },
  'GET /api/mail/messages': () => Promise.resolve({ body: mailList() }),
}

/** fetch を差し替え、"GET /api/settings" のような鍵で返す値を決める。呼ばれた要求を calls に残す。 */
export function fakeApi(routes: Record<string, Reply>) {
  const calls: Call[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(input)
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const key = `${method} ${path}`
    const route = routes[key] ?? routes[`${method} ${path.split('?')[0]}`] ?? defaults[key]
    if (!route) throw new TypeError(`未定義の要求 ${key}`)
    const reply = typeof route === 'function' ? await route() : route
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}
