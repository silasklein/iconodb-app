/**
 * Mesclar verbetes do glossário (04/12/2026; design: docs/superpowers/specs/2026-12-04-mesclar-verbetes-design.md), como a
 * mescla dos sítios: o registro `verbete` do que SAI tem `mescladoEm` = o id do que fica (um `alterar`); `null` desfaz. Nada
 * é apagado nem reescrito: as hipóteses, as notas e os `[[GL-…]]` continuam apontando para o que saiu, e as telas os mostram
 * no que fica (o destino, no fim da cadeia). Um círculo (dois aparelhos sem internet) não mescla ninguém do círculo; um
 * verbete seu excluído não mescla; um valor que não é o número de um verbete, ou o próprio, não vale.
 */
import { useLido } from '../usuario/useLido'
import type { Estado } from '../usuario/estado'
import { eVerbeteSkc, RE_VERBETE_DO_PACOTE } from './modelo'

export const eIdDeVerbete = (id: unknown): id is string => typeof id === 'string' && (eVerbeteSkc(id) || RE_VERBETE_DO_PACOTE.test(id))

export interface MesclasDoGlossario {
  /** O verbete que vale por este: o fim da cadeia (ele mesmo, se não foi mesclado). */
  destino(id: string): string
  /** O verbete em que este foi mesclado diretamente (o `mescladoEm` que vale), ou null. */
  mesclouEm(id: string): string | null
  /** Os mesclados neste, diretos e indiretos, em ordem de id ([] se nenhum). */
  absorvidos(id: string): string[]
  /** Absorvido → destino final, em ordem de id. */
  mapa: ReadonlyMap<string, string>
}

export function mesclasDoGlossario(estado: Estado): MesclasDoGlossario {
  const arestas = new Map<string, string>()
  for (const r of estado.registros.get('verbete')?.values() ?? []) {
    const para = r.campos.mescladoEm
    if (r.excluido || !eIdDeVerbete(para) || para === r.id) continue
    arestas.set(r.id, para)
  }
  // Os do círculo perdem a aresta (ninguém do círculo é mesclado).
  const noCirculo = new Set<string>()
  const vistos = new Set<string>()
  for (const inicio of arestas.keys()) {
    if (vistos.has(inicio)) continue
    const caminho: string[] = []
    const noCaminho = new Map<string, number>()
    let atual: string | undefined = inicio
    while (atual !== undefined && !vistos.has(atual)) {
      noCaminho.set(atual, caminho.length)
      caminho.push(atual)
      vistos.add(atual)
      const prox: string | undefined = arestas.get(atual)
      if (prox !== undefined && noCaminho.has(prox)) {
        for (const x of caminho.slice(noCaminho.get(prox))) noCirculo.add(x)
        break
      }
      atual = prox
    }
  }
  for (const x of noCirculo) arestas.delete(x)
  const destino = (id: string): string => {
    let atual = id
    for (let passos = 0; passos <= arestas.size; passos++) {
      const prox = arestas.get(atual)
      if (prox === undefined) return atual
      atual = prox
    }
    return atual
  }
  const mapa = new Map([...arestas.keys()].sort().map((k) => [k, destino(k)] as const))
  const porDestino = new Map<string, string[]>()
  for (const [de, para] of mapa) (porDestino.get(para) ?? porDestino.set(para, []).get(para)!).push(de)
  return {
    destino,
    mesclouEm: (id) => arestas.get(id) ?? null,
    absorvidos: (id) => porDestino.get(id) ?? [],
    mapa,
  }
}

/** As mesclas do glossário de agora (refaz só quando um verbete muda). */
export const useMesclasDoGlossario = (): MesclasDoGlossario => useLido(['verbete'], 'mesclas', mesclasDoGlossario)

/** Qual fica, sugerido: o de mais objetos; empate, o dos livros; depois o menor número. */
export function sugestaoDeQualFica(a: { id: string; objetos: number }, b: { id: string; objetos: number }): string {
  if (a.objetos !== b.objetos) return a.objetos > b.objetos ? a.id : b.id
  const livroA = !eVerbeteSkc(a.id)
  const livroB = !eVerbeteSkc(b.id)
  if (livroA !== livroB) return livroA ? a.id : b.id
  return a.id < b.id ? a.id : b.id
}
