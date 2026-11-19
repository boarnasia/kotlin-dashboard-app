import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  // vite.config のテストは node の環境で動き、window が無い
  if (typeof window !== 'undefined') window.location.hash = ''
})
