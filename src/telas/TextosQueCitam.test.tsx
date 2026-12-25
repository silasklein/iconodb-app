/** «Textos que a citam», na página da obra (25/12/2026): por livro e capítulo, na ordem do livro, cada lugar com o link. Tudo TESTE. */
import { rmSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { textosDaObra } from '../banco/textosDaObra'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let raiz: string
const cita = (pub: string, trecho: string, obra = 'BIB-900001') =>
  `INSERT INTO bib_ref (publication, passage_id, raw, short_cite, bib_entry_id, status) VALUES ('${pub}', '${trecho}', 'Autor 1999', 'Autor 1999', '${obra}', 'resolved');`

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTE': cita('TESTE', 'PA-TESTE-I.S.3-txt-1') + cita('TESTE', 'PA-TESTE-0005-cat-1'),
    // fora da ordem do livro, e duas vezes no mesmo lugar
    'pub-TESTEN': ['PA-TESTEN-K3-txt-1', 'PA-TESTEN-K2-nota-1', 'PA-TESTEN-K2.A-txt-1', 'PA-TESTEN-K2.A-txt-1'].map((t) => cita('TESTEN', t)).join('') + cita('TESTEN', 'PA-TESTEN-K2-txt-1', 'BIB-990001'),
    'pub-TESTEG': cita('TESTEG', 'PA-TESTEG-§2-nota-2') + cita('TESTEG', 'PA-TESTEG-§1-txt-1'),
  })
  usarMotor(await bancoDeTeste({ raiz }))
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

it('por livro e capítulo, na ordem do livro, sem repetir o lugar nem contar a descrição do catálogo', async () => {
  const textos = await textosDaObra('BIB-900001')
  const porLivro = Object.fromEntries(textos.map((t) => [`${t.livro} | ${t.titulo}`, t.lugares.map((l) => l.rotulo)]))
  expect(porLivro).toEqual({
    'TESTE I | null': ['p. 3'],
    'TESTEN | As terracotas-modelo': ['p. 41', 'nota 1'],
    'TESTEN | A glíptica-modelo': ['p. 110'],
    'TESTEG | Época de teste e imagens de prova': ['§ 1', '§ 2, nota 2'],
  })
  expect(textos.find((t) => t.livro === 'TESTEG')!.lugares[0]!.rota).toBe('/paragrafo/TESTEG/1')
  expect(textos.find((t) => t.livro === 'TESTEN')!.lugares[1]!.rota).toBe('/ler/TESTEN/trecho/PA-TESTEN-K2-nota-1')
  expect(await textosDaObra('BIB-900002')).toEqual([])
})

it('na página da obra: a seção com os links, e os objetos embaixo', async () => {
  renderizarRota('/obra/BIB-900001')
  const secao = await screen.findByRole('region', { name: 'Textos que citam esta obra' })
  expect(within(secao).getByRole('link', { name: 'p. 41' })).toHaveAttribute('href', '/ler/TESTEN/trecho/PA-TESTEN-K2.A-txt-1')
  expect(secao).toHaveTextContent('6 lugares')
  expect(screen.getByRole('region', { name: 'Objetos que citam esta obra' })).toBeInTheDocument()
})

it('a obra que só os textos citam não mostra «Nenhum objeto»', async () => {
  renderizarRota('/obra/BIB-990001')
  await screen.findByRole('region', { name: 'Textos que citam esta obra' })
  await waitFor(() => expect(screen.queryByText('Nenhum objeto.')).toBeNull())
})
