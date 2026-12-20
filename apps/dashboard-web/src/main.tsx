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
import { SlotHelp } from './SlotHelp'
import { HELP_PATH } from './tabs/SlotsTab'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.pathname === HELP_PATH ? <SlotHelp /> : <App />}</StrictMode>,
)
