import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/geist-sans/400.css'
import '@fontsource/geist-sans/500.css'
import '@fontsource/geist-sans/600.css'
import '@fontsource/geist-mono/400.css'
import '@fontsource/geist-mono/500.css'
// a transliteração (semítica e egiptológica: ꜣ ꜥ ḥ ḫ ẖ ḏ ṯ ʾ ʿ) em Noto Sans, que tem todas essas letras (19/12/2026); os
// hieróglifos em Noto Sans Egyptian Hieroglyphs. As duas são OFL, e só o recorte usado numa página é baixado.
import '@fontsource/noto-sans/400.css'
import '@fontsource/noto-sans/400-italic.css'
import '@fontsource/noto-sans-egyptian-hieroglyphs/egyptian-hieroglyphs-400.css'
import './ui/hebraico.css'
import './ui/ordinais.css'
import './ui/tokens.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { apagarSePedido, haPedidoDeApagar } from './aparelho/apagar'
import { vigiarVersoes } from './pwa/vigiarVersoes'
import { registrarServiceWorker } from './pwa/atualizacao'
import { pedirPersistenciaDeNovo } from './pacote/baixar'
import { mudarAsImagens } from './pacote/mudarImagens'

function abrir() {
  createRoot(document.getElementById('raiz')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  void registrarServiceWorker()
  vigiarVersoes()
  // Depois que a abertura assentou: se o navegador recusou guardar de forma persistente, pede de novo (de semana em semana).
  setTimeout(() => void pedirPersistenciaDeNovo(), 10_000)
  // As imagens que ainda estão no lugar de antes, que fazia o app demorar a abrir no iPhone, mudam-se por trás.
  setTimeout(() => void mudarAsImagens(), 4_000)
}

// Dentro de um iframe de outro site, o app não abre (auditoria de 04/12/2026, S4): o GitHub Pages não deixa mandar
// frame-ancestors, e a CSP em <meta> não aceita essa regra.
if (window.top !== window.self) {
  document.getElementById('raiz')!.textContent = 'O IconoDB só abre na própria janela.'
} else if (haPedidoDeApagar()) {
  // «Apagar os dados deste aparelho»: antes de abrir qualquer coisa; apagado, o app recomeça do zero (na tela de entrar)
  document.getElementById('raiz')!.textContent = 'Apagando os dados deste aparelho…'
  void apagarSePedido().then((r) => {
    if (r !== 'apagado') return abrir()
    window.history.replaceState(null, '', '#/')
    window.location.reload()
  })
} else {
  abrir()
}
