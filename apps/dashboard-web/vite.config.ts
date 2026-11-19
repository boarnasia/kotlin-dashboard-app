import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { localSlot } from './localSlot.ts'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig(({ mode }) => {
  // api と同じくリポジトリの根の .env を読む。環境変数があればそちらが勝つ
  const slot = localSlot(loadEnv(mode, repoRoot, 'LOCAL_').LOCAL_SLOT)
  // HMR の接続（server.ws）は設定しない。既定ではページの場所に繋ぐので、Caddy 越しは wss・443、直接は ws・web のポートになる
  const listen = { host: '127.0.0.1', port: slot.webPort, strictPort: true, allowedHosts: [slot.hostname] }
  return {
    plugins: [react(), tailwindcss()],
    server: {
      ...listen,
      // docs/kotlin-demo.md を web のディレクトリの外から取り込むため
      fs: { allow: [repoRoot] },
      // changeOrigin を付けない。api は Host が 127.0.0.1:530N の要求を web 経由として受け付ける
      proxy: { '/api': { target: slot.apiUrl } },
    },
    preview: listen,
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
