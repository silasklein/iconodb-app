/**
 * O artigo do usuário escrito em português com a tradução inglesa (`ingles_do_usuario`, `titulo_em_ingles`; SKC 4, 25/12/2026),
 * sobre o pacote sintético: no celular, a aba «Inglês»; no computador, a coluna fechada num trilho, que abre ao lado e fica aberta.
 * O itálico é o da tradução e a obra citada continua link. Tudo inventado.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { rmSync } from 'node:fs'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const UM = 'PA-TESTEN-K2.B.III.2-txt-1'
const DOIS = 'PA-TESTEN-K2.B.III.2-txt-2'
const TEXTO = 'O leão de teste (heb. teste) é forte (AUTOR, 1999, p. 3).'
const INGLES = 'The test lion (Heb. teste) is strong (AUTOR, 1999, p. 3).'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTEN': `
      UPDATE passage SET language = 'pt', text = '${TEXTO}', translation_pt = '${TEXTO}', translation_state = 'reviewed' WHERE id = '${UM}';
      UPDATE unit_pt_render SET texto = '${TEXTO}' WHERE unit_id = '${UM}';
      UPDATE passage SET language = 'pt', text = 'Outro parágrafo.', translation_pt = 'Outro parágrafo.', translation_state = 'reviewed' WHERE id = '${DOIS}';
      UPDATE unit_pt_render SET texto = 'Outro parágrafo.' WHERE unit_id = '${DOIS}';
      INSERT INTO bib_ref (id, publication, passage_id, raw, bib_entry_id, status) VALUES (99001, 'TESTEN', '${UM}', 'AUTOR, 1999, p. 3', 'BIB-900001', 'resolved');
      CREATE TABLE ingles_do_usuario (passage_id TEXT PRIMARY KEY, texto TEXT NOT NULL, italico TEXT NOT NULL);
      CREATE TABLE titulo_em_ingles (group_id TEXT PRIMARY KEY, texto TEXT NOT NULL);
      INSERT INTO ingles_do_usuario VALUES ('${UM}', '${INGLES}', '[[20, 25]]'), ('${DOIS}', 'Another paragraph.', '[]');`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
  instalarMatchMedia(375)
})
afterEach(() => {
  esquecerAbaDaLeitura()
  localStorage.clear()
})

const abrir = () =>
  render(
    <MemoryRouter initialEntries={[rotaDoTrecho('TESTEN', UM)]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
      </Routes>
    </MemoryRouter>,
  )

function conferirIngles(container: HTMLElement) {
  const linha = [...container.querySelectorAll<HTMLElement>('[lang="en"]')].find((x) => x.textContent?.includes('test lion'))!
  expect(linha).toHaveTextContent(INGLES)
  expect([...linha.querySelectorAll('i, em')].map((x) => x.textContent)).toEqual(['teste'])
  expect(within(linha).getByRole('link', { name: /AUTOR, 1999, p\. 3/ })).toHaveAttribute('href', expect.stringContaining('BIB-900001'))
}

it('celular: o português primeiro; a aba do inglês mostra a tradução, com o itálico e o link da obra', async () => {
  instalarMatchMedia(375)
  const { container } = abrir()
  await screen.findByText(/é forte/)
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['PT', 'EN'])
  expect(screen.queryByText(/test lion/)).toBeNull()
  await userEvent.click(screen.getAllByRole('tab')[1]!)
  conferirIngles(container)
  expect(screen.queryByText(/é forte/)).toBeNull()
})

it('computador: a coluna do inglês fechada; aberta, fica ao lado do português e continua aberta na próxima leitura', async () => {
  instalarMatchMedia(1280)
  const { container, unmount } = abrir()
  await screen.findByText(/é forte/)
  expect(screen.queryByRole('tab')).toBeNull()
  expect(screen.queryByText(/test lion/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /inglês/i }))
  conferirIngles(container)
  expect(screen.getByText(/é forte/)).toBeInTheDocument()
  unmount()
  const outra = abrir()
  await screen.findByText(/é forte/)
  conferirIngles(outra.container)
  await userEvent.click(screen.getByRole('button', { name: /Fechar .*inglês/i }))
  expect(screen.queryByText(/test lion/)).toBeNull()
})
