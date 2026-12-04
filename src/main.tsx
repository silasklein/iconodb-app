import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/geist-sans/400.css'
import '@fontsource/geist-sans/500.css'
import '@fontsource/geist-sans/600.css'
import '@fontsource/geist-mono/400.css'
import '@fontsource/geist-mono/500.css'
import './ui/hebraico.css'
import './ui/tokens.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { registrarServiceWorker } from './pwa/atualizacao'
import { pedirPersistenciaDeNovo } from './pacote/baixar'

// Dentro de um iframe de outro site, o app não abre (auditoria de 04/12/2026, S4): o GitHub Pages não deixa mandar
// frame-ancestors, e a CSP em <meta> não aceita essa regra.
if (window.top !== window.self) {
  document.getElementById('raiz')!.textContent = 'O IconoDB só abre na própria janela.'
} else {
  createRoot(document.getElementById('raiz')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  void registrarServiceWorker()
  // Depois que a abertura assentou: se o navegador recusou guardar de forma persistente, pede de novo (de semana em semana).
  setTimeout(() => void pedirPersistenciaDeNovo(), 10_000)
}
