/**
 * A ordem do livro em capítulos (Tarefa 22 da Nunn; revisão, m3): os casos que o pacote sintético não alcança, com linhas
 * inventadas. Tudo inventado (repositório público).
 */
import { describe, expect, it } from 'vitest'
import { ordemDoLivroEmCapitulos, tituloDaSecao, type EntradaDoCapitulo, type GrupoDoCapitulo, type TrechoDoCapitulo } from './ordemDosCapitulos'

const t = (id: string, kind: TrechoDoCapitulo['kind'], locator: string, pagina: number, caminho: string[]): TrechoDoCapitulo => ({ id, kind, locator, pagina, caminho })
const g = (id: string, ordinal: number, trechos: string[], itens: string[] = [], paiId: string | null = null): GrupoDoCapitulo => ({ id, paiId, ordinal, trechos, itens })
const e = (itemId: string, numero: number, pagina: number): EntradaDoCapitulo => ({ itemId, numero, sufixo: '', serie: 'G', pagina, apelido: `Gl. ${numero}` })
const chaves = (passos: ReturnType<typeof ordemDoLivroEmCapitulos>) => passos.map((p) => (p.tipo === 'texto' ? [p.localizador, p.trechos] : [p.chave]))

describe('ordemDoLivroEmCapitulos', () => {
  it('a nota que o grupo lista antes do texto vai à 1ª seção DESTE grupo, não à última do capítulo anterior', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [t('a1', 'running_text', 'K1', 1, ['1. K']), t('n1', 'footnote', 'K2', 2, ['2. K']), t('b1', 'running_text', 'K2', 2, ['2. K'])],
      entradas: [],
      grupos: [g('G1', 1, ['a1']), g('G2', 2, ['n1', 'b1'])],
    })
    expect(chaves(passos)).toEqual([['K1', ['a1']], ['K2', ['b1', 'n1']]])
  })

  it('o livro em três níveis: a seção vem dentro do capítulo dela, com as notas que chama', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [
        t('a1', 'running_text', 'KC2099a.1', 1, ['2099a', '1. K']),
        t('a2', 'running_text', 'KC2099a.1.1', 2, ['2099a', '1. K', '1.1 s']),
        t('n1', 'footnote', 'KC2099a.1.1', 2, ['2099a', '1. K', '1.1 s']),
        t('a3', 'running_text', 'KC2099a.1.1.1', 3, ['2099a', '1. K', '1.1 s', '1.1.1 t']),
        t('b1', 'running_text', 'KC2099a.2', 4, ['2099a', '2. K']),
        t('n2', 'footnote', 'KC2099a.2', 4, ['2099a', '2. K']),
      ],
      entradas: [],
      grupos: [{ ...g('L', 1, []), volume: 'I' }, g('C1', 1, ['a1'], [], 'L'), g('C2', 5, ['b1', 'n2'], [], 'L'), g('S', 2, ['a2', 'n1'], [], 'C1'), g('SS', 3, ['a3'], [], 'S')],
    })
    expect(chaves(passos)).toEqual([['KC2099a.1', ['a1']], ['KC2099a.1.1', ['a2', 'n1']], ['KC2099a.1.1.1', ['a3']], ['KC2099a.2', ['b1', 'n2']]])
    expect(passos.map((p) => [p.grupo, p.volume])).toEqual([['C1', 'I'], ['S', 'I'], ['SS', 'I'], ['C2', 'I']])
  })

  it('a parte sem número do mesmo livro (Keel 2007: «Lage Jerusalems»), com subtítulos dentro de subtítulos: os §§, e sem eles a página', () => {
    expect(tituloDaSecao('2099-GB.4.s1.s2', ['L', '4. s', 't', 'u'], 'de', 42, [31, 32])).toBe('§§ 31–32')
    expect(tituloDaSecao('2099-GB.4', ['L', '4. s'], 'de', 40, [])).toBe('p. 40')
    expect(tituloDaSecao('2099-GC.1.s1.s5.s2', ['N', '1. s', 't', 'u', 'v'], 'de', 57, [])).toBe('p. 57')
    expect(tituloDaSecao('2099-G2.2.s4.s1', ['2. K', '2.2 s', 't', 'u'], 'de', 113, [])).toBe('2.2 · p. 113')
    expect(tituloDaSecao('2099-0', ['Prefácio'], 'de', 11, [])).toBe('p. 11')
  })

  it('no livro que numera os parágrafos (Keel 2007), a seção chama-se pelos §§ dela; o que vem antes do primeiro, pelo capítulo', () => {
    const p = (id: string, locator: string, pagina: number, caminho: string[], paragrafo: number | null) => ({ ...t(id, 'running_text', locator, pagina, caminho), paragrafo })
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      lingua: 'de',
      trechos: [
        p('a0', '2099-G1', 75, ['1. K'], null),
        p('a1', '2099-G1.1', 75, ['1. K', '1.1 s'], 87),
        p('a2', '2099-G1.1', 76, ['1. K', '1.1 s'], 88),
        p('a3', '2099-G1.1', 77, ['1. K', '1.1 s'], null),
        p('a4', '2099-G1.1.s1', 78, ['1. K', '1.1 s', 't'], 89),
        p('a5', '2099-G1.1.s2', 79, ['1. K', '1.1 s', 'u'], null),
      ],
      entradas: [],
      grupos: [g('G1', 1, ['a0', 'a1', 'a2', 'a3', 'a4', 'a5'])],
    })
    expect(passos.map((x) => x.tipo === 'texto' && x.titulo)).toEqual(['Kap. 1', '§§ 87–88', '§ 89', '1.1 · p. 79'])
  })

  it('«seção n de m» conta também a irmã que só tem subseções', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [
        t('a1', 'running_text', 'K1.1', 1, ['1. K', '1. a']),
        t('a2', 'running_text', 'K1.2.1', 2, ['1. K', '2. b', '2.1 c']),
        t('a3', 'running_text', 'K1.2.2', 3, ['1. K', '2. b', '2.2 d']),
        t('a4', 'running_text', 'K1.3', 4, ['1. K', '3. e']),
      ],
      entradas: [],
      grupos: [g('G1', 1, ['a1', 'a2', 'a3', 'a4'])],
    })
    expect(passos.map((p) => p.tipo === 'texto' && p.posicaoNoTitulo)).toEqual([
      { n: 1, total: 3 },
      { n: 1, total: 2 },
      { n: 2, total: 2 },
      { n: 3, total: 3 },
    ])
  })

  it('os trechos fora de todo grupo vêm no fim, pela página; a nota solta no fim vai à última seção', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [t('a1', 'running_text', 'K1', 1, ['1. K']), t('z2', 'running_text', 'K9', 90, ['9. K']), t('z1', 'running_text', 'K8', 80, ['8. K'])],
      entradas: [],
      grupos: [g('G1', 1, ['a1'])],
    })
    expect(chaves(passos)).toEqual([['K1', ['a1']], ['K8', ['z1']], ['K9', ['z2']]])
    expect(passos[1]).toMatchObject({ grupo: null })
  })

  it('a legenda sem seção de caminho igual vai à última seção de página ≤ a dela; antes de toda seção, à primeira', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [
        t('a1', 'running_text', 'K1.A', 10, ['1. K', 'A. a']),
        t('b1', 'running_text', 'K1.B', 20, ['1. K', 'B. b']),
        t('cap1', 'caption', 'A001', 25, ['1. K', 'X. outro']),
        t('cap0', 'caption', 'A002', 5, ['outro']),
      ],
      entradas: [],
      grupos: [g('G1', 1, ['a1', 'b1'])],
    })
    expect(chaves(passos)).toEqual([['K1.A', ['a1', 'cap0']], ['K1.B', ['b1', 'cap1']]])
  })

  it('as entradas de um grupo sem seção, e a intercalação pela página (na mesma página, a seção antes)', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: '',
      trechos: [t('l1', 'running_text', 'K3.D.AI', 120, ['3. K', 'D. k']), t('l2', 'running_text', 'K3.D.AII', 125, ['3. K', 'D. k', 'AII'])],
      entradas: [e('G1', 1, 118), e('G2', 2, 118), e('K1', 1, 120), e('K2', 2, 126)],
      grupos: [g('T', 1, []), g('S1', 1, [], ['G1', 'G2'], 'T'), g('S2', 2, ['l1', 'l2'], ['K1', 'K2'], 'T')],
    })
    expect(chaves(passos)).toEqual([['G1'], ['G2'], ['K3.D.AI', ['l1']], ['G1'], ['K3.D.AII', ['l2']], ['G2']])
    expect(passos.filter((p) => p.tipo === 'entrada').map((p) => [p.itemId, p.grupo, p.posicao])).toEqual([
      ['G1', 'S1', { n: 1, total: 2 }],
      ['G2', 'S1', { n: 2, total: 2 }],
      ['K1', 'S2', { n: 1, total: 2 }],
      ['K2', 'S2', { n: 2, total: 2 }],
    ])
  })

  it('o livro de vários volumes (o YAV): cada passo leva o volume do capítulo dele; o localizador com o volume na frente', () => {
    const passos = ordemDoLivroEmCapitulos({
      volume: 'I',
      trechos: [t('a1', 'running_text', 'I-K1.2', 3, ['CHAPTER 1: A', '1.2. X']), t('b1', 'running_text', 'II-K1', 1, ['CHAPTER 1: B'])],
      entradas: [{ ...e('CS47', 47, 1), serie: 'CS' }],
      grupos: [
        { ...g('GI', 1, []), volume: 'I' },
        { ...g('GI-1', 1, ['a1'], [], 'GI') },
        { ...g('GII', 1, ['b1'], ['CS47']), volume: 'II' },
      ],
    })
    expect(passos.map((p) => [p.tipo === 'texto' ? p.localizador : p.chave, p.volume])).toEqual([
      ['I-K1.2', 'I'],
      ['II-K1', 'II'],
      ['CS47', 'II'],
    ])
    expect(tituloDaSecao('II-K4.3.3', ['CHAPTER 4: A CLAY SHRINE MODEL'], 'en')).toBe('Cap. 4 · 3. 3')
    // os livros de Keel: o ano na frente, e o capítulo com o número romano, como impresso (25/12/2026)
    expect(tituloDaSecao('2098-K1.2.a', ['I. Teste', '2. Teste', 'a. Teste'], 'de')).toBe('Kap. I · 2. a')
    expect(tituloDaSecao('2098-K4', ['IV. Teste'], 'de')).toBe('Kap. IV')
    // o título sem número no livro: o código nosso («x11») não aparece, e a página diz onde é
    expect(tituloDaSecao('K5.x11.x5', [], 'fr', 183)).toBe('Cap. 5 · p. 183')
    // as publicações do usuário: o ano com a letra, e a seção como impressa (23/12/2026)
    expect(tituloDaSecao('KC2026a.11.5.1', ['2026a', '11.5.1 Teste'], 'en')).toBe('2026a · § 11.5.1')
    // o capítulo em romanos e o em arábicos, com as seções que o livro não numera
    expect(tituloDaSecao('2009-C2.s9', ['TESTE', 'Teste'], 'en', 14)).toBe('Cap. II · p. 14')
    expect(tituloDaSecao('2012-C6', ['TESTE', '6. Teste'], 'en', 141)).toBe('Cap. 6')
    expect(tituloDaSecao('2012-C6.s2.t1', ['TESTE', '6. Teste', 'Outro', 'Mais um'], 'en', 162)).toBe('Cap. 6 · p. 162')
    // a entrada do catálogo com a letra do tipo e, às vezes, várias peças (Paz 2007)
    expect(tituloDaSecao('2007-KAT.A05', ['TESTE', '2. Teste', 'A.5. Teste'], 'en', 14)).toBe('A.5')
    expect(tituloDaSecao('2007-KAT.C03-8', ['TESTE', '2. Teste', 'C.3–8. Teste'], 'en', 45)).toBe('C.3–8')
    // a entrada de várias peças e a que tem letra (Negbi 1976, Moorey 2005); a introdução, o catálogo, as pranchas e as listas, pela página
    expect(tituloDaSecao('1976-KAT.0077-78', ['TESTE', 'Teste', '77–78. Teste'], 'en', 149)).toBe('nºs 77–78')
    expect(tituloDaSecao('2005-KAT.0092a', ['TESTE', '3. Teste', '92A. Teste'], 'en', 95)).toBe('nº 92A')
    expect(tituloDaSecao('1976-CAT.2.s1.t1.k1', ['TESTE', 'Teste', 'a) Teste'], 'en', 145)).toBe('p. 145')
    expect(['1976-INT.s1', '2005-INT.s3.t3.k1', '1976-PR', '2005-AB', '2005-IS', '2005-F2'].map((l) => tituloDaSecao(l, ['TESTE', 'Teste'], 'en', 7))).toEqual(Array(6).fill('p. 7'))
    // os excertos de Darby 2014, Kletter 1996 e de Hulster 2017: a entrada pela figura ou pelo número dela, que é o começo do título; o apêndice; a seção com letra e romano
    expect(tituloDaSecao('2014-KAT.1.03', ['TESTE', 'Fig. 1: teste', 'Fig. 1:3. Teste'], 'en', 3)).toBe('fig. 1:3')
    expect(tituloDaSecao('1996-KAT.04.01', ['TESTE', 'Teste', '9. Teste'], 'en', 178)).toBe('nº 9')
    expect(tituloDaSecao('1996-KAT.08.05', ['TESTE', 'Teste', '5.IV.3.21. Teste'], 'en', 262)).toBe('5.IV.3.21')
    expect(tituloDaSecao('2017-KAT.1.36', ['TESTE', 'Apêndice 1. Teste', 'Ap. 1, nº 36. Teste'], 'en', 183)).toBe('Ap. 1, nº 36')
    expect(tituloDaSecao('2017-KAT.4.12e', ['TESTE', 'Apêndice 4. Teste', 'Ap. 4, fig. 12e. Teste'], 'en', 215)).toBe('Ap. 4, fig. 12e')
    expect(tituloDaSecao('2017-KAT.4.n01', ['TESTE', 'Apêndice 4. Teste', 'Ap. 4, nº 1. Teste'], 'en', 208)).toBe('Ap. 4, nº 1')
    expect(tituloDaSecao('2017-Ap1.2', ['TESTE', 'Apêndice 1. Teste', 'Teste'], 'en', 169)).toBe('Apêndice 1 · p. 169')
    // os livros inteiros (1/1/2027): as tabelas e os apêndices com o nome que têm em português; o que o título já diz, pela página
    expect(['2014-ApA.12', '2014-ApA', '2014-ApB.a.i', '2017-AP.6.1', '2017-ABS', '2014-0.2', '1996-QF.15', '1996-QF.T3b', '1996-AP2.A3', '1996-AP.K4', '1996-AP5.II.2'].map((l) => tituloDaSecao(l, ['TESTE', 'Teste'], 'en', 95))).toEqual([
      'Apêndice A, tabela 12', 'Apêndice A', 'Apêndice B · p. 95', 'Apêndice 6.1', 'p. 95', 'p. 95', 'p. 95', 'p. 95', 'p. 95', 'p. 95', 'p. 95',
    ])
    expect(tituloDaSecao('2014-9.3.c.ii', ['TESTE', '9. Teste', 'Teste'], 'en', 330)).toBe('§ 9.3.c.ii')
    expect(['2014-FIG', '2014-FIG.2', '1996-AP4'].map((l) => tituloDaSecao(l, ['TESTE', 'Teste'], 'en', 4))).toEqual(Array(3).fill('p. 4'))
    expect(tituloDaSecao('1996-X.s1', ['TESTE', 'X. Teste', 'Teste'], 'en', 81)).toBe('§ X · p. 81')
    expect(tituloDaSecao('2005-C4.s2.t2.k1.s2.t2.k1.s1', ['TESTE', '4. Teste', 'Outro'], 'en', 176)).toBe('Cap. 4 · p. 176')
    expect(tituloDaSecao('KC2026a.resumo', ['2026a', 'Abstract'], 'en', 285)).toBe('2026a · Resumo')
    expect(tituloDaSecao('KC2024c.agradecimentos', ['2024c', 'Acknowledgments'], 'en', 0)).toBe('2024c · Agradecimentos')
    expect(tituloDaSecao('KC2020a.referencias', ['2020a', 'Referências'], 'pt', 60)).toBe('2020a · Referências')
    expect(tituloDaSecao('KC2020a.x3', ['2020a', 'Teste'], 'pt', 41)).toBe('2020a · p. 41')
    expect(tituloDaSecao('KC2020c', ['2020c'], 'pt', 12)).toBe('2020c · p. 12')
    // as obras dos períodos persa e helenístico (26/12/2026): a seção com o número dela; a lista das figuras, pela página
    expect(tituloDaSecao('2099-2.1', ['2 Teste', '2.1 Teste'], 'en', 143)).toBe('§ 2.1')
    // o livro em que o § é o parágrafo (Keel 2007): a seção só com o número, e o subtítulo que ele não numera, com a página
    expect(tituloDaSecao('2099-G1.3', ['1. Teste', '1.3 Teste'], 'de', 82)).toBe('1.3')
    expect(tituloDaSecao('2099-G1.3.s4', ['1. Teste', '1.3 Teste', 'Teste'], 'de', 88)).toBe('1.3 · p. 88')
    expect(tituloDaSecao('2099-G1', ['1. Teste'], 'de', 75)).toBe('Kap. 1')
    expect(tituloDaSecao('2099-F', ['Teste'], 'en', 182)).toBe('p. 182')
    // os números romanos (Wyssmann 2019), o subtítulo sem número e o catálogo em que cada tipo de moeda é uma seção
    expect(tituloDaSecao('2099-VI.2.1.1.a', ['VI Teste', 'a) Teste'], 'de', 127)).toBe('§ VI.2.1.1.a')
    // o volume de vários autores: o capítulo na frente, a seção com letra, e o que o livro não numera, com a página
    expect(tituloDaSecao('2099-7.2.2.2.a', ['Teste', 'a) Teste'], 'en', 230)).toBe('§ 7.2.2.2.a')
    expect(tituloDaSecao('2099-6.4.T', ['Teste', 'Quadro'], 'de', 174)).toBe('§ 6.4 · p. 174')
    expect(tituloDaSecao('2099-10.L', ['Teste', 'Lista'], 'en', 423)).toBe('§ 10 · p. 423')
    // os amuletos de Herrmann (27/12/2026): o tipo com letra, e a entrada pelo número
    expect(tituloDaSecao('2099-1.3.B.II', ['Teste', 'B. II Teste'], 'de', 110)).toBe('§ 1.3.B.II')
    expect(tituloDaSecao('2099-I.2.N', ['Teste', '2.N. Teste'], 'de', 45)).toBe('§ I.2.N')
    expect(tituloDaSecao('2099-I.2.J.b.1', ['Teste', '2.J.b.1. Teste'], 'de', 33)).toBe('§ I.2.J.b.1')
    expect(tituloDaSecao('2099-KAT.0027', ['Teste', '27'], 'de', 120)).toBe('nº 27')
    expect(tituloDaSecao('2099-9.4.1', ['Teste', 'Seção'], 'de', 318)).toBe('§ 9.4.1')
    expect(tituloDaSecao('2099-III.2.3.b.s11b', ['III Teste', 'Teste'], 'de', 59)).toBe('§ III.2.3.b · p. 59')
    expect(tituloDaSecao('2099-KAT.TT049', ['Teste', 'TT 049 = T 1991: 048 [IIb] Teste'], 'de', 259)).toBe('TT 049')
    expect(tituloDaSecao('2099-IND.2', ['Teste', '2. Teste incerto'], 'de', 239)).toBe('p. 239')
    expect(tituloDaSecao('2099-0', ['Prefácio TESTE'], 'de')).toBe('Prefácio TESTE')
    expect(tituloDaSecao('2098-E', ['Teste'], 'de', 7)).toBe('Teste')
    expect(tituloDaSecao('K2.B.III.1.a.x1', [], 'fr', 40)).toBe('Cap. 2 · B. III. 1. a · p. 40')
    expect(tituloDaSecao('I-CAT1.1A', ['CATALOGUE 1: THE CULT STANDS', 'TYPE 1A'], 'en')).toBe('CATALOGUE 1: THE CULT STANDS · 1A')
  })

  it('no dicionário, o passo tem o nome do verbete, em português, e não o código dele (Figueras 2013)', () => {
    const livro = {
      volume: '2099',
      trechos: [{ id: 'PA-TESTE-2099-T.237-txt-1', kind: 'running_text' as const, locator: '2099-T.237', pagina: 187, caminho: ['Second TESTE', 'H', 'Knot TESTE'] }],
      entradas: [],
      grupos: [
        { id: 'T', paiId: null, ordinal: 1, trechos: [], itens: [], titulo: 'Segunda TESTE' },
        { id: 'T.H', paiId: 'T', ordinal: 1, trechos: [], itens: [], titulo: 'H' },
        { id: 'T.237', paiId: 'T.H', ordinal: 1, trechos: ['PA-TESTE-2099-T.237-txt-1'], itens: [], titulo: 'Nó TESTE' },
      ],
      lingua: 'en',
    }
    const titulo = (p: ReturnType<typeof ordemDoLivroEmCapitulos>[number] | undefined) => (p?.tipo === 'texto' ? p.titulo : null)
    expect(titulo(ordemDoLivroEmCapitulos({ ...livro, pelosNomes: true })[0])).toBe('Nó TESTE')
    expect(titulo(ordemDoLivroEmCapitulos(livro)[0])).toBe('Second TESTE · 237')
  })
})
