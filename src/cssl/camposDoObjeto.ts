/**
 * O material, o peso e o estado de conservação da CSSL como campos da ficha (pedidos do usuário, 05/12/2026: «adicione as
 * categorias peso e estado de conservação; veja o que dos dados já entrados deve ir para lá» e «adicione também material»).
 *
 * Na CSSL os dois vêm dentro do campo «objeto», como trechos rotulados («Preservation: broken. …», «Weight: 2.10 gr.»), e
 * a tradução tem os mesmos rótulos («Conservação:», «Peso:»). Aqui os trechos saem do objeto e viram campos próprios, no
 * original e no português; as marcas de termos e as remissões acompanham o texto (posições em UTF-16).
 */
import type { Termo } from '../banco/tipos'
import type { LinkNoTexto } from '../item/trechos'

export type CampoSeparado = 'material' | 'peso' | 'conservacao'

/** Os rótulos dos trechos do objeto na CSSL, no original (inglês) e no português; a ordem não importa. */
const ROTULOS = {
  original: ['Measurements', 'Material', 'Preservation', 'Engraving', 'Mounting', 'Weight', 'Coating', 'Remarks', 'Group attribution', 'Colour', 'Special form'],
  pt: ['Medidas', 'Material', 'Conservação', 'Gravação', 'Engaste', 'Peso', 'Revestimento', 'Observações', 'Atribuição a grupo', 'Cor', 'Forma especial'],
} as const

const ALVO: Record<'original' | 'pt', Record<CampoSeparado, string>> = {
  original: { material: 'Material', peso: 'Weight', conservacao: 'Preservation' },
  pt: { material: 'Material', peso: 'Peso', conservacao: 'Conservação' },
}

export interface TextoComMarcas {
  texto: string
  termos: Termo[]
  links: LinkNoTexto[]
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Onde começa cada trecho rotulado: no começo do texto ou depois de «. ». */
function inicios(texto: string, rotulos: readonly string[]): { rotulo: string; inicio: number; valor: number }[] {
  const re = new RegExp(`(?:^|(?<=\\. ))(${rotulos.map(escapar).join('|')}): `, 'g')
  const out: { rotulo: string; inicio: number; valor: number }[] = []
  for (const m of texto.matchAll(re)) out.push({ rotulo: m[1]!, inicio: m.index!, valor: m.index! + m[0].length })
  return out
}

function recorte(t: TextoComMarcas, de: number, ate: number): TextoComMarcas {
  const dentro = <T extends { inicio: number; fim: number }>(xs: readonly T[]) =>
    xs.filter((x) => x.inicio >= de && x.fim <= ate).map((x) => ({ ...x, inicio: x.inicio - de, fim: x.fim - de }))
  return { texto: t.texto.slice(de, ate), termos: dentro(t.termos), links: dentro(t.links) }
}

/**
 * Separa do texto do objeto os trechos de material, peso e conservação. Devolve o objeto sem eles e os dois campos (sem o rótulo,
 * com o ponto final do original); um campo ausente fica `null`. Sem os rótulos, o texto volta inteiro.
 */
export function separarDoObjeto(
  t: TextoComMarcas,
  versao: 'original' | 'pt',
): { objeto: TextoComMarcas } & Record<CampoSeparado, TextoComMarcas | null> {
  const lista = inicios(t.texto, ROTULOS[versao])
  const campos: Record<CampoSeparado, TextoComMarcas | null> = { material: null, peso: null, conservacao: null }
  const cortes: [number, number][] = []
  for (const campo of ['material', 'peso', 'conservacao'] as const) {
    const k = lista.findIndex((x) => x.rotulo === ALVO[versao][campo])
    if (k < 0) continue
    const fimDoTrecho = k + 1 < lista.length ? lista[k + 1]!.inicio : t.texto.length
    campos[campo] = recorte(t, lista[k]!.valor, t.texto.slice(0, fimDoTrecho).trimEnd().length)
    cortes.push([lista[k]!.inicio, fimDoTrecho])
  }
  if (cortes.length === 0) return { objeto: t, ...campos }
  cortes.sort((a, b) => a[0] - b[0])
  // o resto: o texto sem os trechos; marcas e links dos pedaços que ficam, com a posição corrigida
  let texto = ''
  const termos: Termo[] = []
  const links: LinkNoTexto[] = []
  let pos = 0
  for (const [de, ate] of [...cortes, [t.texto.length, t.texto.length] as [number, number]]) {
    const pedaco = recorte(t, pos, de)
    const base = texto.length
    texto += pedaco.texto
    termos.push(...pedaco.termos.map((x) => ({ ...x, inicio: x.inicio + base, fim: x.fim + base })))
    links.push(...pedaco.links.map((x) => ({ ...x, inicio: x.inicio + base, fim: x.fim + base })))
    pos = ate
  }
  return { objeto: { texto: texto.trimEnd(), termos, links }, ...campos }
}
