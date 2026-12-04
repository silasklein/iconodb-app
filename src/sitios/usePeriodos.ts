/**
 * O filtro de período dos Sítios lido do endereço (`?periodos=BT,F1`), para a página do sítio e o cartão do ponto (pedido do
 * usuário de 29/11/2026): aberto da lista filtrada, o sítio mostra só os objetos desses períodos, com «Mostrar todos». Aberto
 * por outro caminho, o endereço não traz o filtro e tudo aparece, como antes.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { ObjetoResumo } from '../banco/tipos'
import { CLASSES, classeDoTipoEmPortugues, classeValida, cumpre, rotuloDaClasse, type Classe } from '../banco/classes'
import { classesDosObjetos } from '../banco/consultas'
import { comAsClassesDaCamada, useClassesDaCamada } from '../item/classe'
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

/**
 * O filtro por classe do artefato dos Sítios (04/12/2026), lido do endereço (`?classes=selo,estatueta`) como o de período: o
 * cartão do ponto e a página do sítio mostram só os objetos dessas classes, até «Mostrar todos».
 */
export function useClassesDoEndereco(): Classe[] {
  const [params] = useSearchParams()
  const texto = params.get('classes') ?? ''
  return useMemo(() => {
    const marcadas = new Set(texto.split(',').filter(classeValida))
    return CLASSES.map((c) => c.codigo).filter((c) => marcadas.has(c))
  }, [texto])
}

/**
 * A classe de cada objeto do pacote (`classesDosObjetos`), com a escolhida pela pessoa na ficha por cima, só quando há classe
 * marcada; null enquanto carrega.
 */
export function useClassesDosObjetos(precisa: boolean): ReadonlyMap<string, Classe> | null {
  const [mapa, setMapa] = useState<ReadonlyMap<string, Classe> | null>(null)
  const daCamada = useClassesDaCamada()
  const comAsDaCamada = useMemo(() => (mapa ? comAsClassesDaCamada(mapa, daCamada) : null), [mapa, daCamada])
  useEffect(() => {
    if (!precisa || mapa) return
    let vivo = true
    classesDosObjetos().then(
      (m) => vivo && setMapa(m),
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [precisa, mapa])
  return comAsDaCamada
}

/** A classe de um objeto: a do pacote; a do objeto SKC, pelo tipo escrito na ficha. */
export const classeDoObjeto = (o: Pick<ObjetoResumo, 'numero' | 'tipo' | 'skc'>, mapa: ReadonlyMap<string, Classe>): Classe =>
  o.skc ? classeDoTipoEmPortugues(o.tipo) : (mapa.get(o.numero) ?? 'sem')

/** Os objetos das classes marcadas (todos, sem classe marcada ou enquanto as classes carregam). */
export function nasClasses<T extends Pick<ObjetoResumo, 'numero' | 'tipo' | 'skc'>>(objetos: readonly T[], classes: readonly Classe[], mapa: ReadonlyMap<string, Classe> | null): T[] {
  if (classes.length === 0 || !mapa) return [...objetos]
  const marcadas = new Set(classes)
  return objetos.filter((o) => cumpre(classeDoObjeto(o, mapa), marcadas))
}

/** Os nomes das classes marcadas, para a linha da contagem («Selo de estampar, Estatueta»). */
export const nomesDasClasses = (classes: readonly Classe[]): string => classes.map((c) => rotuloDaClasse(c, true)).join(', ')
