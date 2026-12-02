import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { App } from './app/App'
import { store } from './app/store'
import './index.css'

async function bootstrap() {
  // This demo has no backend: mocks are on by default in dev AND production.
  // Explicitly opt out only when connecting a real API.
  if (import.meta.env.VITE_ENABLE_MOCKS !== 'false') {
    const { worker } = await import('./mocks/browser')
    await worker.start({
      serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
      onUnhandledFrame: 'bypass',
    })
  }

  const root = document.getElementById('root')
  if (!root) throw new Error('Root element is missing')

  createRoot(root).render(
    <StrictMode>
      <Provider store={store}>
        <App />
      </Provider>
    </StrictMode>,
  )
}

void bootstrap().catch((error: unknown) => {
  console.error('Application startup failed', error)
})
