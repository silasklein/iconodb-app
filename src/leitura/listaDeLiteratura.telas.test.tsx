/**
 * A lista «Literatur» na leitura e na página do grupo (aprovado em 23/12/2026, 21:41), sobre o pacote sintético com uma lista no
 * começo da subcoleção GR-TESTE-I-01-02 (p. 10): na leitura ela vem antes do texto, e cada obra abre a página dela; na página da
 * subcoleção, o resumo continua a ser o começo do texto.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Grupo } from '../telas/Grupo'
import { Leitura, ROTA_DA_LEITURA_DO_TRECHO } from '../telas/Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const LISTA = 'PA-TESTE-I.S.10-lit-1'
const COM_LISTA = `
INSERT INTO passage (id, publication, locator, kind, ordinal, language, text, page, translation_state, translation_stale, heading_path)
  SELECT '${LISTA}', publication, locator, kind, 1.5, language, 'Literatur: Autor 1999: 12; Sicrano 1970.', page, 'machine', 0, heading_path FROM passage WHERE id = 'PA-TESTE-I.S.10-ovw-2';
INSERT INTO unit_pt_render (unit_id, texto, termos) VALUES ('${LISTA}', 'Literatura: Autor 1999: 12; Sicrano 1970.', '[]');
INSERT INTO author_group_passage VALUES ('GR-TESTE-I-01-02', '${LISTA}', 0);
UPDATE author_group SET intro_passage_id = '${LISTA}' WHERE id = 'GR-TESTE-I-01-02';
INSERT INTO bib_ref (publication, passage_id, raw, short_cite, bib_entry_id, status) VALUES
  ('TESTE', '${LISTA}', 'Autor 1999: 12', 'Autor 1999', 'BIB-900001', 'resolved'), ('TESTE', '${LISTA}', 'Sicrano 1970', 'Sicrano 1970', NULL, 'unresolved');`

beforeAll(async () => {
  Element.prototype.scrollIntoView = vi.fn()
  usarMotor(await bancoDeTeste({ raiz: await pacoteComSql({ 'pub-TESTE': COM_LISTA }) }))
})
afterAll(() => usarMotor(null))
beforeEach(() => instalarMatchMedia(1400))

const abrir = (caminho: string) =>
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )

it('na leitura: a lista antes do texto da seção, na mesma página, com a obra ligada nas duas línguas', async () => {
  abrir(`/ler/TESTE/trecho/${LISTA}`)
  await screen.findByRole('heading', { level: 1, name: /p\. 10/ })
  const trechos = [...document.querySelectorAll('[data-trecho]')].map((e) => e.getAttribute('data-trecho'))
  expect(trechos.indexOf(LISTA)).toBeLessThan(trechos.indexOf('PA-TESTE-I.S.10-ovw-2'))
  const linhas = [...document.querySelectorAll<HTMLElement>(`[data-trecho="${LISTA}"]`)]
  expect(linhas).toHaveLength(2)
  for (const l of linhas) {
    const links = within(l).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Autor 1999', '/obra/BIB-900001']])
  }
})

it('na página da subcoleção: o resumo é o começo do texto, não a lista', async () => {
  abrir('/grupo/GR-TESTE-I-01-02')
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('button', { name: 'Ler a introdução' })
  expect(screen.queryByText(/^Literatura:/)).toBeNull()
})
