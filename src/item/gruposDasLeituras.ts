import type { Leitura } from '../banco/tipos'

/** O parágrafo de um texto corrido (`PA-KLEIN-2026a-11.5.1-txt-3`), não a descrição do catálogo. */
const PARAGRAFO = /-txt-\d+$/
/** A entrada da peça no catálogo de moedas (Meshorer e Qedar 1999: `PA-…-1999-CAT.040-txt-1`, o anverso, e o reverso): o que o livro descreve, antes do que diz dela;
 * e a do catálogo de Kletter 1996 (os apêndices 2 a 5, no fim do livro: «…-AP2.1-txt-8»), antes dos capítulos que falam dela. */
export const daEntrada = (passagemId: string): boolean => /-CAT\.[^-]+-txt-\d+$|^PA-KLETTER-1996-(?:AP[2-5]|KAT)\.[^-]+-txt-\d+$/.test(passagemId)

/**
 * As leituras da peça por texto (23/12/2026): os parágrafos seguidos do mesmo texto corrido sobre a mesma peça (a mesma fonte) são
 * uma leitura só, com a fonte uma vez e um «Ler tudo»; a entrada do catálogo, à parte. Cada grupo são os índices em `leituras`, na ordem.
 */
export function gruposDasLeituras(leituras: readonly Pick<Leitura, 'fonte' | 'itemId' | 'passagemId'>[]): number[][] {
  const grupos: number[][] = []
  leituras.forEach((l, i) => {
    const antes = leituras[i - 1]
    if (antes && antes.itemId === l.itemId && antes.fonte === l.fonte && PARAGRAFO.test(antes.passagemId) && PARAGRAFO.test(l.passagemId) && daEntrada(antes.passagemId) === daEntrada(l.passagemId)) grupos[grupos.length - 1]!.push(i)
    else grupos.push([i])
  })
  return grupos
}
