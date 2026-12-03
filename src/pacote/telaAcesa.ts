/**
 * Mantém a tela do aparelho acesa enquanto o pacote baixa (Screen Wake Lock API).
 *
 * No iPhone, a tela que se bloqueia sozinha suspende o app e o download para (o app retoma de onde parou quando
 * volta). Com a trava pedida, a tela não se bloqueia sozinha enquanto o app estiver à vista. O sistema solta a trava
 * quando o app sai de vista; ela é pedida de novo quando o app volta. Sem a API (Safari antes do 16.4; app na tela de
 * início antes do iOS 18.4) ou com o pedido recusado (bateria fraca), nada acontece: o download segue como antes.
 */

interface Trava {
  release(): Promise<void>
}
interface ComTrava {
  wakeLock?: { request(tipo: 'screen'): Promise<Trava> }
}

/** Pede a trava e a renova quando o app volta à vista. Devolve a função que solta tudo. */
export function manterTelaAcesa(nav: ComTrava | undefined = typeof navigator === 'undefined' ? undefined : (navigator as ComTrava),
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document): () => void {
  const api = nav?.wakeLock
  if (!api || typeof api.request !== 'function') return () => undefined
  let trava: Trava | null = null
  let ativa = true

  const pedir = async () => {
    if (!ativa || (doc && doc.visibilityState !== 'visible')) return
    try {
      const nova = await api.request('screen')
      if (ativa) trava = nova
      else void nova.release().catch(() => undefined)
    } catch {
      // Recusado (bateria fraca, app fora de vista): segue sem a trava.
    }
  }
  const aoMudarVisibilidade = () => {
    if (doc?.visibilityState === 'visible') void pedir()
  }

  doc?.addEventListener('visibilitychange', aoMudarVisibilidade)
  void pedir()
  return () => {
    ativa = false
    doc?.removeEventListener('visibilitychange', aoMudarVisibilidade)
    const t = trava
    trava = null
    if (t) void t.release().catch(() => undefined)
  }
}
