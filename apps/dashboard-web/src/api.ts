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
  group: 'flow' | 'db' | 'seed' | 'list'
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

export type CliStep = { args: string[]; exitCode: number; durationMs: number; output: CliOutput; stderr: string }
export type CliTarget = { id: string | null; app: string; slot: number | null; branch: string | null; path: string }

export type CliRunResult = {
  commandId: string
  args: string[]
  exitCode: number
  durationMs: number
  output: CliOutput
  stderr: string
  steps: CliStep[]
  target: CliTarget | null
}

export type ColumnInfo = { name: string; type: string; masked: boolean }
export type TableInfo = { name: string; rowCount: number; columns: ColumnInfo[] }
export type SortInfo = { column: string | null; order: 'asc' | 'desc' }
export type TableRows = { table: string; columns: ColumnInfo[]; rows: unknown[][]; total: number; limit: number; offset: number; sort: SortInfo }
export type DbTables = {
  id: string; app: AppKey; kind: DbKind; slot: number | null; branch: string | null; path: string; source: DbSource
  file: { sizeBytes: number; modifiedAt: string | null }
  items: TableInfo[]
}

export type AppKey = 'mypage' | 'admin' | 'dashboard'
export type DbKind = 'core' | 'mypage' | 'admin'
export type DbSource = 'env' | 'default'
export type PortState = { port: number; listening: boolean }
export type SlotDb = { id: string; kind: DbKind; file: string; path: string; realPath?: string; source: DbSource; exists: boolean; modifiedAt: string | null }
export type Worktree = {
  app: AppKey; path: string; exists: boolean; main: boolean; self: boolean
  branch: string | null; head: string | null
  slot: number | null; slotRaw: string | null; slotValid: boolean
  api: PortState | null; web: PortState | null; url: string | null
  databases: SlotDb[]
  // api を起動し直すまでは、前の版の応答に無い
  services?: ServiceView[]
}

export type ServiceId = `${AppKey}.${'api' | 'web'}`
export type ServiceStateKey = 'off' | 'starting' | 'on' | 'stopping' | 'failed'
/** managed は dashboard が起動したもの、external は dashboard の外で起動され、止めないもの。version は状態が変わるたびに増える。 */
export type ServiceView = {
  id: ServiceId; port: number; state: ServiceStateKey; managed: boolean; external: boolean
  version: number; runId: string | null; message: string | null; hasLog: boolean
}
export type OperationAction = 'start' | 'stop' | 'restart'
export type OperationResult = 'accepted' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'rejected'
export type OperationItem = { id: ServiceId; result: OperationResult; code: string | null; message: string | null; service: ServiceView }
export type OperationView = { id: string; slot: number; action: OperationAction; createdAt: string; done: boolean; items: OperationItem[] }
export type ServiceLog = {
  id: ServiceId; slot: number; runId: string; command: string; state: ServiceStateKey
  lines: string[]; truncated: boolean; updatedAt: string
}
export const operationsPath = (slot: number) => `/api/slots/${slot}/operations`
export const operationPath = (id: string) => `/api/operations/${encodeURIComponent(id)}`
export const serviceLogPath = (slot: number, id: ServiceId) => `/api/slots/${slot}/services/${id}/log`
export type SlotWarning = { code: 'DUPLICATE_SLOT' | 'REPO_NOT_FOUND' | 'GIT_FAILED' | string; message: string; app: AppKey | null; slot: number | null; paths: string[] }
export type SlotsView = {
  checkedAt: string
  self: { app: 'dashboard'; slot: number; worktreePath: string }
  caddy: PortState
  // api を起動し直すまでは、前の版の応答に無い
  mailpit?: { smtp: PortState; web: PortState }
  apps: { app: AppKey; number: number; repo: string; repoPath: string; found: boolean }[]
  worktrees: Worktree[]
  warnings: SlotWarning[]
}

export const dbTablesPath = (dbId: string) => `/api/db/sources/${encodeURIComponent(dbId)}/tables`
export const dbRowsPath = (dbId: string, table: string, q: { limit: number; offset: number; sort?: string | null; order?: 'asc' | 'desc' }) => {
  const params = new URLSearchParams({ limit: String(q.limit), offset: String(q.offset) })
  if (q.sort) {
    params.set('sort', q.sort)
    params.set('order', q.order ?? 'asc')
  }
  return `${dbTablesPath(dbId)}/${encodeURIComponent(table)}/rows?${params}`
}

export type SeedStaff = {
  displayNumber: string; email: string; name: string; password: string
  permissions: string[]; status: string; suspendReason: string | null
}
export type SeedUser = { displayNumber: string; email: string; name: string; password: string; status: string; suspendReason: string | null }
export type SeedAccountList = { dir: string; notes: string[]; staff: SeedStaff[]; users: SeedUser[] }

export type MailAddress = { name: string; address: string }
export type MailJob = { type: string; targetPublicId: string | null }
export type MailSummary = {
  id: string; receivedAt: string | null; subject: string
  from: MailAddress | null; to: MailAddress[]; messageId: string | null; tags: string[]
  slot: number | null; app: AppKey | null; kind: string | null; job: MailJob | null
}
export type MailList = { total: number; messages: MailSummary[] }
export type MailDetail = { id: string; xTags: string | null; messageId: string | null; text: string | null }

export const MAILPIT_DOWN_CODES = ['MAILPIT_UNREACHABLE', 'MAILPIT_TIMEOUT', 'MAILPIT_BAD_RESPONSE']
export const MAILPIT_URL = 'https://mail.kotlin-dashboard.yamashita109.com/'
