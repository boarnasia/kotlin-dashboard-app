import { afterEach, expect, it, vi } from 'vitest'
import type { OperationView, ServiceView } from './api'
import { OPERATION_POLL_MS, runOperation } from './slotOperations'
import { fakeApi } from './test/fakeApi'

afterEach(() => {
  vi.useRealTimers()
})

const service = (state: ServiceView['state'], version: number): ServiceView =>
  ({ id: 'mypage.api', port: 8101, state, managed: true, external: false, version, runId: 'run-1', message: null, hasLog: true })
const op = (state: ServiceView['state'], version: number, done: boolean, result: 'running' | 'succeeded' = 'running'): OperationView =>
  ({ id: 'op-1', slot: 1, action: 'start', createdAt: '', done, items: [{ id: 'mypage.api', result, code: null, message: null, service: service(state, version) }] })

function events() {
  return { update: vi.fn(), done: vi.fn(), error: vi.fn() }
}

it('操作を送り、終わるまで結果を読み、version が変わったときだけ知らせる', async () => {
  vi.useFakeTimers()
  const replies = [op('starting', 2, false), op('on', 3, true, 'succeeded')]
  const calls = fakeApi({
    'POST /api/slots/1/operations': { status: 202, body: op('starting', 2, false) },
    'GET /api/operations/op-1': () => Promise.resolve({ body: replies.shift() }),
  })
  const ev = events()
  runOperation({ slot: 1, ids: ['mypage.api'], action: '起動', worktrees: { mypage: '/repo' } }, ev)
  await vi.advanceTimersByTimeAsync(0)
  expect(calls[0].body).toEqual({ action: 'start', targets: ['mypage.api'], worktrees: { mypage: '/repo' } })
  expect(ev.update).toHaveBeenCalledTimes(1)

  await vi.advanceTimersByTimeAsync(OPERATION_POLL_MS * 2)
  expect(ev.update).toHaveBeenCalledTimes(2)
  expect(ev.update).toHaveBeenLastCalledWith(service('on', 3))
  expect(ev.done).toHaveBeenCalledWith(op('on', 3, true, 'succeeded').items)
  expect(ev.error).not.toHaveBeenCalled()
})

it('断られたら受け付ける前の失敗として知らせる', async () => {
  fakeApi({ 'POST /api/slots/1/operations': { status: 409, body: { error: { code: 'SERVICE_BUSY', message: '操作中です' } } } })
  const ev = events()
  runOperation({ slot: 1, ids: ['mypage.api'], action: '停止', worktrees: {} }, ev)
  await vi.waitFor(() => expect(ev.error).toHaveBeenCalled())
  expect(ev.error.mock.calls[0][0].code).toBe('SERVICE_BUSY')
  expect(ev.error.mock.calls[0][1]).toBe(false)
})

it('結果を続けて読めなければ受け付けたあとの失敗にし、解除したら読むのをやめる', async () => {
  vi.useFakeTimers()
  let gets = 0
  fakeApi({
    'POST /api/slots/1/operations': { status: 202, body: op('starting', 2, false) },
    'GET /api/operations/op-1': () => {
      gets++
      return Promise.resolve({ status: 502, body: null })
    },
  })
  const ev = events()
  runOperation({ slot: 1, ids: ['mypage.api'], action: '起動', worktrees: {} }, ev)
  await vi.advanceTimersByTimeAsync(OPERATION_POLL_MS * 5)
  expect(ev.error).toHaveBeenCalledTimes(1)
  expect(ev.error.mock.calls[0][1]).toBe(true)

  const ev2 = events()
  const cancel = runOperation({ slot: 1, ids: ['mypage.api'], action: '起動', worktrees: {} }, ev2)
  await vi.advanceTimersByTimeAsync(0)
  const before = gets
  cancel()
  await vi.advanceTimersByTimeAsync(OPERATION_POLL_MS * 5)
  expect(gets).toBe(before)
  expect(ev2.error).not.toHaveBeenCalled()
})
