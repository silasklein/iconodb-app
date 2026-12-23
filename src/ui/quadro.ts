/**
 * O quadro dentro do texto de um trecho (plano 4, 23/12/2026): o que o livro imprime em colunas (os dois amuletos do § 210 e o
 * quadro de fórmulas do § 134 do GGG, os «tableaux descriptifs» da MAQ). O processamento guarda uma linha por linha impressa,
 * com as células separadas por tabulação; a primeira linha com a primeira célula vazia (e três células ou mais) é o
 * cabeçalho; a linha sem tabulação é texto; a linha vazia separa dois quadros.
 *
 * Só o que se vê muda: as peças continuam as do texto guardado, cada pedaço com o lugar onde começa nele (`b`), e a seleção
 * e as âncoras das hipóteses valem como antes. Um termo ou um link nunca se parte: fica na célula onde começa.
 */
export interface Fatia<P> {
  peca: P
  /** Onde o pedaço começa no texto guardado (UTF-16). */
  b: number
}

export type Celula<P> = Fatia<P>[]

export type Bloco<P> = { tipo: 'linha'; fatias: Celula<P> } | { tipo: 'quadro'; cabecalho: Celula<P>[] | null; linhas: Celula<P>[][]; colunas: number }

type PecaComTexto = { tipo: string; texto?: string }

export const temQuadro = (texto: string | null): boolean => texto !== null && texto.includes('\t')

/** O texto em blocos (linhas e quadros), a partir das peças dele em ordem, cada uma com onde começa. */
export function blocosDoTexto<P extends PecaComTexto>(pecas: readonly (readonly [P, number])[]): Bloco<P>[] {
  // as linhas do texto, cada uma em células
  const linhas: Celula<P>[][] = [[[]]]
  const celula = () => linhas.at(-1)!.at(-1)!
  for (const [peca, inicio] of pecas) {
    if (peca.tipo !== 'texto' || peca.texto === undefined) {
      celula().push({ peca, b: inicio })
      continue
    }
    let b = inicio
    for (const pedaco of peca.texto.split(/(\t|\n)/)) {
      if (pedaco === '\n') linhas.push([[]])
      else if (pedaco === '\t') linhas.at(-1)!.push([])
      else if (pedaco !== '') celula().push({ peca: { ...peca, texto: pedaco }, b })
      b += pedaco.length
    }
  }
  const vazia = (c: Celula<P>) => c.length === 0
  const blocos: Bloco<P>[] = []
  let aberto: Celula<P>[][] | null = null
  const fechar = () => {
    if (!aberto) return
    const comCabecalho = aberto.length > 1 && vazia(aberto[0]![0]!) && aberto[0]!.length >= 3
    blocos.push({
      tipo: 'quadro',
      cabecalho: comCabecalho ? aberto[0]! : null,
      linhas: comCabecalho ? aberto.slice(1) : aberto,
      colunas: Math.max(...aberto.map((l) => l.length)),
    })
    aberto = null
  }
  for (const linha of linhas) {
    if (linha.length > 1) (aberto ??= []).push(linha)
    else {
      fechar()
      if (!vazia(linha[0]!)) blocos.push({ tipo: 'linha', fatias: linha[0]! })
    }
  }
  fechar()
  return blocos
}
