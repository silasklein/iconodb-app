/**
 * A trilha do passo da leitura e os títulos que começam dentro dele (Tarefa 23 da Nunn; telas 1 e 6, decisão 110 q1 e q6;
 * q6 da decisão 93). Funções puras: src/banco/leitura.ts lê os caminhos, os grupos e os títulos em português e as chama.
 *
 * O caminho de títulos de um trecho (`passage.heading_path`, sem a sigla) é a matéria. Na trilha, cada título vira uma parte;
 * o grupo da autora (o capítulo, a subcoleção) toma o lugar do título que ele é (a profundidade do caminho dele), com o link
 * e o título português do grupo; a subcoleção de número composto («A.I.1», a faixa «1.2–1.3») cobre também os títulos logo
 * acima dela que o número resume. O título sem grupo leva o português dele, ou fica no alemão.
 */
import type { ParteDaTrilha, TituloNaLingua } from '../banco/tipos'

export type { ParteDaTrilha, TituloNaLingua }

/** Um grupo da autora do passo, do de cima ao mais interno: o rótulo em português e a profundidade do caminho dele. */
export interface GrupoDaTrilha {
  id: string
  rotulo: string
  /** Quantos títulos tem o caminho do grupo (`author_group.path`, sem a sigla). */
  profundidade: number
  /** `author_group.numero` («A.I.1», «1.2–1.3», «B»); null no grupo de cima sem ele. */
  numero: string | null
}

/** Os títulos que todos os caminhos têm, a partir do primeiro (os caminhos nulos não contam). */
export function prefixoComum(caminhos: readonly (readonly string[] | null | undefined)[]): string[] {
  const validos = caminhos.filter((c): c is readonly string[] => Array.isArray(c) && c.length > 0)
  if (validos.length === 0) return []
  const saida: string[] = []
  for (let j = 0; j < validos[0]!.length; j++) {
    const t = validos[0]![j]!
    if (!validos.every((c) => c[j] === t)) break
    saida.push(t)
  }
  return saida
}

/**
 * Os títulos que começam em `agora` em relação a `antes` (o trecho anterior do mesmo passo): do primeiro nível que muda ao
 * último de `agora`. Sem um dos dois, nenhum (nada se sabe da mudança).
 */
export function cabecalhosQueComecam(antes: readonly string[] | null | undefined, agora: readonly string[] | null | undefined): string[] {
  if (!antes || !agora) return []
  let j = 0
  while (j < agora.length && j < antes.length && antes[j] === agora[j]) j++
  return agora.slice(j)
}

/** Quantos títulos do caminho o número da subcoleção resume: as partes dele («A.I.1» → 3); a faixa conta pelo começo. */
export function nivelDeUmGrupo(numero: string | null | undefined): number {
  const comeco = (numero ?? '').split(/[–-]/)[0] ?? ''
  return Math.max(1, comeco.split('.').filter((p) => p.trim() !== '').length)
}

/**
 * A trilha do passo: `niveis` (os títulos do caminho, sem a sigla) e os `grupos` do passo; `titulo` dá o título de um nível
 * na língua da página, `rota` a rota de um nível sem grupo (ou null). O grupo mais fundo que os níveis vem no fim.
 */
export function trilhaDoPasso(
  niveis: readonly string[],
  grupos: readonly GrupoDaTrilha[],
  titulo: (nivel: string, j: number) => TituloNaLingua,
  rota: (j: number) => string | null = () => null,
): ParteDaTrilha[] {
  const partes: ParteDaTrilha[] = niveis.map((de, j) => {
    const t = titulo(de, j)
    const r = rota(j)
    return { rotulo: t.texto, ...(t.lang ? { lang: t.lang } : {}), ...(r ? { rota: r } : {}) }
  })
  const deGrupo = new Set<number>()
  const fundo: ParteDaTrilha[] = []
  for (const g of grupos) {
    const parte: ParteDaTrilha = { rotulo: g.rotulo, grupo: g.id }
    const i = g.profundidade - 1
    if (i >= 0 && i < partes.length) {
      partes[i] = parte
      deGrupo.add(i)
    } else fundo.push(parte)
  }
  const cobertos = new Set<number>()
  for (const g of grupos) {
    const i = g.profundidade - 1
    for (let k = 1; k < nivelDeUmGrupo(g.numero); k++) if (i - k >= 0 && !deGrupo.has(i - k)) cobertos.add(i - k)
  }
  return [...partes.filter((_, j) => !cobertos.has(j)), ...fundo]
}
