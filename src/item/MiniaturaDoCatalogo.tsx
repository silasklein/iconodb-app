/**
 * A imagem da peça ao lado do número, no catálogo de um livro que só a descreve (o IDD; sim do usuário, 2/1/2027): na coluna do
 * texto que se lê, à direita. Tocar nela abre a página da peça. Sem internet, fica o quadro vazio, que também abre a peça.
 */
import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useOrigemDosLinks } from '../app/OrigemDosLinks'
import { comVoltar } from '../app/voltar'
import { pecasDoCatalogo } from '../banco/miniaturasDoCatalogo'
import type { ObjetoResumo } from '../banco/tipos'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { useCarregar } from '../ui/useCarregar'
import './MiniaturaDoCatalogo.css'

type Pecas = ReadonlyMap<string, ObjetoResumo>
const NENHUMA: Pecas = new Map()
const Contexto = createContext<Pecas>(NENHUMA)

/** As peças dos números dos trechos da página, carregadas de uma vez. */
export function MiniaturasDoCatalogo({ unidades, children }: { unidades: readonly string[]; children: ReactNode }) {
  const carga = useCarregar(() => pecasDoCatalogo(unidades), unidades.join('|'))
  return <Contexto.Provider value={carga.fase === 'ok' ? carga.dados : NENHUMA}>{children}</Contexto.Provider>
}

/** Há imagem para este trecho? (a linha abre então a coluna dela) */
export function useTemMiniatura(): (unidade: string) => boolean {
  const pecas = useContext(Contexto)
  return useCallback((u) => pecas.has(u), [pecas])
}

export function MiniaturaDoCatalogo({ unidade }: { unidade: string }) {
  const r = useContext(Contexto).get(unidade)
  const origem = useOrigemDosLinks()
  if (!r) return null
  return (
    <Link className="miniatura-do-catalogo" to={`/item/${encodeURIComponent(r.numero)}`} state={comVoltar(undefined, origem)} aria-label={`Abrir ${r.numero}${r.tipo ? `, ${r.tipo}` : ''}`}>
      <MiniaturaDoObjeto numero={r.numero} caminho={r.miniatura} alt="" />
    </Link>
  )
}
