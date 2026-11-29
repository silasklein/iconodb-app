/**
 * O filtro de período dos Sítios lido do endereço (`?periodos=BT,F1`), para a página do sítio e o cartão do ponto (pedido do
 * usuário de 29/11/2026): aberto da lista filtrada, o sítio mostra só os objetos desses períodos, com «Mostrar todos». Aberto
 * por outro caminho, o endereço não traz o filtro e tudo aparece, como antes.
 */
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { ObjetoResumo } from '../banco/tipos'
import { periodoValido, type CodigoDePeriodo } from '../objetos-skc/numeracao'
import { CODIGOS_DE_PERIODO, periodoDoNumero } from './periodos'

/** Os períodos marcados no endereço, na ordem cronológica (vazio sem filtro). */
export function usePeriodosDoEndereco(): CodigoDePeriodo[] {
  const [params] = useSearchParams()
  const texto = params.get('periodos') ?? ''
  return useMemo(() => {
    const marcados = new Set(texto.split(',').filter(periodoValido))
    return CODIGOS_DE_PERIODO.filter((p) => marcados.has(p))
  }, [texto])
}

/** O período de um objeto: o do número; o objeto SKC sem número, o da ficha (como a contagem da lista). */
export const periodoDoObjeto = (o: Pick<ObjetoResumo, 'numero' | 'periodo'>): CodigoDePeriodo | null => periodoDoNumero(o.numero) ?? o.periodo ?? null

/** Os objetos dos períodos marcados (todos, sem período marcado). */
export function nosPeriodos<T extends Pick<ObjetoResumo, 'numero' | 'periodo'>>(objetos: readonly T[], periodos: readonly CodigoDePeriodo[]): T[] {
  if (periodos.length === 0) return [...objetos]
  const marcados = new Set<CodigoDePeriodo>(periodos)
  return objetos.filter((o) => {
    const p = periodoDoObjeto(o)
    return p !== null && marcados.has(p)
  })
}
