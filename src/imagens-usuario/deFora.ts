/** As imagens à vista de um objeto e as de fora (as removidas, as compostas, as repetidas). Puro: a página, as miniaturas e o banco usam o mesmo. */
import type { Imagem } from '../banco/tipos'

/** O livro e o número de que uma imagem é («IPIAO IV: 1789»); null quando o crédito dela já o diz (as publicações do usuário, a CSSL). */
export type FonteDaImagem = (itemId: string, imagemId?: string) => string | null

export type NaOrdem = { id: string; itemId?: string; ordinal: number; credito?: string | null; creditoPt?: string | null } & Pick<Imagem, 'fora'>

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
