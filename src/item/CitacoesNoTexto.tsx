/**
 * As citações às peças dos outros livros no texto («Muller 2002, nºs 178–182» na MAQ II; passo 2 do plano geral, aprovado em
 * 23/12/2026): a página carrega de uma vez as dos trechos dela, e cada trecho as junta aos links do próprio livro.
 */
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { citacoesDosTrechos, comCitacoesDePecas, type CitacaoDePeca } from '../banco/citacoesDePecas'
import { useCarregar } from '../ui/useCarregar'
import type { LinkNoTexto } from './trechos'

export type Citacoes = ReadonlyMap<string, readonly CitacaoDePeca[]>
const NENHUMA: Citacoes = new Map()
const Contexto = createContext<Citacoes>(NENHUMA)

/**
 * As citações dos trechos (ou campos do catálogo) `unidades`; vazias enquanto carregam. Na página de uma peça (`objeto`), sem as
 * que levariam a ela mesma (a peça que também está no outro livro).
 */
export function useCitacoesDosTrechos(unidades: readonly string[], objeto?: string): Citacoes {
  const carga = useCarregar(() => citacoesDosTrechos(unidades), unidades.join('|'))
  const dados = carga.fase === 'ok' ? carga.dados : NENHUMA
  return useMemo(() => {
    if (objeto === undefined || dados.size === 0) return dados
    return new Map([...dados].map(([u, cs]) => [u, cs.filter((c) => c.pecas.some((p) => p.objeto !== objeto))]))
  }, [dados, objeto])
}

/** As citações já carregadas (a página da peça, que as usa também nas leituras). */
export const ProvedorDeCitacoes = Contexto.Provider

export function CitacoesNoTexto({ unidades, children }: { unidades: readonly string[]; children: ReactNode }) {
  return <Contexto.Provider value={useCitacoesDosTrechos(unidades)}>{children}</Contexto.Provider>
}

type Juntar = (unidade: string, texto: string, links: readonly LinkNoTexto[]) => LinkNoTexto[]

/** Junta aos links de um trecho os das citações dele; a linha do sítio do Anhang («PA-…#3») é do trecho dela. */
export function useComCitacoes(): Juntar {
  const citacoes = useContext(Contexto)
  return useCallback((unidade, texto, links) => comCitacoesDePecas(texto, links, citacoes.get(unidade.startsWith('PA-') ? unidade.replace(/#\d+$/, '') : unidade)), [citacoes])
}

/** O mesmo, para o que a página mostra à parte do trecho (o paralelo e a referência do catálogo): as citações de todos eles. */
export function useComTodasAsCitacoes(): (texto: string, links?: readonly LinkNoTexto[]) => LinkNoTexto[] {
  const citacoes = useContext(Contexto)
  const todas = useMemo(() => [...citacoes.values()].flat(), [citacoes])
  return useCallback((texto, links = []) => comCitacoesDePecas(texto, links, todas), [todas])
}
