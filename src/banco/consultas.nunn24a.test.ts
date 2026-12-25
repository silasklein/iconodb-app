// @vitest-environment node
/**
 * Tarefa 24a da Nunn: o que as telas 2 (a peça sem figura), 3 (a figura), 5 (as Coleções) e 7 (a Busca) pedem do pacote, sobre o
 * pacote sintético (tests/fixtures/pacote). O `TESTEN` faz as vezes da Nunn: o selo G 13a não tem figura; a figura T 1 é citada
 * na seção `K2.B.III.2` e no sítio `ANH.musterhugel` do Anhang; o capítulo 3 tem a seção A e os blocos do catálogo «A.I.1»
 * (abaixo de «C. Musterkatalog») e «AI» (abaixo de «D. Musterkeramikkatalog»). Tudo inventado (repositório público).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { abrirBanco, usarMotor } from './cliente'
import { apelidoDoRotulo, grupo, grupos, item, resumosDosItens } from './consultas'
import { referenciaDe } from './consultas/base'
import { lugarNoLivroEmCapitulos, resumoDosCapitulos, rotaDaEntrada, rotaDoTrecho, secoesQueCitam, trechosNaLeitura } from './leitura'
import { destaqueDaForma } from './paragrafos'
import { formatarReferencias } from './referencias'

describe('o rótulo como o livro imprime (o item carregado da Tarefa 22, concern 2)', () => {
  it('formatarReferencias mostra o rótulo à parte, no lugar em que vem, e nunca o põe numa faixa', () => {
    expect(formatarReferencias([{ obra: 'NUNN', numero: 12, rotulo: 'Nunn Gl. 12' }])).toBe('Nunn Gl. 12')
    expect(
      formatarReferencias([
        { obra: 'TESTE I', numero: 1 },
        { obra: 'NUNN', numero: 12, rotulo: 'Nunn Gl. 12' },
        { obra: 'TESTE I', numero: 2 },
        { obra: 'NUNN', numero: 13, rotulo: 'Nunn Gl. 13' },
      ]),
    ).toBe('TESTE I: 1, 2 · Nunn Gl. 12 · Nunn Gl. 13')
    // os outros livros não mudam
    expect(formatarReferencias([{ obra: 'GGG', numero: 3, sufixo: 'b' }])).toBe('GGG: 3b')
  })

  it('referenciaDe: o volume que o apelido já traz («I Fig. 1.1») não se diz duas vezes', () => {
    const l = { publication: 'TESTEN', volume: 'I', kind: 'intro_figure', number: 1, emCapitulos: true }
    expect(referenciaDe({ ...l, apelidos: ['I Fig. 1.1'] }).rotulo).toBe('TESTEN I Fig. 1.1')
    expect(referenciaDe({ ...l, apelidos: ['CAT1'] }).rotulo).toBe('TESTEN I CAT1')
    expect(referenciaDe({ ...l, volume: '', apelidos: ['I Fig. 1.1'] }).rotulo).toBe('TESTEN I Fig. 1.1')
    // o Keel, com o ano: «Keel 1972, fig. 9»
    expect(referenciaDe({ ...l, volume: '2098', apelidos: ['2098, fig. 9'] }).rotulo).toBe('TESTEN 2098, fig. 9')
  })

  it('apelidoDoRotulo: a peça de catálogo pelo de catálogo, a figura pelo de prancha', () => {
    expect(apelidoDoRotulo('catalog', ['Tf. 44,12', 'Gl. 12'])).toBe('Gl. 12')
    expect(apelidoDoRotulo('figura', ['Tf. 89,7', 'AI/Nr. 907'])).toBe('Tf. 89,7')
    expect(apelidoDoRotulo('catalog', ['Gl. 13a'])).toBe('Gl. 13a')
    expect(apelidoDoRotulo('catalog', [])).toBeNull()
    expect(apelidoDoRotulo('catalog', undefined)).toBeNull()
  })
})

describe('o livro em capítulos nas telas 2, 3, 5 e 7 (pacote sintético)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))

  it('o item: a origem e a referência com o rótulo impresso, «emCapitulos», e a peça sem figura só no livro em capítulos', async () => {
    const g13a = (await item('TESTEN-G0013a'))!
    expect(g13a.itens[0]).toMatchObject({ origem: 'TESTEN Gl. 13a', emCapitulos: true, semFigura: true, referencia: { obra: 'TESTEN', rotulo: 'TESTEN Gl. 13a' } })
    expect(g13a.origem).toBe('TESTEN Gl. 13a')
    expect(g13a.noLivro[0]).toMatchObject({ emCapitulos: true, grupo: { id: 'GR-TESTEN-02' }, subcolecao: { id: 'GR-TESTEN-02-03' } })
    expect((await item('TESTEN-G0012'))!.itens[0]!.origem).toBe('TESTEN Gl. 12')
    expect((await item('TESTEN-T001'))!.itens[0]!.origem).toBe('TESTEN Tf. 9,1')
    expect((await item('TESTEN-K007'))!.itens[0]!.origem).toBe('TESTEN Tf. 89,7')
    expect((await item('TESTEN-A001'))!.itens[0]!.origem).toBe('TESTEN Abb. 1')
    // o IPIAO e o GGG como antes
    const teste = (await item('TESTE-0001'))!
    expect(teste.itens[0]!.origem).toBe('TESTE I: 1')
    expect(teste.itens[0]!.emCapitulos).toBeUndefined()
    expect(teste.noLivro[0]!.emCapitulos).toBeUndefined()
    expect((await item('TESTEG-0001a'))!.itens[0]!.origem).toBe('TESTEG: 1a')
  })

  it('os cartões: o rótulo impresso na origem (e na figura sem tipo) e «sem figura no livro» só no selo sem imagem', async () => {
    const r = await resumosDosItens(['TESTEN-G0012', 'TESTEN-G0013a', 'TESTEN-T002', 'TESTE-0001'], 'dada')
    expect(r.map((x) => [x.origem, x.semFigura ?? false, x.figura ?? null])).toEqual([
      ['TESTEN Gl. 12', false, null],
      ['TESTEN Gl. 13a', true, null],
      ['TESTEN Tf. 9,2', false, 'TESTEN Tf. 9,2'],
      ['TESTE I: 1', false, null],
    ])
  })

  it('lugarNoLivroEmCapitulos: a entrada do selo e a seção que discute a figura, com a trilha da leitura; fora do livro, null', async () => {
    const g = await lugarNoLivroEmCapitulos('TESTEN-G0013a')
    expect(g?.rota).toBe(rotaDaEntrada('TESTEN', 'G13a'))
    expect(g?.trilha.map((t) => t.rotulo)).toEqual(['3. A glíptica-modelo', 'C. Catálogo-modelo', 'A. I. 1. O primeiro grupo-modelo'])
    expect(g?.trilha.map((t) => t.grupo ?? null)).toEqual(['GR-TESTEN-02', null, 'GR-TESTEN-02-03'])
    // o cabeçalho do catálogo leva à lista do capítulo nele (mockup 02; revisão, 4)
    expect(g?.trilha[1]!.rota).toBe('/grupo/GR-TESTEN-02?sub=GR-TESTEN-02-03')
    const t = await lugarNoLivroEmCapitulos('TESTEN-T001')
    expect(t?.rota).toBe(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'))
    expect(t?.trilha.map((x) => x.rotulo)).toEqual(['2. As terracotas-modelo', 'B. Os tipos-modelo', 'III. Figuras-modelo sentadas'])
    expect(await lugarNoLivroEmCapitulos('TESTE-0001')).toBeNull()
  })

  it('secoesQueCitam: o caminho de cada seção em português (a linha embaixo da frase em «Discutida em»)', async () => {
    const t1 = await secoesQueCitam('TESTEN-T001')
    expect(t1.map((x) => x.trilha)).toEqual([
      ['2. As terracotas-modelo', 'B. Os tipos-modelo', 'III. Figuras-modelo sentadas', '2. Figuras-modelo com criança'],
      ['Apêndice: sítios-modelo'],
    ])
    // o Anhang: a linha que cita a peça, não o parágrafo inteiro (decisão 110, q3; revisão, 5)
    expect(t1[1]!.frase).toBe('Achados: glíptica Nr. 12, 13a; terracotas Tf. 9,1.')
  })

  it('destaqueDaForma: a menção da peça e o parêntese curto em volta; sem menção, null', () => {
    const frase = 'O segundo grupo segura uma criança no colo (Tf. 9,1-2); cf. Nr. 12.'
    const d = destaqueDaForma(frase, ['Tf. 9,2'])!
    expect(frase.slice(d.inicio, d.fim)).toBe('(Tf. 9,1-2)')
    const g = destaqueDaForma(frase, ['Tf. 44,12', 'Nr. 12'])!
    expect(frase.slice(g.inicio, g.fim)).toBe('Nr. 12')
    expect(destaqueDaForma(frase, ['Tf. 9,3'])).toBeNull()
  })

  it('trechosNaLeitura (tela 7): o rótulo do livro e o lugar, a etiqueta, o caminho; a nota à parte; a descrição pela entrada', async () => {
    const m = await trechosNaLeitura([
      'PA-TESTEN-K2.B.III.2-txt-1',
      'PA-TESTEN-K2-nota-1',
      'PA-TESTEN-G0012-cat-1',
      'PA-TESTEN-ANH.musterhugel-txt-1',
      'PA-TESTE-I.S.10-ovw-1',
    ])
    expect(m.get('PA-TESTEN-K2.B.III.2-txt-1')).toMatchObject({
      rotulo: 'TESTEN, Kap. 2 · B. III. 2',
      rotuloDoTipo: 'secao',
      trilha: ['2. As terracotas-modelo', 'B. Os tipos-modelo', 'III. Figuras-modelo sentadas', '2. Figuras-modelo com criança'],
    })
    expect(m.get('PA-TESTEN-K2.B.III.2-txt-1')!.separado).toBeUndefined()
    expect(m.get('PA-TESTEN-K2-nota-1')).toMatchObject({ rotulo: 'TESTEN, Kap. 2, nota 1', rotuloDoTipo: 'nota', trilha: ['2. As terracotas-modelo'], separado: 'PA-TESTEN-K2-nota-1' })
    expect(m.get('PA-TESTEN-G0012-cat-1')).toMatchObject({
      rotulo: 'TESTEN Gl. 12',
      rotuloDoTipo: 'entrada',
      rota: rotaDaEntrada('TESTEN', 'G12'),
      trilha: ['3. A glíptica-modelo', 'C. Catálogo-modelo', 'A. I. 1. O primeiro grupo-modelo'],
    })
    expect(m.get('PA-TESTEN-ANH.musterhugel-txt-1')).toMatchObject({ rotulo: 'TESTEN, Anhang · Tell Musterhügel', rotuloDoTipo: 'apendice', trilha: [] })
    // a obra de catálogo como antes
    const ipiao = m.get('PA-TESTE-I.S.10-ovw-1')!
    expect(ipiao.rotulo).toBe('TESTE I, p. 10')
    expect(ipiao.trilha).toBeUndefined()
  })

  it('resumoDosCapitulos (tela 5): as páginas, as peças, a faixa, os sem figura, as seções, os sítios, a leitura e o cabeçalho', async () => {
    const r = await resumoDosCapitulos('TESTEN')
    expect(r.get('GR-TESTEN-01')).toMatchObject({ paginas: { de: 40, ate: 49 }, catalogo: 0, figuras: 2, secoes: 2, sitios: 0, cabecalho: null, leitura: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-txt-1') })
    expect(r.get('GR-TESTEN-02')).toMatchObject({ catalogo: 3, figuras: 1, semFigura: 1, faixa: 'Gl. 12–13a', secoes: 3, cabecalho: null })
    expect(r.get('GR-TESTEN-02-03')).toMatchObject({ catalogo: 3, semFigura: 1, faixa: 'Gl. 12–13a', cabecalho: { texto: 'C. Catálogo-modelo' }, leitura: rotaDaEntrada('TESTEN', 'G12') })
    expect(r.get('GR-TESTEN-02-04')).toMatchObject({ cabecalho: { texto: 'D. Catálogo da cerâmica-modelo' } })
    expect(r.get('GR-TESTEN-02-01')).toMatchObject({ cabecalho: null, paginas: { de: 111, ate: 111 } })
    expect(r.get('GR-TESTEN-03')).toMatchObject({ sitios: 2, paginas: { de: 208, ate: 209 } })
    // fora do livro em capítulos, nada
    expect((await resumoDosCapitulos('TESTE')).size).toBe(0)
  })

  it('os grupos do livro em capítulos levam «emCapitulos»; os outros não', async () => {
    const todos = await grupos()
    expect(todos.filter((g) => g.emCapitulos).map((g) => g.id)).toEqual(['GR-TESTEN-01', 'GR-TESTEN-02', 'GR-TESTEN-03'])
    expect((await grupo('GR-TESTEN-02-03'))!.emCapitulos).toBe(true)
    expect((await grupo('GR-TESTE-I-01'))?.emCapitulos).toBeUndefined()
  })
})
