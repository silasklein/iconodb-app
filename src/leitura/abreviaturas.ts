/**
 * As abreviaturas das remissões, iguais em todos os livros (decisão do usuário de 28/12/2026): «fig. 12», «pr. 3», «nº 5», «p. 40»,
 * «n. 7», seja qual for a língua do livro. O pacote já traz assim as traduções (`iconodb.abreviaturas_pt`, a mesma função em
 * Python); aqui ficam as referências, os rótulos e a bibliografia da CSSL, que o pacote guarda como impressos. O original não muda.
 */
import type { LinkNoTexto } from '../item/trechos'

export interface Troca {
  inicio: number
  fim: number
  novo: string
}

const ABRE = String.raw`\s?(?:[\[(“"*])?`
const N = String.raw`(?=${ABRE}(?:\d|[IVXLCDM]+[A-Za-z]{0,2}\b|[A-Z]{1,3}[\s:.,]?\d|S\. \d|[a-z]\b|xxx|anexa\b))`
const ROMANO = String.raw`(?=\d|[IVXLC]+[A-Za-z]{0,2}\b)`
const NUMERO = String.raw`(?=${ABRE}(?:\d|(?:[A-Z][A-Za-z]{0,5}[.:]?\s?){1,2}\d|[IVXLC]+\.\d|de (?:inventário|registro)\b))`
const LISTA = String.raw`(?=${ABRE}\d+[a-z]?(?:\s?[–-]\s?\d|,\s\d|\s(?:e|u\.|und|and|&)\s\d))`
const MEIO = String.raw`(?<=[^\s.!?–—|-] )`
const SO_NUMERO = String.raw`(?=\d+(?![\dºª°]))`
const FORMAS: readonly (readonly [string, string])[] = [
  ['figs.', String.raw`(?:Abbn|[Ff]igs|[Ii]llus)\.\s?${N}`],
  ['figs.', String.raw`[Ff]igs\s(?=\d)`],
  ['figs.', String.raw`Abb\.\s?${LISTA}`],
  ['fig.', String.raw`Abb\.(?:\s?${N}|\s?(?=\w)|(?=[\s\]),;]))`],
  ['fig.', String.raw`(?:[Ff]ig|[Ii]ll)\.\s?${N}`],
  ['fig.', String.raw`(?:Abb|[Ff]ig)\s(?=\d)`],
  ['prs.', String.raw`(?:[Pp]ls|Taff|Tafn|[Pp]lates)\.?\s?${ROMANO}`],
  ['pr.', String.raw`(?:Taf|Tf|[Pp]l)\.\s?${N}`],
  ['pr.', String.raw`(?:Taf|Tf|[Pp]l|[Pp]late)\s${ROMANO}`],
  ['nºs', String.raw`(?:(?:Nrn|Nos|nos)\.|[Nn]°s\.?)\s?${NUMERO}`],
  ['nºs', String.raw`(?:Nr|No)\.\s?${LISTA}`],
  ['nº', String.raw`(?:(?:Nr|No|no)\.|[Nn]°\.?)\s?${NUMERO}`],
  ['nº', String.raw`Nr\s(?=\d)`],
  ['nº', String.raw`(?:${MEIO}|(?<=\())No\s${SO_NUMERO}`],
  ['nºs', String.raw`(?:${MEIO}|(?<=\())Nos\s${SO_NUMERO}`],
  ['p.', String.raw`(?<!Nr\. )(?<!nº )(?<!Quadrado )(?<!R\.)(?<!\bME )SS?\.\s(?=\d)(?!113, nível)`],
  ['n.', String.raw`Anmn?\.\s?(?=[\d*])`],
]
const RE = new RegExp(String.raw`(?<![\p{L}\p{N}_-])(?:${FORMAS.map(([, rx]) => `(${rx})`).join('|')})`, 'gu')
const FAIXA = /^(\d+)[a-z]?\s?[–-]\s?(\d+)/
const FORA = /\(“[^”]*”\)|\(«[^»]*»\)|\("[^"]*"\)/g
const FRASE = /(?:^|[\n\t]|[.!?…][”’"»]?\s+)$/
const ABREVIA =
  /(?:(?<![\p{L}\p{N}_])(?:cf|Cf|vgl|ver|u|p|pp|n|fig|figs|pr|prs|cap|vol|t|ed|eds|al|ibid|id|op|cit|ca|c|séc|aprox|col|cols|esp|v|vs|ss|Mus|Inv|inv|St|Dr|Reg|Cat|cat|Kat|Bd|Jh|App|Pl|Taf|Abb|\d{4}[a-z]?|[A-Z])\.\s+)$/u

/** As trocas do texto, em ordem. `solta`: uma referência sem frase («Taf. 9,1»), que começa por minúscula. */
export function trocasDasAbreviaturas(texto: string, solta = false): Troca[] {
  const fora = [...texto.matchAll(FORA)].map((m) => [m.index, m.index + m[0].length] as const)
  const saida: Troca[] = []
  for (const m of texto.matchAll(RE)) {
    if (fora.some(([a, b]) => a <= m.index && m.index < b)) continue
    let novo = FORMAS[m.slice(1).findIndex((g) => g !== undefined)]![0]
    const fim = m.index + m[0].length
    if (novo === 'nºs' && /^N[ro](?![ns])/.test(m[0])) {
      const f = FAIXA.exec(texto.slice(fim)) // «Nr. 81-2009» é um inventário, não uma faixa
      if (f && f[2]!.length === 4 && f[1]!.length < 4 && Number(f[2]) > 1800) novo = 'nº'
    }
    const antes = texto.slice(Math.max(0, m.index - 60), m.index)
    if (!solta && /^[fp]/.test(novo) && novo !== 'p.' && /^\p{Lu}/u.test(m[0]) && FRASE.test(antes) && !ABREVIA.test(antes)) novo = novo[0]!.toUpperCase() + novo.slice(1)
    if (!(m[0].endsWith('.') && /^[\s\]),;]/.test(texto.slice(fim)))) novo += ' '
    if (novo !== m[0]) saida.push({ inicio: m.index, fim, novo })
  }
  return saida
}

export function aplicarTrocas(texto: string, trocas: readonly Troca[]): string {
  let saida = ''
  let em = 0
  for (const t of trocas) {
    saida += texto.slice(em, t.inicio) + t.novo
    em = t.fim
  }
  return saida + texto.slice(em)
}

/** O texto com as abreviaturas da casa («Abb. 12» → «fig. 12»). */
export const abreviar = (texto: string): string => aplicarTrocas(texto, trocasDasAbreviaturas(texto))

/** A referência solta («Taf. 9,1» → «pr. 9,1»; «AI/Nr. 907» → «AI/nº 907»). */
export const abreviarReferencia = (texto: string): string => aplicarTrocas(texto, trocasDasAbreviaturas(texto, true))

/** Uma posição do texto de antes no de depois (`doFim`: o fim, exclusivo, de um trecho). */
export function posicaoDepois(trocas: readonly Troca[], i: number, doFim = false): number {
  let d = 0
  for (const t of trocas) {
    if (i <= t.inicio) break
    if (i < t.fim) return t.inicio + d + (doFim ? t.novo.length : 0)
    d += t.novo.length - (t.fim - t.inicio)
  }
  return i + d
}

/** O texto com links, os dois nas posições novas. */
export function abreviarComLinks(texto: string, links: readonly LinkNoTexto[], solta = true): { texto: string; links: LinkNoTexto[] } {
  const trocas = trocasDasAbreviaturas(texto, solta)
  if (trocas.length === 0) return { texto, links: [...links] }
  return { texto: aplicarTrocas(texto, trocas), links: links.map((l) => ({ ...l, inicio: posicaoDepois(trocas, l.inicio), fim: posicaoDepois(trocas, l.fim, true) })) }
}
