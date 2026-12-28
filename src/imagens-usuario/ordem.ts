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
import { useCallback, useEffect, useMemo, useState } from 'react'
import { miniaturaDaImagemDoLivro } from '../banco/consultas'
import type { Imagem } from '../banco/tipos'
import { miniaturaDaImagemDaCssl } from '../cssl/consultas'
import { eImagemDasMinhasPublicacoes } from '../cssl/ordem'
import { estadoAtual, registrarVarios, useEstado } from '../usuario/estado'
import type { Estado } from '../usuario/fusao'
import { imagensDoObjeto } from './registro'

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

/** O livro e o número de que uma imagem é («IPIAO IV: 1789»); null quando o crédito dela já o diz (as publicações do usuário, a CSSL). */
export type FonteDaImagem = (itemId: string, imagemId?: string) => string | null

type NaOrdem = { id: string; itemId?: string; ordinal: number; credito?: string | null; creditoPt?: string | null } & Pick<Imagem, 'fora'>

/** «IPIAO IV: 1789», da fonte da imagem; sem ela, «SKC 2024a, fig. 1c», do crédito «SKC 2024a, fig. 1c · Fig. 1a-e. Fonte: …». */
const ondeSaiu = (img: NaOrdem, fonte?: FonteDaImagem) => (img.itemId && fonte?.(img.itemId, img.id)) || (img.creditoPt ?? img.credito ?? '').split(' · ')[0]!.trim()

/**
 * As imagens à vista e as de fora: as que a pessoa removeu e as que o pacote deixa de fora (menos as que ela trouxe de volta). A
 * repetida só sai se a que fica no lugar dela está à vista; se não está (a CSSL ainda não chegou, ou a pessoa a removeu), fica a
 * primeira do grupo. A que fica toma o lugar da primeira do grupo na ordem, e o crédito dela diz onde mais a imagem saiu.
 */
export function separarAsDeFora<T extends NaOrdem>(todas: readonly T[], ocultas: readonly string[], mostradas: readonly string[] = [], fonte?: FonteDaImagem): { imagens: T[]; ocultas: T[] } {
  const sai = new Set(ocultas)
  for (const i of todas) if (i.fora && i.fora.motivo !== 'repetida' && !mostradas.includes(i.id)) sai.add(i.id)
  const grupos = new Map<string, T[]>()
  for (const i of todas) {
    if (i.fora?.motivo !== 'repetida' || !i.fora.fica || mostradas.includes(i.id) || sai.has(i.id)) continue
    grupos.set(i.fora.fica, [...(grupos.get(i.fora.fica) ?? []), i])
  }
  let vista = todas.slice()
  for (const [id, copias] of grupos) {
    const fica = todas.find((i) => i.id === id && !sai.has(i.id)) ?? copias[0]!
    const saem = copias.filter((i) => i.id !== fica.id)
    for (const i of saem) sai.add(i.id)
    const primeira = Math.min(...[fica, ...copias].map((i) => vista.findIndex((v) => v.id === i.id)))
    const tambem = [...new Set(saem.map((i) => ondeSaiu(i, fonte)))].filter((x) => x && x !== ondeSaiu(fica, fonte))
    const nota = tambem.length > 0 ? ` · também em ${tambem.join('; ')}` : ''
    const com = nota ? { ...fica, credito: `${fica.credito ?? ''}${nota}`, ...(fica.creditoPt ? { creditoPt: `${fica.creditoPt}${nota}` } : {}) } : fica
    vista = vista.filter((v) => v.id !== fica.id)
    vista.splice(primeira, 0, com)
  }
  if (sai.size === 0) return { imagens: vista, ocultas: [] }
  return {
    imagens: vista.filter((i) => !sai.has(i.id)).map((img, i) => (img.ordinal === i + 1 ? img : { ...img, ordinal: i + 1 })),
    ocultas: todas.filter((i) => sai.has(i.id)),
  }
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

// ---------------------------------------------------------------------------------------------------------------- capa

/** A capa do objeto pela ordem escolhida: a primeira imagem da lista (a do usuário pelo id; a do pacote pela miniatura). */
export type CapaDaOrdem = { tipo: 'usuario'; id: string } | { tipo: 'pacote'; caminho: string } | null

const caminhos = new Map<string, Promise<string | null>>()
/** A miniatura de uma imagem do pacote (do livro ou da CSSL), pelo id; null se o pacote não a tem. Guardada por id. */
export function miniaturaDaImagemDoPacote(id: string): Promise<string | null> {
  let p = caminhos.get(id)
  if (!p) {
    p = (id.startsWith('CSSL-') ? miniaturaDaImagemDaCssl(id) : miniaturaDaImagemDoLivro(id)).catch(() => null)
    caminhos.set(id, p)
  }
  return p
}
/** Esquece as miniaturas guardadas (um pacote novo). */
export function esquecerMiniaturasDaOrdem(): void {
  caminhos.clear()
}

/** A primeira imagem da ordem que o objeto ainda tem (uma do usuário excluída é pulada); null sem ordem. */
export function primeiraDaOrdem(estado: Estado, alvo: string): string | null {
  const ordem = ordemDoObjeto(estado, alvo)
  if (!ordem) return null
  const vivas = new Set(imagensDoObjeto(estado, alvo).map((i) => i.id))
  const fora = new Set(ocultasDoObjeto(estado, alvo))
  return ordem.find((id) => !fora.has(id) && (!id.startsWith('IM-') || vivas.has(id))) ?? null
}

/**
 * A miniatura `caminho` (a de sempre) é a de uma publicação do usuário, e a ordem que ele escolheu ainda não tem imagem dela:
 * a capa é essa, como na página da peça (`aplicarOrdem`).
 */
export function capaDaMinhaPublicacao(estado: Estado, alvo: string, caminho: string | null): boolean {
  if (!caminho || !/(?:^|\/)imagens\/KLEIN\//.test(caminho)) return false
  return !(ordemDoObjeto(estado, alvo) ?? []).some((id) => eImagemDasMinhasPublicacoes({ id }))
}

/**
 * A capa do objeto pela ordem escolhida. `undefined` enquanto procura a miniatura de uma imagem do pacote; null sem ordem
 * (ou com uma primeira que o pacote não tem mais: vale a capa de sempre).
 */
export function useCapaDaOrdem(alvo: string): CapaDaOrdem | undefined {
  const primeira = useEstado(useCallback((e: Estado) => primeiraDaOrdem(e, alvo), [alvo]))
  const doUsuario = primeira?.startsWith('IM-') ?? false
  const [achada, setAchada] = useState<{ id: string; caminho: string | null } | null>(null)
  useEffect(() => {
    if (!primeira || doUsuario) return
    let vivo = true
    void miniaturaDaImagemDoPacote(primeira).then((caminho) => {
      if (vivo) setAchada({ id: primeira, caminho })
    })
    return () => {
      vivo = false
    }
  }, [primeira, doUsuario])
  if (!primeira) return null
  if (doUsuario) return { tipo: 'usuario', id: primeira }
  if (achada?.id !== primeira) return undefined
  return achada.caminho ? { tipo: 'pacote', caminho: achada.caminho } : null
}
