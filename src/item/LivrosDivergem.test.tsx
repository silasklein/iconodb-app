/** «Os livros divergem» (aprovado em 23/12/2026): o sinal com a leitura de cada livro numa linha, na página da peça. */
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { leiturasDivergentes } from '../banco/divergencias'
import { LivrosDivergem } from './LivrosDivergem'

const ITENS = ['TESTE-0004', 'TESTEG-0001b']
const desenhar = (itens = ITENS) =>
  render(
    <MemoryRouter>
      <LivrosDivergem itens={itens} origens={new Map([['TESTE-0004', 'TESTE I: 4']])} rotulo="TESTE I: 4" />
    </MemoryRouter>,
  )

describe('com a tabela no pacote', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar('CREATE TABLE main.leitura_divergente (grupo INTEGER, ordem INTEGER, tipo TEXT, item_id TEXT, passage_id TEXT, paragrafo INTEGER, texto TEXT)')
    await executar(
      "INSERT INTO main.leitura_divergente VALUES (1, 1, 'nome', 'TESTEG-0001b', 'PA-TESTEG-§2-txt-1', 2, 'um leão-de-teste'), (1, 2, 'nome', 'TESTE-0004', 'PA-TESTE-0004-cat-1', NULL, 'uma leoa-de-teste')",
    )
  })
  afterAll(() => usarMotor(null))

  it('uma linha por livro, com o link ao parágrafo dele', async () => {
    desenhar()
    const sinal = await screen.findByRole('group', { name: 'Os livros divergem' })
    expect(within(sinal).getAllByRole('link').map((l) => [l.textContent, decodeURIComponent(l.getAttribute('href')!)])).toEqual([
      ['TESTEG § 2 um leão-de-teste', '/paragrafo/TESTEG/2'],
      ['TESTE I: 4 uma leoa-de-teste', '/ler/TESTE/trecho/PA-TESTE-0004-cat-1'],
    ])
  })

  it('duas peças que um livro toma por uma: o sinal também na página da peça que só está num livro', async () => {
    await executar(
      "INSERT INTO main.leitura_divergente VALUES (2, 1, 'identidade', 'TESTE-0007', 'PA-TESTE-0007-cat-1', NULL, 'cita a outra como esta'), (2, 2, 'identidade', 'TESTEG-0009', 'PA-TESTEG-§9-txt-1', 9, 'é outra peça')",
    )
    expect((await leiturasDivergentes(['TESTEG-0009'])).map((l) => l.texto)).toEqual(['cita a outra como esta', 'é outra peça'])
  })

  it('a CSSL e um campo da ficha dizem quem são, sem link; o livro que só cita a peça, pelo volume e pela página; a frase dos paralelos, pela entrada', async () => {
    await executar(
      "INSERT INTO main.leitura_divergente VALUES (3, 1, 'interpretacao', 'TESTE-0010', 'cssl:Teste 4', NULL, 'um conoide'), (3, 2, 'interpretacao', 'TESTE-0010', 'TESTE-0010#4', NULL, 'séc. 7'), (3, 3, 'interpretacao', 'TESTE-0010', 'PA-BECK-2002-6.2-txt-12', NULL, 'séc. 9'), (3, 4, 'interpretacao', 'TESTE-0010', 'PA-TESTE-0004-par-1', NULL, 'um leão')",
    )
    desenhar(['TESTE-0010'])
    const sinal = await screen.findByRole('group', { name: 'Os livros divergem' })
    expect(within(sinal).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['CSSL Teste 4 um conoide', 'TESTE séc. 7', 'Beck 2002 séc. 9', 'TESTE I: 4 um leão'])
    expect(within(sinal).getAllByRole('link').map((l) => decodeURIComponent(l.getAttribute('href')!))).toEqual(['/ler/BECK/trecho/PA-BECK-2002-6.2-txt-12', '/item/TESTE-0004'])
  })

  it('nas outras peças, nada', async () => {
    const { container } = desenhar(['TESTE-0001', 'TESTE-0002'])
    await waitFor(async () => expect(await leiturasDivergentes(['TESTE-0001', 'TESTE-0002'])).toEqual([]))
    expect(container).toBeEmptyDOMElement()
  })
})

it('num pacote de antes, sem a tabela, nada', async () => {
  usarMotor(await bancoDeTeste())
  expect(await leiturasDivergentes(ITENS)).toEqual([])
  usarMotor(null)
})
