// @vitest-environment node
// vite.config は import.meta.url を file の URL として読むので、jsdom では動かない
import { afterEach, describe, expect, it, vi } from 'vitest'
import viteConfig from './vite.config.ts'

describe('vite.config', () => {
  afterEach(() => vi.unstubAllEnvs())

  const resolve = () => {
    if (typeof viteConfig !== 'function') throw new Error('vite.config は関数で定義する')
    return viteConfig({ mode: 'development', command: 'serve' })
  }

  it('LOCAL_SLOT から server と preview を決め、HMR の接続は Vite の既定に任せる', async () => {
    vi.stubEnv('LOCAL_SLOT', '2')
    const config = await resolve()
    expect(config.server).toMatchObject({
      host: '127.0.0.1',
      port: 5302,
      strictPort: true,
      allowedHosts: ['local2.kotlin-dashboard.yamashita109.com'],
      proxy: { '/api': { target: 'http://127.0.0.1:8302' } },
    })
    expect(config.server?.ws).toBeUndefined()
    expect(config.server?.hmr).toBeUndefined()
    expect(config.preview).toMatchObject({
      host: '127.0.0.1',
      port: 5302,
      strictPort: true,
      allowedHosts: ['local2.kotlin-dashboard.yamashita109.com'],
    })
  })

  it('範囲の外なら設定を作らない', async () => {
    vi.stubEnv('LOCAL_SLOT', '6')
    await expect(async () => resolve()).rejects.toThrow('LOCAL_SLOT は 1〜5 にしてください（今の値: 6）')
  })
})
