import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { simulate, slotMock } from './slotMock'
import { appState } from './slotStatus'
import { useSlotControls } from './useSlotControls'

afterEach(() => {
  vi.useRealTimers()
})

it('一括操作は対象スロットの mypage と admin だけを変更する', () => {
  vi.useFakeTimers()
  const { result } = renderHook(() => useSlotControls(slotMock.slots[0], simulate))
  expect(result.current.services.get('admin.api')?.log).toContain('8201')
  act(() => result.current.operate(result.current.all, '起動'))
  expect(result.current.stateOf('mypage.api')).toBe('on')
  expect(result.current.stateOf('admin.api')).toBe('starting')
  act(() => vi.advanceTimersByTime(1250))
  expect(result.current.all.map(result.current.stateOf)).toEqual(['on', 'on', 'on', 'on'])
  act(() => result.current.operate(result.current.all, '停止'))
  act(() => result.current.operate(['dashboard.api'], '停止'))
  act(() => vi.advanceTimersByTime(1250))
  expect(result.current.all.map(result.current.stateOf)).toEqual(['off', 'off', 'off', 'off'])
  expect(result.current.stateOf('dashboard.api')).toBe('on')
  expect(result.current.stateOf('dashboard.web')).toBe('on')
  expect(slotMock.slots[0].apps[1].api.state).toBe('failed')
})

it('再起動の途中では重複操作を拒否し、画面を離れるとタイマーを破棄する', () => {
  vi.useFakeTimers()
  const { result, unmount } = renderHook(() => useSlotControls(slotMock.slots[0], simulate))
  act(() => result.current.operate(['mypage.api'], '再起動'))
  expect(result.current.stateOf('mypage.api')).toBe('stopping')
  act(() => result.current.operate(result.current.all, '起動'))
  expect(result.current.stateOf('mypage.web')).toBe('off')
  act(() => vi.advanceTimersByTime(900))
  expect(result.current.stateOf('mypage.api')).toBe('starting')
  act(() => vi.advanceTimersByTime(1200))
  expect(result.current.stateOf('mypage.api')).toBe('on')
  act(() => result.current.operate(['mypage.api'], '再起動'))
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('アプリの状態は処理中、一部稼働、失敗を区別する', () => {
  expect(appState('on', 'starting')).toBe('starting')
  expect(appState('on', 'failed')).toBe('partial')
  expect(appState('failed', 'off')).toBe('failed')
})
