/**
 * O livro em alemão com a edição inglesa publicada (o Keel, 25/12/2026), sobre o pacote sintético: as três línguas, como no § do GGG
 * (DE | PT | EN no computador, abas no celular), e o sinal «≠» onde o inglês diz de outro modo. Tudo inventado (repositório público).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { rmSync } from 'node:fs'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const UM = 'PA-TESTEN-K2.B.III.2-txt-1'
const PORTUGUES = 'O leão de teste ruge forte na montanha.'
const INGLES = 'The test lion roars.¹\n\n¹ Autor, Obra.'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTEN': `
      UPDATE passage SET text = 'Der Testlöwe brüllt laut auf dem Berg.', translation_pt = '${PORTUGUES}', translation_state = 'machine' WHERE id = '${UM}';
      UPDATE unit_pt_render SET texto = '${PORTUGUES}', termos = '[]' WHERE unit_id = '${UM}';
      CREATE TABLE ingles_do_usuario (passage_id TEXT PRIMARY KEY, texto TEXT NOT NULL, italico TEXT NOT NULL);
      CREATE TABLE titulo_em_ingles (group_id TEXT PRIMARY KEY, texto TEXT NOT NULL);
      CREATE TABLE edicao_inglesa (volume TEXT PRIMARY KEY, ano TEXT NOT NULL, referencia TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE diferenca_da_traducao (em TEXT NOT NULL, ordinal INTEGER NOT NULL, edicao TEXT NOT NULL, inicio INTEGER NOT NULL, fim INTEGER NOT NULL,
        livro TEXT NOT NULL, texto TEXT NOT NULL, nota TEXT NOT NULL, PRIMARY KEY (em, ordinal)) WITHOUT ROWID;
      INSERT INTO ingles_do_usuario VALUES ('${UM}', '${INGLES}', '[]');
      INSERT INTO edicao_inglesa SELECT volume, '2098', 'The Test Book' FROM volume;
      INSERT INTO diferenca_da_traducao VALUES ('${UM}', 1, '2098', 16, 26, 'ruge forte', 'roars', 'Não diz «forte».'),
        ('${UM}', 2, '2098', 27, 38, 'na montanha', '', 'Não traz estas palavras.');`,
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

it('computador: as três colunas abertas, alemão, português e inglês, com o ano da edição; o inglês fecha e fica fechado', async () => {
  instalarMatchMedia(1280)
  const { container, unmount } = abrir()
  await screen.findByText(/ruge forte/)
  const colunas = [...container.querySelectorAll('.paragrafo-coluna')]
  expect(colunas.map((c) => c.getAttribute('aria-label'))).toEqual(['Alemão', 'Português', 'Inglês'])
  expect(container.querySelector('.paragrafo-linguas')).toHaveClass('de-aberto', 'en-aberto', 'ler-tres-linguas')
  // o alemão é o original, com o título impresso; o inglês, uma tradução (pedido de 25/12/2026)
  expect(colunas[0]!.querySelector('.paragrafo-cab')).toHaveTextContent(/^Alemãooriginal, .*2\. Musterfiguren mit Kind/)
  expect(colunas[0]!.querySelector('.ler-titulo-original')).toHaveAttribute('lang', 'de')
  expect(colunas[2]).toHaveTextContent('tradução, edição de 2098')
  // a chamada de nota da edição fica sobrescrita, sem link: a nota vem no fim do parágrafo
  expect([...colunas[2]!.querySelectorAll('sup')].map((x) => x.textContent)).toEqual(['1', '1'])
  await userEvent.click(within(colunas[2] as HTMLElement).getByRole('button', { name: /Fechar .*inglês/i }))
  expect(screen.getByRole('button', { name: /Inglês · tradução, 2098/ })).toBeInTheDocument()
  unmount()
  abrir()
  await screen.findByText(/ruge forte/)
  expect(screen.queryByText(/test lion/)).toBeNull()
})

it('celular: as abas PT, DE e EN', async () => {
  instalarMatchMedia(375)
  abrir()
  await screen.findByText(/ruge forte/)
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['PT', 'DE', 'EN'])
  await userEvent.click(screen.getByRole('tab', { name: 'DE' }))
  expect(screen.getByText(/^original, /)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'EN' }))
  expect(screen.getByText(/test lion/)).toBeInTheDocument()
})

it('o sinal «≠» diz o que a tradução inglesa traz e o que muda, sem link; o que ela não traz, só a nota', async () => {
  instalarMatchMedia(375)
  abrir()
  await screen.findByText(/O leão de teste/)
  const [um, dois] = screen.getAllByRole('button', { name: 'O que a tradução inglesa (2098) diz aqui' })
  fireEvent.click(um!)
  const cartao = screen.getByRole('dialog', { name: 'Na tradução inglesa (2098)' })
  expect(cartao).toHaveTextContent('Na tradução inglesa 2098«roars»Não diz «forte».')
  expect(within(cartao).queryByRole('link')).toBeNull()
  fireEvent.click(dois!)
  expect(screen.getByRole('dialog')).toHaveTextContent(/^Na tradução inglesa 2098Não traz estas palavras\.$/)
})
