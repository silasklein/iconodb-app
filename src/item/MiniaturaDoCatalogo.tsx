/**
 * A peça ao lado do número, no catálogo de um livro que só a descreve («10 Escaravelho, esteatita, Tell Sukas…», IDD; proposta de 2/1/2027): a miniatura
 * da peça que o app já tem por outro livro, ou a do desenho do próprio livro. Tocar nela abre a página da peça.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { executar } from '../banco/cliente'
import { esquemaDaPublicacao } from '../banco/arquivos'
import { numerosDosItens, resumosDosObjetos, tabelaDoComum } from '../banco/consultas'
import type { ObjetoResumo } from '../banco/tipos'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { useCarregar } from '../ui/useCarregar'
import './MiniaturaDoCatalogo.css'

/** O `ordinal` do link do número do catálogo (`do_catalogo`, `iconodb/estudos`). */
const NUMERO_DO_CATALOGO = 500
type Pecas = ReadonlyMap<string, ObjetoResumo>
const NENHUMA: Pecas = new Map()
const Contexto = createContext<Pecas>(NENHUMA)

async function pecasDoCatalogo(unidades: readonly string[]): Promise<Pecas> {
  if (!unidades.some((u) => /^PA-IDD-/.test(u)) || !(await tabelaDoComum('citacao_de_peca'))) return NENHUMA
  const $ids = JSON.stringify(unidades)
  const linhas = await executar<{ unidade: string; itens: string }>(
    `SELECT unidade, itens FROM main.citacao_de_peca WHERE antes = '' AND versao = 'pt' AND ordinal = ${NUMERO_DO_CATALOGO} AND unidade IN (SELECT value FROM json_each($ids))`, { $ids })
  const proprias = await executar<{ unidade: string; item: string }>(
    `SELECT pi.passage_id AS unidade, pi.item_id AS item FROM ${esquemaDaPublicacao('IDD')}.passage_item pi WHERE pi.role = 'describes' AND pi.passage_id IN (SELECT value FROM json_each($ids))`, { $ids }).catch(() => [])
  const itemDe = new Map<string, string>([...proprias.map((l) => [l.unidade, l.item] as const), ...linhas.map((l) => [l.unidade, (JSON.parse(l.itens) as string[])[0]!] as const)])
  const objetos = await numerosDosItens([...itemDe.values()])
  const resumos = new Map((await resumosDosObjetos([...objetos.values()])).map((r) => [r.numero, r]))
  return new Map([...itemDe].flatMap(([u, i]) => { const r = resumos.get(objetos.get(i) ?? ''); return r ? [[u, r] as const] : [] }))
}

export function MiniaturasDoCatalogo({ unidades, children }: { unidades: readonly string[]; children: ReactNode }) {
  const carga = useCarregar(() => pecasDoCatalogo(unidades), `miniaturas|${unidades.join('|')}`)
  const pecas = useMemo(() => (carga.fase === 'ok' ? carga.dados : NENHUMA), [carga])
  return <Contexto.Provider value={pecas}>{children}</Contexto.Provider>
}

export function MiniaturaDoCatalogo({ unidade }: { unidade: string }) {
  const r = useContext(Contexto).get(unidade)
  if (!r) return null
  return (
    <a className="miniatura-do-catalogo" href={`#/item/${r.numero}`} aria-label={`Abrir ${r.tipo ?? r.numero}`}>
      <MiniaturaDoObjeto numero={r.numero} caminho={r.miniatura} alt="" />
    </a>
  )
}

/** Há miniatura para este trecho? (a linha abre então a coluna dela) */
export function useTemMiniatura(): (unidade: string) => boolean {
  const pecas = useContext(Contexto)
  return (u) => pecas.has(u)
}
