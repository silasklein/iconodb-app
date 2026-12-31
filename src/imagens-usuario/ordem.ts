/**
 * A ordem das imagens de um objeto escolhida pela pessoa (pedido do usuário de 27/11/2026): qualquer imagem (do livro, da
 * CSSL ou do usuário) pode ir para qualquer lugar, e a primeira é também a capa do objeto nas grades. FORMATO DO EVENTO
 * (o porte em Python, `iconodb/usuario.py`, aceita o tipo e o deixa na camada):
 *
 *   tipo "ordem", reg = o alvo (o número do objeto, «CA00023», ou o id de um objeto SKC, «OB-…»), campos:
 *     imagens   [id, …]   os ids na ordem escolhida (os do pacote, «IPIAO-0001-1», «CSSL-<uuid>-1», e os do usuário, «IM-…»)
 *   op "criar" / "alterar": a lista inteira (o campo é um só: a última gravação vale, como a ordem de uma coleção).
 *   op "excluir": volta à ordem padrão (a das regras: o desenho primeiro, depois as da CSSL, depois as do usuário).
 *
 * Na tela, as imagens da lista vêm primeiro, na ordem dela; as que a lista não tem (uma imagem nova, um pacote novo) vêm
 * depois, na ordem padrão. Um id da lista que o objeto não tem mais é ignorado. A exceção são as imagens das publicações do
 * próprio usuário (regra dele de 23/12/2026: a peça abre sempre no desenho do artigo dele): enquanto a lista não as tem, elas
 * vêm antes dela; depois que ele as põe num lugar, vale o lugar.
 *
 * As imagens removidas (pedido do usuário de 05/12/2026: muitos objetos têm o mesmo desenho duas vezes, o da CSSL e o do
 * IPIAO, e a pessoa decide depois qual fica): o campo `ocultas` do mesmo registro, a lista dos ids que não aparecem no
 * objeto (nem na capa). É reversível — os arquivos do pacote ficam; «Restaurar» tira o id da lista — e vale mesmo depois
 * de «Ordem padrão» (o `excluir` volta só a ordem). Gravado só com `ocultas`, o registro não tem ordem escolhida.
 *
 * As que o pacote deixa fora da peça (`Imagem.fora`; pedido do usuário de 27/12/2026): a figura composta, a que tem legendas por
 * cima e a repetida. Também ficam em «Removidas», com o motivo, e «Restaurar» as devolve: o campo `mostradas` do mesmo registro.
 */
import { useCallback, useMemo } from 'react'
import { eImagemDasMinhasPublicacoes } from '../cssl/ordem'
import { estadoAtual, registrarVarios, useEstado } from '../usuario/estado'
import type { Estado } from '../usuario/fusao'
import { type FonteDaImagem, type NaOrdem, separarAsDeFora } from './deFora'

export { type FonteDaImagem, separarAsDeFora } from './deFora'

const eListaDeIds = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string' && v.length > 0)

/** A ordem escolhida para o objeto, ou null (vale a padrão). */
export function ordemDoObjeto(estado: Estado, alvo: string): readonly string[] | null {
  const r = estado.registro('ordem', alvo)
  if (!r || r.excluido) return null
  return eListaDeIds(r.campos.imagens) ? r.campos.imagens : null
}

/** As imagens removidas do objeto (ids), mesmo com a ordem de volta à padrão. */
export function ocultasDoObjeto(estado: Estado, alvo: string): readonly string[] {
  const r = estado.registro('ordem', alvo)
  return r && eListaDeIds(r.campos.ocultas) ? r.campos.ocultas : NENHUMA
}
const NENHUMA: readonly string[] = []

/** As que o pacote deixa de fora e a pessoa trouxe de volta (ids). */
export function mostradasDoObjeto(estado: Estado, alvo: string): readonly string[] {
  const r = estado.registro('ordem', alvo)
  return r && eListaDeIds(r.campos.mostradas) ? r.campos.mostradas : NENHUMA
}

/** As imagens removidas do objeto (re-renderiza só quando a lista muda). */
export function useOcultas(alvo: string): readonly string[] {
  return useEstado(useCallback((e: Estado) => ocultasDoObjeto(e, alvo), [alvo]))
}

/** Remove a imagem `id` do objeto (fica na lista das removidas; reversível). */
export async function ocultarImagem(alvo: string, id: string): Promise<void> {
  const atuais = ocultasDoObjeto(estadoAtual(), alvo)
  if (atuais.includes(id)) return
  await gravarOcultas(alvo, [...atuais, id])
}

/** Devolve ao objeto a imagem `id` removida (`doPacote`: a que o pacote deixa de fora). */
export async function restaurarImagem(alvo: string, id: string, doPacote = false): Promise<void> {
  const [ocultas, mostradas] = [ocultasDoObjeto(estadoAtual(), alvo), mostradasDoObjeto(estadoAtual(), alvo)]
  const campos = {
    ...(ocultas.includes(id) ? { ocultas: ocultas.filter((x) => x !== id) } : {}),
    ...(doPacote && !mostradas.includes(id) ? { mostradas: [...mostradas, id] } : {}),
  }
  if (Object.keys(campos).length > 0) await gravarCampos(alvo, campos)
}

const gravarOcultas = (alvo: string, ids: readonly string[]) => gravarCampos(alvo, { ocultas: [...ids] })

async function gravarCampos(alvo: string, campos: Record<string, string[]>): Promise<void> {
  if (!alvo) throw new Error('ordem sem alvo')
  const r = estadoAtual().registro('ordem', alvo)
  await registrarVarios([{ tipo: 'ordem', reg: alvo, op: r ? 'alterar' : 'criar', campos }])
}

/** A ordem escolhida para o objeto (re-renderiza só quando ela muda). */
export function useOrdemDasImagens(alvo: string): readonly string[] | null {
  return useEstado(useCallback((e: Estado) => ordemDoObjeto(e, alvo), [alvo]))
}

/** As imagens na ordem escolhida (as da lista primeiro; as outras depois, na ordem dada), com o `ordinal` renumerado. */
export function aplicarOrdem<T extends { id: string; ordinal: number }>(imagens: readonly T[], ordem: readonly string[] | null): T[] {
  if (!ordem || ordem.length === 0) return imagens.slice()
  const posicao = new Map<string, number>()
  ordem.forEach((id, i) => {
    if (!posicao.has(id)) posicao.set(id, i)
  })
  const escolhidas = imagens.filter((i) => posicao.has(i.id)).sort((a, b) => posicao.get(a.id)! - posicao.get(b.id)!)
  const resto = imagens.filter((i) => !posicao.has(i.id))
  // a publicação do usuário que chegou depois da escolha (a primeira da ordem padrão é o desenho dela; src/cssl/ordem.ts)
  const minhas = imagens[0] && eImagemDasMinhasPublicacoes(imagens[0]) && !posicao.has(imagens[0].id) ? resto.filter(eImagemDasMinhasPublicacoes) : []
  return [...minhas, ...escolhidas, ...resto.filter((i) => !minhas.includes(i))].map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 }))
}

/**
 * As imagens do objeto na ordem escolhida, sem as removidas (a mesma lista enquanto nada muda), as removidas e se há uma
 * escolha. Com todas removidas, a lista à vista fica vazia (o objeto mostra «sem imagem»; as removidas seguem no Ordenar).
 */
export function useImagensNaOrdem<T extends NaOrdem>(alvo: string, imagens: readonly T[], fonte?: FonteDaImagem): { imagens: T[]; ocultas: T[]; escolhida: boolean } {
  const ordem = useOrdemDasImagens(alvo)
  const fora = useOcultas(alvo)
  const mostradas = useEstado(useCallback((e: Estado) => mostradasDoObjeto(e, alvo), [alvo]))
  return useMemo(() => ({ ...separarAsDeFora(aplicarOrdem(imagens, ordem), fora, mostradas, fonte), escolhida: ordem !== null }), [imagens, ordem, fora, mostradas, fonte])
}

/**
 * Grava a ordem nova (a lista inteira, como está na tela). Um registro que este aparelho não conhece, ou que voltou à ordem
 * padrão, grava também um `restaurar` na mesma gravação (a escolha mais nova vence a volta à padrão feita noutro aparelho).
 */
export async function gravarOrdem(alvo: string, ids: readonly string[]): Promise<void> {
  if (!alvo) throw new Error('ordem sem alvo')
  if (!eListaDeIds(ids) || new Set(ids).size !== ids.length) throw new Error('ordem com id vazio ou repetido')
  const r = estadoAtual().registro('ordem', alvo)
  await registrarVarios([
    { tipo: 'ordem', reg: alvo, op: r ? 'alterar' : 'criar', campos: { imagens: [...ids] } },
    ...(!r || r.excluido ? [{ tipo: 'ordem' as const, reg: alvo, op: 'restaurar' as const, campos: {} }] : []),
  ])
}

/** Move a imagem `id` para a posição `para` (0 = a primeira) da lista `atual` (a ordem na tela) e grava. */
export async function moverImagemPara(alvo: string, atual: readonly string[], id: string, para: number): Promise<{ para: number; total: number }> {
  const de = atual.indexOf(id)
  if (de < 0) throw new Error(`a imagem ${id} não é deste objeto`)
  const destino = Math.max(0, Math.min(atual.length - 1, para))
  const nova = atual.slice()
  nova.splice(de, 1)
  nova.splice(destino, 0, id)
  await gravarOrdem(alvo, nova)
  return { para: destino, total: nova.length }
}

/** Volta à ordem padrão (exclui a escolha). Sem escolha viva, não grava nada. */
export async function voltarAOrdemPadrao(alvo: string): Promise<boolean> {
  const r = estadoAtual().registro('ordem', alvo)
  if (!r || r.excluido) return false
  await registrarVarios([{ tipo: 'ordem', reg: alvo, op: 'excluir', campos: {} }])
  return true
}
