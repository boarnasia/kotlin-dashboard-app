import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 画面を開いたときに外へ通信しないよう、文字はリポジトリの依存から配る
import '@fontsource/ibm-plex-sans-jp/400.css'
import '@fontsource/ibm-plex-sans-jp/500.css'
import '@fontsource/ibm-plex-sans-jp/600.css'
import '@fontsource/ibm-plex-sans-jp/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import { App } from './App'
import { Prototype } from './Prototype'
import { SlotHelp } from './SlotHelp'
import { simulate, slotMock } from './slotMock'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.pathname === '/slots-b/help' ? (
      <SlotHelp />
    ) : location.pathname === '/slots-b' || location.pathname === '/slots-a' ? (
      <Prototype rows={location.pathname === '/slots-b'} data={slotMock} run={simulate} />
    ) : (
      <App />
    )}
  </StrictMode>,
)
