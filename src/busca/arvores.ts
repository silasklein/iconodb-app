/**
 * As listas de filtros com níveis (26/12/2026; os subtipos dos objetos, 28/12): a região e os sítios dela, «Selo» e os seus tipos, a família e os
 * materiais, a parte da Bíblia e os livros. O de cima é também um valor da mesma chave («sitio=levante-sul»): marcado, vale por tudo o que
 * está nele. Puro, sem banco.
 */
import { CLASSES, type Classe } from '../banco/classes'
import { PARTES } from '../banco/passagensBiblicas'
import { alternarFiltro, type ChaveDeFaceta, type Filtros } from './filtros'

interface Grupo {
  id: string
  nome: string
  valores: readonly string[]
}

/** O material que não está em nenhuma família (a argila) fica no nível de cima. */
const FAMILIAS: readonly Grupo[] = [
  { id: 'fam-pedra', nome: 'Pedra', valores: ['esteatita', 'calcario', 'basalto', 'pedra', 'cornalina', 'agata', 'jaspe', 'ametista', 'quartzo', 'lapis', 'hematita'] },
  { id: 'fam-composto', nome: 'Faiança, vidro e compósitos', valores: ['composito', 'faianca', 'pasta', 'vidro'] },
  { id: 'fam-metal', nome: 'Metal', valores: ['bronze', 'ouro', 'prata', 'metal'] },
  { id: 'fam-organico', nome: 'Osso, marfim e madeira', valores: ['osso', 'marfim', 'madeira', 'organico'] },
]
const DA_BIBLIA: readonly Grupo[] = PARTES.map((p, i) => ({ id: `parte-${i + 1}`, nome: p.nome, valores: p.livros }))
/** «alfabética semítica» é também a de quem o livro não diz mais; a egípcia, só o nome das três (pedido de 27/12/2026, 08:05). */
const ESCRITAS: readonly Grupo[] = [
  { id: 'alfabetica', nome: 'alfabética semítica', valores: ['aramaica', 'fenicia', 'quadrada', 'nabateia', 'paleo_hebraica', 'palmirena', 'protossinaitica', 'safaitica', 'samaritana', 'siriaca'] },
  { id: 'fam-egipcia', nome: 'egípcia', valores: ['demotica', 'hieratica', 'hieroglifica'] },
]
const GRUPOS_DE: Partial<Record<ChaveDeFaceta, readonly Grupo[]>> = { material: FAMILIAS, escrita: ESCRITAS, biblia: DA_BIBLIA }

const PAI = new Map<string, string>([
  ...Object.entries(GRUPOS_DE).flatMap(([chave, grupos]) => grupos.flatMap((g) => g.valores.map((v) => [`${chave}|${v}`, g.id] as [string, string]))),
  ...CLASSES.flatMap((c) => (c.pai ? [[`classe|${c.codigo}`, c.pai] as [string, string]] : [])),
])
/** O valor de cima (o do sítio, a região, quem sabe é a busca). */
export const paiDoValor = (chave: ChaveDeFaceta, valor: string): string | undefined => PAI.get(`${chave}|${valor}`)
export const nomeDoGrupo = (chave: ChaveDeFaceta, valor: string): string | undefined => GRUPOS_DE[chave]?.find((g) => g.id === valor)?.nome
export const ordemDaParte = (valor: string): number => DA_BIBLIA.findIndex((g) => g.id === valor)
export type { Classe }

/**
 * Marca ou desmarca numa lista com níveis. O de cima já vale pelos de dentro: marcá-lo tira os de dentro, e marcar um de dentro com o de
 * cima marcado estreita a busca a ele.
 */
export function alternarNaArvore(filtros: Filtros, chave: ChaveDeFaceta, valor: string, paiDe: (v: string) => string | undefined): Filtros {
  const antes = filtros[chave] ?? []
  if (antes.includes(valor)) return alternarFiltro(filtros, chave, valor)
  const acima = (v: string): string[] => {
    const p = paiDe(v)
    return p === undefined ? [] : [p, ...acima(p)]
  }
  const deCima = acima(valor)
  const sobra = antes.filter((v) => !deCima.includes(v) && !acima(v).includes(valor))
  return alternarFiltro({ ...filtros, [chave]: sobra }, chave, valor)
}
