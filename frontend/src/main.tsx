import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme } from '@astryxdesign/core/theme'
import { courtTheme } from './theme/court.js'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Theme theme={courtTheme} mode="dark">
      <App />
    </Theme>
  </StrictMode>,
)
