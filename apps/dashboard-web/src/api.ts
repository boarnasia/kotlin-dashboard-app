export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly extra: Record<string, unknown>

  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, init)
  } catch {
    throw new ApiError(0, 'API_UNREACHABLE', 'api に接続できません。apps/dashboard-api を ./gradlew bootRun で起動してください')
  }
  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    // Vite のプロキシは api が落ちていると JSON でない 5xx を返す
  }
  if (!res.ok) {
    const error = (body as { error?: Record<string, unknown> } | null)?.error
    if (error && typeof error.code === 'string') {
      const { code, message, ...extra } = error
      throw new ApiError(res.status, code, String(message ?? ''), extra)
    }
    if (res.status >= 500 && !error) {
      throw new ApiError(res.status, 'API_UNREACHABLE', 'api に接続できません。apps/dashboard-api を ./gradlew bootRun で起動してください')
    }
    throw new ApiError(res.status, 'HTTP_ERROR', text.slice(0, 200))
  }
  return body as T
}

export const apiGet = <T>(path: string) => request<T>(path)

export const apiPost = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export type SettingStatus = { name: string; value: string | null; status: 'missing' | 'not_found' | 'ok' }
export type SettingsResponse = { items: SettingStatus[]; cliTimeoutSeconds: number }

export type ParamSpec =
  | { name: string; kind: 'int'; min: number; max: number | null; default: number; required: false }
  | { name: string; kind: 'pattern'; pattern: string; example: string; required: true }

export type CliCommand = {
  id: string
  label: string
  group: 'db' | 'seed' | 'list'
  requiresConfirm: boolean
  writes: boolean
  params: ParamSpec[]
}

export type CliOutput = {
  contractVersion: number
  ok: boolean
  command: string | null
  data?: unknown
  error?: { code: string; message: string }
}

export type CliRunResult = {
  commandId: string
  args: string[]
  exitCode: number
  durationMs: number
  output: CliOutput
  stderr: string
}

export type ColumnInfo = { name: string; type: string; masked: boolean }
export type TableInfo = { name: string; rowCount: number; columns: ColumnInfo[] }
export type TableRows = { table: string; columns: ColumnInfo[]; rows: unknown[][]; total: number; limit: number; offset: number }

export type SeedStaff = {
  displayNumber: string; email: string; name: string; password: string
  permissions: string[]; status: string; suspendReason: string | null
}
export type SeedUser = { displayNumber: string; email: string; name: string; password: string; status: string; suspendReason: string | null }
export type SeedAccountList = { dir: string; notes: string[]; staff: SeedStaff[]; users: SeedUser[] }
