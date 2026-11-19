// ADR 0007 の slot。dashboard のアプリの番号は 3。api の LocalSlot と同じ決まりにする
export type LocalSlot = {
  number: number
  apiPort: number
  webPort: number
  hostname: string
  apiUrl: string
}

export function localSlot(value: string | undefined): LocalSlot {
  const v = (value ?? '').trim()
  if (v !== '' && !/^[1-5]$/.test(v)) {
    throw new Error(`LOCAL_SLOT は 1〜5 にしてください（今の値: ${value}）`)
  }
  const number = v === '' ? 1 : Number(v)
  const apiPort = 8300 + number
  return {
    number,
    apiPort,
    webPort: 5300 + number,
    hostname: `local${number}.kotlin-dashboard.yamashita109.com`,
    apiUrl: `http://127.0.0.1:${apiPort}`,
  }
}
