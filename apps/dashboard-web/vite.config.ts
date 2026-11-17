import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: true,
    // docs/kotlin-demo.md を web のディレクトリの外から取り込むため
    fs: { allow: [repoRoot] },
    // changeOrigin を付けない。api は Host が 127.0.0.1:5190 の要求だけを web 経由として受け付ける
    proxy: { '/api': { target: 'http://127.0.0.1:8090' } },
  },
  preview: { host: '127.0.0.1', port: 5190, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
