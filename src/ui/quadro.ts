/**
 * O quadro dentro do texto de um trecho (plano 4, 23/12/2026): o que o livro imprime em colunas (os dois amuletos do § 210 e o
 * quadro de fórmulas do § 134 do GGG, os «tableaux descriptifs» da MAQ). O processamento guarda uma linha por linha impressa,
 * com as células separadas por tabulação; a primeira linha com a primeira célula vazia (e três células ou mais) é o
 * cabeçalho; a linha sem tabulação é texto; a linha vazia separa dois quadros.
 * As tabelas da KATZ e da YAV (também uma linha por linha impressa) têm as células separadas por barra («Tipo | Locus 12 |
 * Total»): duas linhas seguidas com barras, uma delas com duas ou mais, são um quadro, sem cabeçalho. A barra solta no meio de
 * uma frase continua texto.
 *
 * Só o que se vê muda: as peças continuam as do texto guardado, cada pedaço com o lugar onde começa nele (`b`), e a seleção
 * e as âncoras das hipóteses valem como antes. Um termo ou um link nunca se parte: fica na célula onde começa. A citação de uma
 * hipótese que passa de uma célula a outra (a linha inteira) parte-se: um pedaço em cada célula, com as mesmas hipóteses.
 */
export interface Fatia<P> {
  peca: P
  /** Onde o pedaço começa no texto guardado (UTF-16). */
  b: number
}

export type Celula<P> = Fatia<P>[]

export type Bloco<P> = { tipo: 'linha'; fatias: Celula<P> } | { tipo: 'quadro'; cabecalho: Celula<P>[] | null; linhas: Celula<P>[][]; colunas: number }

type PecaComTexto = { tipo: string; texto?: string }
type ParteComTexto = { texto: string }

/** A citação de uma hipótese em pedaços, um por célula, com os separadores entre eles; null quando ela não passa de uma célula. */
function partida<P extends PecaComTexto>(peca: P, inicio: number): { fatia: Fatia<P>; sep: 'tab' | 'linha' | null }[] | null {
  const partes = (peca as { partes?: readonly ParteComTexto[] }).partes
  if (peca.tipo !== 'ancora' || !partes?.some((x) => /[\t\n]/.test(x.texto))) return null
  const saida: { fatia: Fatia<P>; sep: 'tab' | 'linha' | null }[] = []
  let b = inicio
  let aberto: { b: number; partes: ParteComTexto[] } | null = null
  const fechar = () => {
    if (aberto) saida.push({ fatia: { peca: { ...peca, ...(peca.texto === undefined ? {} : { texto: aberto.partes.map((x) => x.texto).join('') }), partes: aberto.partes }, b: aberto.b }, sep: null })
    aberto = null
  }
  for (const parte of partes)
    for (const texto of parte.texto.split(/(\t|\n)/)) {
      if (texto === '\t' || texto === '\n') {
        fechar()
        saida.push({ fatia: { peca: { ...peca, texto, partes: [] }, b }, sep: texto === '\t' ? 'tab' : 'linha' })
      } else if (texto !== '') (aberto ??= { b, partes: [] }).partes.push({ ...parte, texto })
      b += texto.length
    }
  fechar()
  return saida
}

/** As barras de uma linha impressa de tabela; a linha comprida é de frase (a barra é um risco lido na página), e não conta. */
const LINHA_DE_TABELA_ATE = 220
const barras = (linha: string) => (linha.length > LINHA_DE_TABELA_ATE ? 0 : linha.split('|').length - 1)
/** De cada linha, se ela é de um quadro com barras: com a vizinha de cima ou de baixo, e duas barras ou mais numa das duas. */
function linhasComBarras(nDeBarras: readonly number[]): boolean[] {
  const par = (i: number, j: number) => (nDeBarras[i] ?? 0) > 0 && (nDeBarras[j] ?? 0) > 0 && Math.max(nDeBarras[i]!, nDeBarras[j]!) >= 2
  return nDeBarras.map((_, i) => par(i, i + 1) || par(i, i - 1))
}

export const temQuadro = (texto: string | null): boolean => texto !== null && (texto.includes('\t') || (texto.includes('|') && linhasComBarras(texto.split('\n').map(barras)).includes(true)))

/** O texto em blocos (linhas e quadros), a partir das peças dele em ordem, cada uma com onde começa. */
export function blocosDoTexto<P extends PecaComTexto>(pecas: readonly (readonly [P, number])[]): Bloco<P>[] {
  // as linhas do texto, cada uma numa fila de pedaços e de separadores (a tabulação e a barra)
  type Pedaco = { fatia: Fatia<P>; sep: null | 'tab' | 'barra' }
  const cruas: Pedaco[][] = [[]]
  for (const [peca, inicio] of pecas) {
    const pedacos = partida(peca, inicio)
    if (pedacos) {
      for (const { fatia, sep } of pedacos) {
        if (sep === 'linha') cruas.push([])
        else cruas.at(-1)!.push({ fatia, sep })
      }
      continue
    }
    if (peca.tipo !== 'texto' || peca.texto === undefined) {
      cruas.at(-1)!.push({ fatia: { peca, b: inicio }, sep: null })
      continue
    }
    let b = inicio
    for (const pedaco of peca.texto.split(/(\t|\n| ?\| ?)/)) {
      if (pedaco === '\n') cruas.push([])
      else if (pedaco !== '') cruas.at(-1)!.push({ fatia: { peca: { ...peca, texto: pedaco }, b }, sep: pedaco === '\t' ? 'tab' : pedaco.trim() === '|' ? 'barra' : null })
      b += pedaco.length
    }
  }
  const deBarras = linhasComBarras(cruas.map((l) => barras(l.map((p) => p.fatia.peca.texto ?? '').join(''))))
  // cada linha em células: a barra só separa nas linhas de um quadro com barras; nas outras é texto
  const linhas = cruas.map((l, i) => {
    const celulas: Celula<P>[] = [[]]
    for (const p of l) {
      if (p.sep === 'tab' || (p.sep === 'barra' && deBarras[i])) celulas.push([])
      else celulas.at(-1)!.push(p.fatia)
    }
    return celulas
  })
  const vazia = (c: Celula<P>) => c.length === 0
  const blocos: Bloco<P>[] = []
  let aberto: Celula<P>[][] | null = null
  let barrado = false
  const fechar = () => {
    if (!aberto) return
    const comCabecalho = !barrado && aberto.length > 1 && vazia(aberto[0]![0]!) && aberto[0]!.length >= 3
    blocos.push({
      tipo: 'quadro',
      cabecalho: comCabecalho ? aberto[0]! : null,
      linhas: comCabecalho ? aberto.slice(1) : aberto,
      colunas: Math.max(...aberto.map((l) => l.length)),
    })
    aberto = null
  }
  for (const [i, linha] of linhas.entries()) {
    if (linha.length > 1) {
      if (!aberto) barrado = deBarras[i]!
      ;(aberto ??= []).push(linha)
    } else {
      fechar()
      if (!vazia(linha[0]!)) blocos.push({ tipo: 'linha', fatias: linha[0]! })
    }
  }
  fechar()
  return blocos
}
