import { APPS, appUrl } from './slots'
import type { RunOperation, ServiceState, SlotData } from './slotStatus'

function slot(n: number, branch: string, initial: [ServiceState, ServiceState][]): SlotData {
  const apps = initial.map(([api, web], index) => {
    const app = APPS[index]
    const port = 8100 + index * 100 + n
    return {
      app,
      branch,
      url: appUrl(app, n),
      path: '../kotlin-' + app + '-app' + (n === 1 ? '' : '-wt/slot' + n),
      api: {
        id: `${app}.api` as const,
        port,
        state: api,
        log:
          api === 'failed'
            ? `${app} API · ${port}\nERROR  Address already in use :${port}\nポート ${port} は使用中です。`
            : undefined,
      },
      web: { id: `${app}.web` as const, port: 5100 + index * 100 + n, state: web },
    }
  })
  return { n, apps, shared: true }
}

export const slotMock = {
  current: 1,
  dashboardUrl: 'http://127.0.0.1:5301/',
  slots: [
    slot(1, 'main', [
      ['on', 'off'],
      ['failed', 'off'],
      ['on', 'on'],
    ]),
    slot(2, 'feature/login', [
      ['off', 'off'],
      ['on', 'on'],
    ]),
  ],
  free: [3, 4, 5],
  accounts: [
    { app: 'mypage', email: 'member01@example.com', password: 'demo-pass-101' },
    { app: 'admin', email: 'admin@example.com', password: 'demo-pass-001' },
  ],
}

export const simulate: RunOperation = (_slot, ids, action, report) => {
  const emit = (state: ServiceState) => ids.forEach((id) => report(id, state))
  emit(action === '起動' ? 'starting' : 'stopping')
  const timers: number[] = []
  if (action === '再起動') timers.push(window.setTimeout(() => emit('starting'), 900))
  timers.push(window.setTimeout(() => emit(action === '停止' ? 'off' : 'on'), action === '再起動' ? 2100 : 1250))
  return () => timers.forEach((timer) => window.clearTimeout(timer))
}
