/** «Passagens bíblicas» (25/12/2026): os livros, os capítulos e, no capítulo, as figuras e os lugares dos livros que o citam. Tudo TESTE. */
import { rmSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { capitulosCitados, lugaresDoCapitulo } from '../banco/passagensBiblicas'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const TABELA = `CREATE TABLE passagem_biblica (id INTEGER PRIMARY KEY, livro TEXT, capitulo INTEGER, capitulo_fim INTEGER, verso INTEGER, rotulo TEXT, sigla TEXT, trecho TEXT, item TEXT, nome TEXT, ara TEXT, impresso TEXT, objetos INTEGER);
  CREATE TABLE biblia_lxx (livro TEXT, capitulo INTEGER, lxx TEXT); INSERT INTO biblia_lxx VALUES ('Sl', 2, '1-TESTE');
  INSERT INTO passagem_biblica (livro, capitulo, capitulo_fim, verso, rotulo, sigla, trecho, ara, impresso, objetos) VALUES ('Sl', 2, 2, 3, '2,3', 'TESTEG', 'PA-TESTEG-§1-txt-1', '2,2', '2,9', 0);`
const cita = (livro: string, c: number, fim: number, v: number, rotulo: string, sigla: string, trecho: string, item?: string, nome?: string, objetos = 0) =>
  `INSERT INTO passagem_biblica (livro, capitulo, capitulo_fim, verso, rotulo, sigla, trecho, item, nome, objetos) VALUES ('${livro}', ${c}, ${fim}, ${v}, '${rotulo}', '${sigla}', '${trecho}', ${item ? `'${item}'` : 'NULL'}, ${nome ? `'${nome}'` : 'NULL'}, ${objetos});`

let raiz: string
let semTabela: string
beforeAll(async () => {
  semTabela = await pacoteComSql({})
  raiz = await pacoteComSql({
    comum: [
      TABELA,
      cita('1Sm', 9, 10, 0, '9–10', 'TESTEN', 'PA-TESTEN-K2.A-txt-1'),
      cita('1Sm', 10, 10, 5, '10,5', 'TESTEN', 'PA-TESTEN-K2-nota-1'),
      cita('1Sm', 10, 10, 5, '10,5', 'TESTEN', 'PA-TESTEN-K3-txt-1'),
      cita('1Sm', 10, 10, 5, '10,5', 'TESTEN', 'PA-TESTEN-K2.A-txt-1'),
      cita('1Sm', 10, 10, 5, '10,5', 'TESTEG', 'PA-TESTEG-§1-txt-1'),
      cita('1Sm', 10, 10, 6, '10,6', 'TESTE', 'PA-TESTE-0005-cat-1'),
      cita('1Sm', 10, 10, 7, '10,7', 'CSSL', 'UUID-TESTE', 'CSSL-UUID-TESTE', 'Sítio-teste 7', 1),
      cita('1Sm', 10, 10, 8, '10,8', 'CSSL', 'INTRO-900', 'IPIAO-900', 'Sítio-teste'),
      cita('1Sm', 10, 10, 9, '10,9', 'AUSENTE', 'PA-AUSENTE-1'),
      cita('Sl', 2, 2, 0, '2', 'TESTEG', 'PA-TESTEG-§1-txt-1'),
      cita('Gn', 1, 1, 2, '1,2', 'TESTEN', 'PA-TESTEN-A001-cap-1', undefined, undefined, 1),
    ].join(''),
  })
  usarMotor(await bancoDeTeste({ raiz }))
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  for (const r of [raiz, semTabela]) rmSync(r, { recursive: true, force: true })
})

it('a passagem que atravessa capítulos conta em cada um deles', async () => {
  const c = (await capitulosCitados())!
  expect([...c.get('1Sm')!]).toEqual([
    [9, 1],
    [10, 8],
  ])
})

it('os lugares do capítulo: por passagem e por livro, as páginas em ordem e depois as notas; a peça e o sítio pelo nome', async () => {
  const { versos, figuras } = await lugaresDoCapitulo('1Sm', 10)
  expect(figuras).toEqual([])
  expect(versos.map((v) => [v.rotulo, v.livros.map((l) => [l.livro, l.lugares.map((x) => x.rotulo)])])).toEqual([
    ['9–10', [['TESTEN', ['p. 41']]]],
    ['10,5', [['TESTEN', ['p. 41', 'p. 110', 'nota 1']], ['TESTEG', ['§ 1']]]],
    ['10,6', [['TESTE', ['nº 5']]]],
    ['10,7', [['CSSL', ['Sítio-teste 7']]]],
    ['10,8', [['CSSL', ['Sítio-teste']]]],
  ])
  const rota = (rotulo: string) => versos.find((v) => v.rotulo === rotulo)!.livros.at(-1)!.lugares[0]!.rota
  expect(rota('9–10')).toBe('/ler/TESTEN/trecho/PA-TESTEN-K2.A-txt-1')
  expect(rota('10,5')).toBe('/paragrafo/TESTEG/1')
  expect(rota('10,6')).toMatch(/^\/item\/TESTE-0005/)
  expect(rota('10,7')).toBe('/item/CSSL-UUID-TESTE')
  expect(rota('10,8')).toBe('/sitio/IPIAO-900')
})

it('a primeira tela: as partes da Bíblia com os livros citados, e só eles', async () => {
  renderizarRota('/biblia')
  const historicos = await screen.findByRole('region', { name: 'Livros históricos' })
  expect(within(historicos).getByRole('link', { name: '1 Samuel, 9' })).toHaveAttribute('href', '/biblia/1Sm')
  expect(within(historicos).getAllByRole('link')).toHaveLength(1)
  expect(screen.queryByRole('region', { name: 'Profetas' })).toBeNull()
})

it('os capítulos, e o capítulo com o nome do livro e os vizinhos', async () => {
  const { unmount } = renderizarRota('/biblia/1Sm')
  expect(await screen.findByRole('link', { name: '1 Samuel 10, 8 lugares' })).toHaveAttribute('href', '/biblia/1Sm/10')
  unmount()
  renderizarRota('/biblia/1Sm/10')
  expect(await screen.findByRole('heading', { level: 1, name: '1 Samuel 10' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: '1 Samuel 9' })).toHaveAttribute('href', '/biblia/1Sm/9')
  // o «p.» só na primeira vez à vista; o nome do link é inteiro
  expect(await screen.findByRole('link', { name: 'TESTEN, p. 110' })).toHaveTextContent(/^110$/)
})

it('o salmo chama-se «Salmo», e não «Salmos»; o capítulo que ninguém cita diz isso', async () => {
  const { unmount } = renderizarRota('/biblia/Sl/2')
  expect(await screen.findByRole('heading', { level: 1, name: 'Salmo 2' })).toBeInTheDocument()
  unmount()
  renderizarRota('/biblia/Sl/3')
  expect(await screen.findByText('Nenhum livro do app cita este capítulo.')).toBeInTheDocument()
})

it('as numerações: a da Septuaginta no capítulo, a da ARA no versículo e a que o livro imprime', async () => {
  const { unmount } = renderizarRota('/biblia/Sl')
  expect(await screen.findByText('Embaixo de cada número, o da Septuaginta.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Salmo 2, 1 lugar' })).toHaveTextContent(/^21-TESTE$/)
  unmount()
  renderizarRota('/biblia/Sl/2')
  expect(await screen.findByText('ARA 2,2')).toBeInTheDocument()
  expect(document.querySelector('.biblia-lxx')).toHaveTextContent('LXX 1-TESTE')
  expect(screen.getByRole('link', { name: 'TESTEG, § 1, que imprime 2,9' })).toHaveTextContent('§ 1 (2,9)')
})

it('a legenda de uma peça entra nas figuras, com a peça', async () => {
  renderizarRota('/biblia/Gn/1')
  const figuras = await screen.findByRole('region', { name: 'Figuras' })
  const link = within(figuras).getByRole('link')
  expect(link).toHaveTextContent('1,2')
  expect(link.getAttribute('href')).toMatch(/^\/item\//)
  expect(screen.queryByRole('region', { name: 'Textos' })).toBeNull()
})

it('o filtro: com objetos ou gerais, nas três telas, e os links levam-no adiante', async () => {
  expect([...(await capitulosCitados('objetos'))!].map(([l, c]) => [l, [...c]])).toEqual([
    ['1Sm', [[10, 1]]],
    ['Gn', [[1, 1]]],
  ])
  expect((await lugaresDoCapitulo('1Sm', 10, 'gerais')).versos.map((v) => v.rotulo)).toEqual(['9–10', '10,5', '10,6', '10,8'])
  const { unmount } = renderizarRota('/biblia/1Sm?ver=objetos')
  expect(await screen.findByRole('link', { name: '1 Samuel 10, 1 lugar' })).toHaveAttribute('href', '/biblia/1Sm/10?ver=objetos')
  expect(screen.getByRole('link', { name: 'Com objetos' })).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('link', { name: 'Gerais' })).toHaveAttribute('href', '/biblia/1Sm?ver=gerais')
  unmount()
  renderizarRota('/biblia/1Sm/9?ver=objetos')
  expect(await screen.findByText('Nada aqui com este filtro.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '1 Samuel 10' })).toHaveAttribute('href', '/biblia/1Sm/10?ver=objetos')
})

it('no pacote de antes do índice, a tela diz que ele vem na próxima atualização', async () => {
  usarMotor(await bancoDeTeste({ raiz: semTabela }))
  renderizarRota('/biblia')
  expect(await screen.findByText('Este índice chega com a próxima atualização dos livros.')).toBeInTheDocument()
  usarMotor(await bancoDeTeste({ raiz }))
})
