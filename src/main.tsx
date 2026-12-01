import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'

// Cuando se publica una versión nueva, la app se actualiza y recarga sola.
const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => reg.update().catch(() => {})
    // Busca una versión nueva y espera a que termine de bajarse (en 4G puede tardar).
    // Devuelve true si había una versión nueva.
    ;(window as unknown as { checkForUpdate?: () => Promise<boolean> }).checkForUpdate = async () => {
      await reg.update().catch(() => {})
      const worker = reg.installing ?? reg.waiting
      if (!worker) return false
      if (worker.state === 'activated') return true
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 60_000)
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated' || worker.state === 'redundant') {
            clearTimeout(t)
            resolve()
          }
        })
      })
      return true
    }
    setInterval(check, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
  },
})
void updateSW

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
