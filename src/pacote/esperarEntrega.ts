/**
 * A entrega apanhada no meio (24/12/2026): os livros novos chegam ao Dropbox um arquivo de cada vez, e o manifesto por último. Quem
 * atualiza nesses minutos baixa um arquivo novo com o manifesto velho (ou o contrário), e a conferência o recusa. Não é defeito: basta
 * esperar. Da primeira vez, um pouco (o download pode só ter vindo estragado, ou a entrega ter acabado entretanto); depois, só
 * quando o manifesto ou o arquivo recusado mudarem no Dropbox, para não baixar a mesma coisa duas vezes. Um pedido pequeno
 * (os metadados) por espera.
 */
import { CAMINHO_DO_MANIFESTO, type Fonte } from './manifesto'

export const CADA_ESPERA_MS = 20_000
/** Quantas esperas até desistir: seis minutos. */
export const ESPERAS = 18

export interface OpcoesDaEspera {
  /** É a primeira recusa desta atualização? */
  primeira: boolean
  /** A tela fechou-se, ou a pessoa tentou por conta própria: a espera acaba. */
  parou: () => boolean
  dormir?: (ms: number) => Promise<void>
}

const dormirPadrao = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

/** «mudou»: vale baixar de novo. «cansou»: nada mudou no Dropbox durante a espera. */
export async function esperarEntrega(fonte: Fonte, caminho: string, { primeira, parou, dormir = dormirPadrao }: OpcoesDaEspera): Promise<'mudou' | 'cansou'> {
  if (primeira) {
    await dormir(CADA_ESPERA_MS)
    return 'mudou'
  }
  if (!fonte.identidade) return 'cansou'
  const identidades = () =>
    Promise.all([CAMINHO_DO_MANIFESTO, caminho, `${caminho}.gz`].map((c) => fonte.identidade!(c).catch(() => null))).then((ids) => ids.join('|'))
  const antes = await identidades()
  for (let i = 0; i < ESPERAS && !parou(); i++) {
    await dormir(CADA_ESPERA_MS)
    if ((await identidades()) !== antes) return 'mudou'
  }
  return 'cansou'
}
