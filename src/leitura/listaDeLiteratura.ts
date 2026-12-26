/**
 * As listas «Literatur» que abrem os capítulos e as seções do IPIAO (trechos `PA-IPIAO-<página>-lit-<n>`; aprovado em 23/12/2026):
 * cada obra da lista abre a página dela na Bibliografia, e o resumo de um capítulo é o começo do texto, não a lista.
 */
import type { LinkNoTexto } from '../item/trechos'

/** Uma obra citada na lista, como impressa, na ordem do livro. */
export interface ObraDaLista {
  bruto: string
  bibId: string
}

export const ehListaDeLiteratura = (trechoId: string): boolean => /-lit-\d+$/.test(trechoId)

/** O trecho que resume a introdução: o primeiro que não é uma lista (ou a lista, quando só há ela). */
export const comecoDaIntroducao = <T extends { id: string }>(trechos: readonly T[]): T | undefined => trechos.find((t) => !ehListaDeLiteratura(t.id)) ?? trechos[0]

/** Os links das obras no texto da lista, o original ou o português: as citações vêm na ordem, e cada uma se procura depois da anterior. */
export function linksDasObras(texto: string, obras: readonly ObraDaLista[]): LinkNoTexto[] {
  const links: LinkNoTexto[] = []
  let desde = 0
  for (const { bruto, bibId } of obras) {
    // «Schroer 2011: 306»: o lugar na obra fica fora; os dois-pontos do título, não («Ashkelon Discovered: From Canaanites…»)
    const impressa = bruto.split(/(?<=\d[a-z]?\)?)\s*:|\s*:(?=\s*[\divxlcIVXLC]+\b)/)[0]!
    // nas traduções das publicações do usuário, «Keel e Uehlinger (1998» é «Keel and Uehlinger (1998», e o contrário
    const citacao = [impressa, impressa.replace(/(, [^,;]+) e (?=\p{L})/gu, '$1, and '), impressa.replace(/ e (?=\p{L})/gu, ' and '), impressa.replace(/,? and (?=\p{L})/gu, ' e ')].find((c) => texto.includes(c, desde)) ?? impressa
    const inicio = texto.indexOf(citacao, desde)
    if (inicio < 0) continue
    desde = inicio + citacao.length
    links.push({ inicio, fim: desde, destino: `/obra/${encodeURIComponent(bibId)}`, rotulo: `Abrir ${citacao} na bibliografia` })
  }
  return links
}

/** Os links da seção com os das obras citadas: onde os dois se cruzam, fica o da obra (a figura de outro livro, «KEEL, 1995, fig. 360»). */
export function comObras(daSecao: readonly LinkNoTexto[], obras: readonly LinkNoTexto[]): LinkNoTexto[] {
  return [...obras, ...daSecao.filter((l) => !obras.some((o) => o.inicio < l.fim && l.inicio < o.fim))].sort((a, b) => a.inicio - b.inicio)
}
