/** O volume de vários autores (Frevel, Pyschny e Cornelius 2014): quem escreveu cada capítulo, na página da obra e na do capítulo. Só os dados inventados do modelo TESTEN. */
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, publicacoesAbertas, usarMotor } from '../banco/cliente'
import { grupo, grupos } from '../banco/consultas'
import { Colecoes } from '../telas/Colecoes'
import { Grupo } from '../telas/Grupo'
import { instalarMatchMedia } from '../test/larguraDeTela'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let esq = ''
beforeEach(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  esq = (await publicacoesAbertas()).find((p) => p.sigla === 'TESTEN')!.esquema
})
afterEach(() => (usarMotor(null), instalarMatchMedia(375)))

const poeOsAutores = async () => {
  await executar(`UPDATE ${esq}.author_group SET numero = '77' WHERE id = 'GR-TESTEN-02'`)
  await executar(`UPDATE ${esq}.volume SET section_authors = '[{"secao": "77", "autores": ["Teste, Ana", "Modelo, João", "Invento, Rui"]}, {"secao": "APP", "autores": ["Outra, Lia"]}]'`)
}

it('os autores vão com o capítulo do número deles, por extenso; sem eles, nada', async () => {
  expect((await grupos('TESTEN')).some((g) => 'autores' in g)).toBe(false)
  await poeOsAutores()
  const com = (await grupos('TESTEN')).filter((g) => g.autores)
  expect(com.map((g) => [g.id, g.autores])).toEqual([['GR-TESTEN-02', 'Ana Teste, João Modelo e Rui Invento']])
  expect((await grupo('GR-TESTEN-02'))!.autores).toBe('Ana Teste, João Modelo e Rui Invento')
  expect((await grupo('GR-TESTEN-01'))!.autores).toBeUndefined()
})

it.each([375, 1280])('na página da obra, debaixo do título; no computador, uma lista só na ordem do livro (%i px)', async (largura) => {
  await poeOsAutores()
  instalarMatchMedia(largura)
  render(
    <MemoryRouter initialEntries={['/colecoes?obra=TESTEN']}>
      <Routes>
        <Route path="/colecoes" element={<Colecoes />} />
      </Routes>
    </MemoryRouter>,
  )
  const lista = await screen.findByRole('region', { name: /^Capítulos de / })
  await waitFor(() => expect(within(lista).getByText('Ana Teste, João Modelo e Rui Invento')).toHaveClass('obra-grupo-autores'))
  expect(lista.querySelectorAll('.obra-artigos')).toHaveLength(largura === 1280 ? 1 : 0)
  if (largura === 1280) expect(within(lista).getAllByRole('link')).toHaveLength((await grupos('TESTEN')).length)
})

it.each([375, 1280])('na página do capítulo, debaixo do título, no telefone e no computador (%i px)', async (largura) => {
  await poeOsAutores()
  instalarMatchMedia(largura)
  render(
    <MemoryRouter initialEntries={['/grupo/GR-TESTEN-02']}>
      <Routes>
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(await screen.findByText('Ana Teste, João Modelo e Rui Invento')).toHaveClass('grupo-autores')
})
