/**
 * De um livro a outro e de volta (passo 2 do plano geral, 23/12/2026), sobre o pacote sintético com a tabela `citacao_de_peca`
 * (iconodb/citacoes_de_pecas.py) criada aqui: o TESTEG cita peças do TESTE, e o TESTEN, uma do TESTEG. Tudo inventado.
 */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota } from '../test/renderizarRota'
import { citacoesDosTrechos, comCitacoesDePecas, lugaresQueCitam, type CitacaoDePeca } from './citacoesDePecas'
import { executar, usarMotor } from './cliente'
import { numerosDosItens } from './consultas'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const LINHAS = [
  // «Dois selos … (Abb. 1a) e o seu verso»: faz as vezes de «Teste 2001: Nr. 1-2»
  ['PA-TESTEG-§3-txt-1', 'original', 0, 'TESTEG', 'TESTE', 'aus ', 'Tell Achado Teste', '["TESTE-0001","TESTE-0002"]'],
  ['PA-TESTEG-§3-txt-1', 'pt', 0, 'TESTEG', 'TESTE', 'de ', 'Tell Achado Teste', '["TESTE-0001","TESTE-0002"]'],
  ['TESTEN-G0012#7', 'original', 0, 'TESTEN', 'TESTEG', 'Musterfrau, Musterstempel, 1990, ', 'Nr. 5', '["TESTEG-0002"]'],
  ['PA-TESTEN-K3-nota-1', 'pt', 0, 'TESTEN', 'TESTEG', 'sem figura, ver ', 'Nr. 13a', '["TESTEG-0002","SEM-LIVRO-1"]'],
]

async function comTabela() {
  const banco = await bancoDeTeste({ escrita: true })
  usarMotor(banco)
  await executar(`CREATE TABLE main.citacao_de_peca (unidade TEXT, versao TEXT, ordinal INTEGER, de TEXT, para TEXT, antes TEXT, trecho TEXT, itens TEXT)`)
  await executar(`CREATE TABLE main.trecho_lido (item_id TEXT, publicacao TEXT, passage_id TEXT, volume TEXT, descreve TEXT, ordem INTEGER)`)
  for (const l of LINHAS) await executar('INSERT INTO main.citacao_de_peca VALUES ($a,$b,$c,$d,$e,$f,$g,$h)', { $a: l[0]!, $b: l[1]!, $c: l[2]!, $d: l[3]!, $e: l[4]!, $f: l[5]!, $g: l[6]!, $h: l[7]! })
}
const objetoDe = async (item: string) => (await numerosDosItens([item])).get(item)!

describe('comCitacoesDePecas', () => {
  const cit = (antes: string, trecho: string, objetos: string[]): CitacaoDePeca => ({ antes, trecho, livro: 'TESTE', pecas: objetos.map((o, i) => ({ objeto: o, rotulo: String(i) })) })
  const ver = (texto: string, ls: ReturnType<typeof comCitacoesDePecas>) => ls.map((l) => [texto.slice(l.inicio, l.fim), l.destino, l.intervalo?.pecas.length ?? 1])

  it('a obra continua a levar à obra, e o número, à peça; o intervalo abre todas', () => {
    const texto = 'cf. Musterfrau 2002, nºs 178-182, e nota.'
    const obra = { inicio: 4, fim: texto.indexOf(', e nota'), destino: '/obra/BIB-1', rotulo: 'Musterfrau 2002' }
    expect(ver(texto, comCitacoesDePecas(texto, [obra], [cit('Musterfrau 2002, ', 'nºs 178-182', ['A', 'B', 'C'])]))).toEqual([
      ['Musterfrau 2002', '/obra/BIB-1', 1],
      ['nºs 178-182', '/item/A', 3],
    ])
  })
  it('as duas versões da mesma citação não se repetem; «n° 17» não é o começo de «n° 178»; sem citação, nada muda', () => {
    const texto = 'Musterfrau 2002, n° 178 e Musterfrau 2002, n° 17.'
    const cs = [cit('Musterfrau 2002, ', 'n° 17', ['A']), cit('Musterfrau 2002, ', 'n° 178', ['B']), cit('Musterfrau 2002, ', 'n° 178', ['B'])]
    expect(ver(texto, comCitacoesDePecas(texto, [], cs))).toEqual([
      ['n° 178', '/item/B', 1],
      ['n° 17', '/item/A', 1],
    ])
    expect(comCitacoesDePecas(texto, [], undefined)).toEqual([])
  })
  it('no paralelo mostrado à parte, que começa no meio do campo, também o primeiro número leva à peça; outra obra com o mesmo número, não', () => {
    const cs = [cit('; Musterfrau 1997: 20f ', 'No 1', ['A']), cit('rfrau 1997: 20f No 1, 48f ', 'No 78', ['B'])]
    const texto = 'Musterfrau 1997: 20f No 1, 48f No 78, 56f No 102'
    expect(ver(texto, comCitacoesDePecas(texto, [], cs))).toEqual([['No 1', '/item/A', 1], ['No 78', '/item/B', 1]])
    expect(comCitacoesDePecas('terfrau 1997: 20f No 1', [], cs)).toEqual([])
    expect(comCitacoesDePecas('Muster 2010: 20f No 1', [], cs)).toEqual([])
  })

  it('o número do catálogo só é link no começo: nem dentro de uma data nem numa referência', () => {
    const texto = '25 Selo de teste, 664–525. Musterfrau 1997: nº 25'
    expect(ver(texto, comCitacoesDePecas(texto, [], [cit('', '25', ['A'])]))).toEqual([['25', '/item/A', 1]])
  })

  it('a peça que só a CSSL tem diz o nome do registro', () => {
    const c: CitacaoDePeca = { antes: 'Muster 1997: 20f ', trecho: 'No 1', livro: 'CSSL', pecas: [{ objeto: 'A', rotulo: 'Teste 4' }] }
    expect(comCitacoesDePecas('Muster 1997: 20f No 1', [], [c])[0]!.rotulo).toBe('Abrir A, CSSL Teste 4')
  })

  it('o número que o próprio livro imprime errado fica no texto; o link do número errado dá lugar ao da peça certa, e diz qual é', () => {
    const texto = 'duas cabras (Tf. 58,176) e outra'
    const errado = { inicio: 13, fim: 23, destino: '/item/ERRADA', rotulo: 'TESTE: Tf. 58,176' }
    const certa: CitacaoDePeca = { antes: '(', trecho: 'Tf. 58,176', livro: 'TESTE', pecas: [{ objeto: 'CERTA', rotulo: 'Tf. 57,176' }], erroDoLivro: true }
    const links = comCitacoesDePecas(texto, [errado], [certa])
    expect(ver(texto, links)).toEqual([['Tf. 58,176', '/item/CERTA', 1]])
    expect(links[0]!.rotulo).toBe('Abrir CERTA, TESTE: Tf. 57,176 (o livro imprime Tf. 58,176)')
  })
})

describe('num pacote sem a tabela', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('nenhuma citação de fora; «Citada em» conta as menções do próprio catálogo, também dentro do intervalo', async () => {
    expect(await citacoesDosTrechos(['PA-TESTEG-§3-txt-1'])).toEqual(new Map())
    const lugares = await lugaresQueCitam(await objetoDe('TESTE-0002'), ['TESTE-0002'])
    expect(lugares).toHaveLength(1)
    const [l] = lugares
    expect(l).toMatchObject({ titulo: 'TESTE I · p. 9', tipo: 'Introdução ao período', lingua: 'pt', sigla: 'TESTE' })
    expect(l!.frase.slice(l!.destaque!.inicio, l!.destaque!.fim)).toBe('1–3')
    expect(l!.rota).toMatch(/^\/ler\/TESTE\/trecho\//)
  })
  it('no livro em capítulos, só as descrições das outras peças (as seções estão em «Discutida em»)', async () => {
    const lugares = await lugaresQueCitam(await objetoDe('TESTEN-T001'), ['TESTEN-T001'])
    expect(lugares.map((l) => [l.titulo, l.tipo, l.frase.slice(l.destaque!.inicio, l.destaque!.fim)])).toEqual([['TESTEN Gl. 12', 'Descrição da peça', 'Tf. 9,1']])
  })
})

describe('com as citações de um livro a outro', () => {
  beforeAll(comTabela)
  afterAll(() => usarMotor(null))
  afterEach(() => instalarMatchMedia(375))

  it('as peças citadas, com o número delas no livro citado; a que o pacote não tem fica de fora', async () => {
    const m = await citacoesDosTrechos(['PA-TESTEG-§3-txt-1', 'PA-TESTEN-K3-nota-1'])
    expect(m.get('PA-TESTEG-§3-txt-1')![0]).toEqual({
      antes: 'aus ',
      trecho: 'Tell Achado Teste',
      livro: 'TESTE',
      pecas: [
        { objeto: await objetoDe('TESTE-0001'), rotulo: '1' },
        { objeto: await objetoDe('TESTE-0002'), rotulo: '2' },
      ],
    })
    expect(m.get('PA-TESTEN-K3-nota-1')![0]!.pecas).toEqual([{ objeto: await objetoDe('TESTEG-0002'), rotulo: '2' }])
  })

  it('«Citada em» traz os outros livros depois do dela: o §, o campo do catálogo (só a obra que a cita) e a nota da seção', async () => {
    const doTeste = await lugaresQueCitam(await objetoDe('TESTE-0002'), ['TESTE-0002'])
    expect(doTeste.map((l) => [l.titulo, l.tipo])).toEqual([
      ['TESTE I · p. 9', 'Introdução ao período'],
      ['TESTEG · § 3', 'Texto'],
    ])
    const daFigura = await lugaresQueCitam(await objetoDe('TESTEG-0002'), ['TESTEG-0002'])
    expect(daFigura.map((l) => [l.titulo, l.tipo, l.lingua, l.frase.slice(l.destaque!.inicio, l.destaque!.fim)])).toEqual([
      ['TESTEN Gl. 12', 'Acervo e publicação', 'original', 'Nr. 5'],
      ['TESTEN · Kap. 3 · A', 'Nota', 'pt', 'Nr. 13a'],
    ])
  })

  it('o número errado do próprio livro (de = para) não faz um lugar novo em «Citada em»: a seção já está em «Discutida em»', async () => {
    const antes = (await lugaresQueCitam(await objetoDe('TESTEN-T001'), ['TESTEN-T001'])).length
    await executar(`INSERT INTO main.citacao_de_peca VALUES ('PA-TESTEN-K3-nota-1','original',900,'TESTEN','TESTEN','','Nr. 99','["TESTEN-T001"]')`)
    expect(await lugaresQueCitam(await objetoDe('TESTEN-T001'), ['TESTEN-T001'])).toHaveLength(antes)
    expect((await citacoesDosTrechos(['PA-TESTEN-K3-nota-1'])).get('PA-TESTEN-K3-nota-1')!.find((c) => c.trecho === 'Nr. 99')!.erroDoLivro).toBe(true)
    await executar(`DELETE FROM main.citacao_de_peca WHERE ordinal = 900`)
  })
  it('a peça do próprio livro citada pela publicação em que saiu é um link comum, e o lugar conta em «Citada em»', async () => {
    await executar("INSERT INTO main.citacao_de_peca VALUES ('TESTE-0004#7', 'original', 800, 'TESTE', 'TESTE', '', 'Muster', '[\"TESTE-0002\"]')")
    expect((await citacoesDosTrechos(['TESTE-0004#7'])).get('TESTE-0004#7')).toEqual([expect.not.objectContaining({ erroDoLivro: true })])
    await executar("DELETE FROM main.citacao_de_peca WHERE unidade = 'TESTE-0004#7'")
  })

  it('o que a própria peça diz de si não conta: a mesma peça nos dois livros', async () => {
    const objeto = await objetoDe('TESTEG-0002')
    expect((await lugaresQueCitam(objeto, ['TESTEG-0002', 'TESTEN-G0012'])).map((l) => l.titulo)).not.toContain('TESTEG · § 3')
  })

  it('o trecho que já está entre as leituras da peça (`trecho_lido`) não se repete em «Citada em»', async () => {
    const titulos = async () => (await lugaresQueCitam(await objetoDe('TESTEG-0002'), ['TESTEG-0002'])).map((l) => l.titulo)
    const antes = await titulos()
    await executar("INSERT INTO main.trecho_lido VALUES ('TESTEG-0002', 'TESTEN', 'PA-TESTEN-K3-nota-1', NULL, NULL, 1)")
    expect(antes).toContain('TESTEN · Kap. 3 · A')
    expect(await titulos()).toEqual(antes.filter((t) => t !== 'TESTEN · Kap. 3 · A'))
    await executar('DELETE FROM main.trecho_lido')
  })

  it('no § do livro, a citação é um link só, que abre as peças do outro livro', async () => {
    renderizarRota('/paragrafo/TESTEG/3')
    const link = await screen.findByRole('button', { name: 'Ver as peças de TESTE: Tell Achado Teste (2 peças)' })
    await userEvent.click(link)
    const folha = await screen.findByRole('dialog', { name: 'TESTE: Tell Achado Teste' })
    expect((await within(folha).findAllByRole('link')).map((a) => a.getAttribute('href'))).toEqual([`/item/${await objetoDe('TESTE-0001')}`, `/item/${await objetoDe('TESTE-0002')}`])
  })

  it('na página da peça, fechada no celular; tocar abre os lugares, com a citação destacada e o link ao lugar', async () => {
    renderizarRota(`/item/${await objetoDe('TESTE-0002')}`)
    const grupo = await screen.findByRole('group', { name: 'Onde a peça é citada' })
    const abrir = within(grupo).getByRole('button', { name: 'Citada em 2 lugares' })
    expect(within(grupo).queryByRole('list')).toBeNull()
    await userEvent.click(abrir)
    const lugares = within(grupo).getAllByRole('listitem')
    expect(lugares).toHaveLength(2)
    expect(lugares[0]).toHaveTextContent(/^TESTE I · p\. 9No Calcolítico .*\(1–3\)\.Introdução ao período$/)
    expect(lugares[0]!.querySelector('.discutida-fig')).toHaveTextContent('1–3')
    expect(within(lugares[1]!).getByRole('link')).toHaveAttribute('href', '/paragrafo/TESTEG/3')
  })
})
