import type { Termo } from '../banco/tipos'
import { ABREVIACOES } from '../banco/paragrafos'

/**
 * «O que a fonte diz» (22/12/2026): a frase inteira da fonte que sustenta uma hipótese com dúvida, em português quando dá para
 * saber qual é a frase da tradução; senão, a do original. Nunca uma frase «provável»: ou a âncora da hipótese está no texto em
 * português, ou o original e a tradução têm o mesmo número de frases e vale a de mesma posição (medido na CSSL: 96%).
 * Tudo em CODE POINTS, como as posições do banco (R49).
 */

export interface FraseDaFonte {
  texto: string
  /** A língua em que a frase está («pt-BR», «de», «en», «fr»). */
  lingua: string
  /** Os termos marcados na frase (só na tradução), nas posições dela. */
  termos: Termo[]
}

export interface TextoDaHipotese {
  original: string
  lingua: string
  pt: string | null
  termos: Termo[]
}

const FECHA = /[»«”"’')\]]/u
const ABRE_FRASE = /[\p{Lu}«»„“"‘([①-⑳]/u
/** Outras abreviações das descrições da CSSL, além das dos livros. */
const DA_CSSL = new Set(['zw', 'inv', 'col', 'esp', 'incl', 'excl', 'max', 'min', 'resp', 'av', 'séc', 'pág', 'art', 'mus', 'obv', 'rev'])
/** O ordinal alemão («im 5. Jh.», «der 18. Dyn.») não acaba a frase. */
const DEPOIS_DO_ORDINAL = /^(?:Jh|Jhs|Jhd|Jhdt|Jt|Jahrh|Jahrhunderts?|Jahrtausends?|Dyn|Dynastie)(?!\p{L})/u

/** As frases de um texto, como intervalos de code points. Só o ponto separa («weibliche? Figur» é uma frase só), nunca dentro de parênteses. */
export function frasesDoTexto(cp: readonly string[]): { inicio: number; fim: number }[] {
  const saida: { inicio: number; fim: number }[] = []
  let inicio = 0
  let dentro = 0
  for (let i = 0; i < cp.length; i++) {
    const c = cp[i]!
    if (c === '(' || c === '[') dentro++
    else if (c === ')' || c === ']') dentro = Math.max(0, dentro - 1)
    if (c !== '.' || dentro > 0) continue
    let fim = i + 1
    while (fim < cp.length && FECHA.test(cp[fim]!)) fim++
    let seguinte = fim
    while (seguinte < cp.length && /\s/u.test(cp[seguinte]!)) seguinte++
    if (seguinte === fim || seguinte >= cp.length || !ABRE_FRASE.test(cp[seguinte]!)) continue
    let p = i
    while (p > inicio && /[\p{L}\p{N}.]/u.test(cp[p - 1]!)) p--
    const palavra = cp.slice(p, i).join('').replace(/^\.+/, '')
    if (/^\p{L}$/u.test(palavra) || ABREVIACOES.has(palavra.toLowerCase()) || DA_CSSL.has(palavra.toLowerCase())) continue
    if (/^\d+$/.test(palavra) && DEPOIS_DO_ORDINAL.test(cp.slice(seguinte, seguinte + 16).join(''))) continue
    saida.push({ inicio, fim })
    inicio = seguinte
    i = seguinte - 1
  }
  if (inicio < cp.length) saida.push({ inicio, fim: cp.length })
  return saida
}

const indiceDa = (frases: readonly { inicio: number; fim: number }[], posicao: number) => frases.findIndex((f, i) => posicao < f.fim || i === frases.length - 1)

/** A frase (ou as frases, quando o recorte passa de uma) que contém o intervalo; os termos que cabem nela, nas posições dela. */
function recorte(cp: readonly string[], frases: readonly { inicio: number; fim: number }[], de: number, ate: number, termos: readonly Termo[]): Pick<FraseDaFonte, 'texto' | 'termos'> {
  const inicio = frases[de]!.inicio
  const fim = frases[Math.max(de, ate)]!.fim
  return {
    texto: cp.slice(inicio, fim).join(''),
    termos: termos.filter((t) => t.inicio >= inicio && t.fim <= fim).map((t) => ({ ...t, inicio: t.inicio - inicio, fim: t.fim - inicio })),
  }
}

/** A frase da fonte para a hipótese; null quando a hipótese não diz de onde veio (sem âncora e sem a posição da citação). */
export function fraseDaHipotese(
  { original, lingua, pt, termos }: TextoDaHipotese,
  h: { citacaoInicio: number | null; citacaoFim: number | null; ancora: { inicio: number; fim: number } | null },
): FraseDaFonte | null {
  const cpPt = pt ? [...pt] : null
  const frasesPt = cpPt ? frasesDoTexto(cpPt) : []
  if (cpPt && frasesPt.length > 0 && h.ancora && h.ancora.inicio < cpPt.length)
    return { ...recorte(cpPt, frasesPt, indiceDa(frasesPt, h.ancora.inicio), indiceDa(frasesPt, Math.max(h.ancora.inicio, h.ancora.fim - 1)), termos), lingua: 'pt-BR' }
  if (h.citacaoInicio === null) return null
  const cp = [...original]
  const frases = frasesDoTexto(cp)
  if (frases.length === 0 || h.citacaoInicio >= cp.length) return null
  const de = indiceDa(frases, h.citacaoInicio)
  const ate = indiceDa(frases, Math.max(h.citacaoInicio, (h.citacaoFim ?? h.citacaoInicio + 1) - 1))
  if (cpPt && frasesPt.length === frases.length) return { ...recorte(cpPt, frasesPt, de, ate, termos), lingua: 'pt-BR' }
  return { ...recorte(cp, frases, de, ate, []), lingua }
}
