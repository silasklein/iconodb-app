/**
 * O período dos objetos de um sítio (filtro de período dos Sítios, pedido do usuário de 29/11/2026). O período de um objeto é o
 * do número dele (BT00154 é Bronze Tardio), como na faceta Período da Busca; um objeto SKC sem número ainda conta pelo período
 * pedido na ficha. As contagens por período de um sítio seguem a mesma conta do total que a linha mostra (`juntar`): a soma
 * dos períodos é o total, menos os objetos sem período.
 */
import { PERIODOS, RE_NUMERO_DO_SISTEMA, type CodigoDePeriodo } from '../objetos-skc/numeracao'

/** Os códigos, na ordem cronológica. */
export const CODIGOS_DE_PERIODO: readonly CodigoDePeriodo[] = PERIODOS.map((p) => p.codigo)

/** Para cada sítio, quantos objetos de cada período. */
export type PorPeriodo = ReadonlyMap<string, ReadonlyMap<CodigoDePeriodo, number>>

/** O período de um número do sistema; null para o que não é número (um id de item sem objeto). */
export const periodoDoNumero = (numero: string): CodigoDePeriodo | null => (RE_NUMERO_DO_SISTEMA.test(numero) ? (numero.slice(0, 2) as CodigoDePeriodo) : null)

/** Soma 1 (ou `n`) ao período de um sítio. */
export function somar(mapa: Map<string, Map<CodigoDePeriodo, number>>, sitio: string, periodo: CodigoDePeriodo | null, n = 1): void {
  if (!periodo || n === 0) return
  const doSitio = mapa.get(sitio) ?? new Map<CodigoDePeriodo, number>()
  doSitio.set(periodo, (doSitio.get(periodo) ?? 0) + n)
  mapa.set(sitio, doSitio)
}

/** O mapa de um período só: sítio → quantos objetos dele (os sítios sem nenhum ficam de fora). */
export function soDoPeriodo(mapa: PorPeriodo, periodo: CodigoDePeriodo): Map<string, number> {
  const saida = new Map<string, number>()
  for (const [sitio, m] of mapa) {
    const n = m.get(periodo)
    if (n) saida.set(sitio, n)
  }
  return saida
}
