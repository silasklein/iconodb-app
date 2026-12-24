import './Espera.css'

/**
 * O sinal de espera de uma lista ou de uma tela que ainda não tem nada a mostrar (plano 7, 24/12/2026): um filete que anda, só
 * depois de um instante, para o que chega logo não piscar. As telas que devolvem só um elemento vazio com `aria-busy` ganham o
 * mesmo sinal pelo CSS, sem usar este componente.
 */
export function Espera() {
  return <div className="espera" role="status" aria-busy="true" aria-label="Carregando" />
}
