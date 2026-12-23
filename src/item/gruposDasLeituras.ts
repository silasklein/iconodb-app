import type { Leitura } from '../banco/tipos'

/** O parágrafo de um texto corrido (`PA-KLEIN-2026a-11.5.1-txt-3`), não a descrição do catálogo. */
const PARAGRAFO = /-txt-\d+$/

/**
 * As leituras da peça por texto (23/12/2026): os parágrafos seguidos do mesmo texto corrido sobre a mesma peça (a mesma fonte) são
 * uma leitura só, com a fonte uma vez e um «Ler tudo». Cada grupo são os índices em `leituras`, na ordem.
 */
export function gruposDasLeituras(leituras: readonly Pick<Leitura, 'fonte' | 'itemId' | 'passagemId'>[]): number[][] {
  const grupos: number[][] = []
  leituras.forEach((l, i) => {
    const antes = leituras[i - 1]
    if (antes && antes.itemId === l.itemId && antes.fonte === l.fonte && PARAGRAFO.test(antes.passagemId) && PARAGRAFO.test(l.passagemId)) grupos[grupos.length - 1]!.push(i)
    else grupos.push([i])
  })
  return grupos
}
