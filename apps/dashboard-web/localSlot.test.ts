import { describe, expect, it } from 'vitest'
import { localSlot } from './localSlot.ts'

describe('localSlot', () => {
  it('未設定と空と空白だけは 1', () => {
    for (const v of [undefined, '', '  ']) expect(localSlot(v).number).toBe(1)
  })

  it('前後の空白は外す', () => {
    expect(localSlot(' 2 ').number).toBe(2)
    expect(localSlot('3').number).toBe(3)
    expect(localSlot('5').number).toBe(5)
  })

  it('1 から 5 の 1 文字でなければ止める', () => {
    for (const v of ['0', '6', '01', 'abc', '1.5', '-1', '１']) {
      expect(() => localSlot(v)).toThrow(`LOCAL_SLOT は 1〜5 にしてください（今の値: ${v}）`)
    }
  })

  it('slot からポートとホスト名と api の URL を求める', () => {
    expect(localSlot('2')).toEqual({
      number: 2,
      apiPort: 8302,
      webPort: 5302,
      hostname: 'local2.kotlin-dashboard.yamashita109.com',
      apiUrl: 'http://127.0.0.1:8302',
    })
  })
})
