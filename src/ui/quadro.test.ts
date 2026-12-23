import { blocosDoTexto, temQuadro, type Bloco } from './quadro'

type P = { tipo: string; texto: string }
const texto = (t: string): [P, number][] => [[{ tipo: 'texto', texto: t }, 0]]
const lido = (b: Bloco<P>) =>
  b.tipo === 'linha'
    ? b.fatias.map((f) => f.peca.texto).join('')
    : { cab: b.cabecalho?.map((c) => c.map((f) => f.peca.texto).join('')) ?? null, linhas: b.linhas.map((l) => l.map((c) => c.map((f) => f.peca.texto).join(''))), colunas: b.colunas }

describe('o quadro dentro do texto', () => {
  it('só há quadro onde há tabulação', () => {
    expect(temQuadro(null)).toBe(false)
    expect(temQuadro('uma linha\noutra')).toBe(false)
    expect(temQuadro('l. 1\tabc')).toBe(true)
  })

  it('a linha solta, o quadro e a linha do fim, na ordem', () => {
    expect(blocosDoTexto(texto('Peça 1\n(...)\nl. 1\tabc\tTRADUÇÃO\nl. 2\tdef\n[...]')).map(lido)).toEqual([
      'Peça 1',
      '(...)',
      { cab: null, linhas: [['l. 1', 'abc', 'TRADUÇÃO'], ['l. 2', 'def']], colunas: 3 },
      '[...]',
    ])
  })

  it('a primeira linha com a primeira célula vazia é o cabeçalho; com duas colunas, não', () => {
    expect(blocosDoTexto(texto('\tP. 1\tP. 2\nA\tx\ty')).map(lido)).toEqual([{ cab: ['', 'P. 1', 'P. 2'], linhas: [['A', 'x', 'y']], colunas: 3 }])
    expect(blocosDoTexto(texto('\tP. 1\nA\tx')).map(lido)).toEqual([{ cab: null, linhas: [['', 'P. 1'], ['A', 'x']], colunas: 2 }])
  })

  it('a linha vazia separa dois quadros e não aparece', () => {
    expect(blocosDoTexto(texto('a\tb\n\nc\td')).map(lido)).toEqual([
      { cab: null, linhas: [['a', 'b']], colunas: 2 },
      { cab: null, linhas: [['c', 'd']], colunas: 2 },
    ])
  })

  it('cada pedaço sabe onde começa no texto guardado, e o termo não se parte', () => {
    const guardado = 'l. 1\tum leão aqui\nl. 2\tfim'
    const pecas: [P, number][] = [
      [{ tipo: 'texto', texto: 'l. 1\tum ' }, 0],
      [{ tipo: 'termo', texto: 'leão' }, 8],
      [{ tipo: 'texto', texto: ' aqui\nl. 2\tfim' }, 12],
    ]
    const fatias = blocosDoTexto(pecas).flatMap((b) => (b.tipo === 'linha' ? b.fatias : b.linhas.flat(2)))
    for (const f of fatias) expect(guardado.slice(f.b, f.b + f.peca.texto.length)).toBe(f.peca.texto)
    expect(fatias.map((f) => f.peca.texto)).toEqual(['l. 1', 'um ', 'leão', ' aqui', 'l. 2', 'fim'])
  })
})
