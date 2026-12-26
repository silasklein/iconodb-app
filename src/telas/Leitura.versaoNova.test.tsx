/**
 * O capítulo de um livro do usuário que é a versão nova de um artigo (24/12/2026), sobre o pacote sintético: a seção «B» do
 * `TESTEN` ganha uma seção dentro dela (três níveis), e o capítulo 2 é a versão nova do capítulo 3. O sinal «≠» abre o que o artigo
 * diz; o começo do capítulo diz de que artigo ele veio, e o artigo leva ao capítulo. Tudo inventado (repositório público).
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { rmSync } from 'node:fs'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { grupo, item } from '../banco/consultas'
import { numerosEmOrdem } from '../banco/consultas/grupos'
import { resumoDosCapitulos, rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Grupo } from './Grupo'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const CAPITULO = 'GR-TESTEN-01'
const SECAO = 'GR-TESTEN-01-02'
const DENTRO = 'GR-TESTEN-01-02-1'
const TRECHO = 'PA-TESTEN-K2.B.III.2-txt-1'
const NOTA = 'PA-TESTEN-K2-nota-1'
const DO_ARTIGO = 'PA-TESTEN-K3.A-txt-1'
const PECA = 'TESTEN-T001'
const SO_NO_ARTIGO = 'TESTEN-T002'
const TEXTO = 'O leão de teste ruge forte.¹'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTEN': `
      UPDATE passage SET text = '${TEXTO}', translation_pt = '${TEXTO}', language = 'pt' WHERE id = '${TRECHO}';
      UPDATE unit_pt_render SET texto = '${TEXTO}', termos = '[]' WHERE unit_id = '${TRECHO}';
      INSERT INTO author_group SELECT '${DENTRO}', publication, volume, 9, path, 'Die Reihe', 'A série-modelo', NULL, '${TRECHO}', '${SECAO}', '' FROM author_group WHERE id = '${SECAO}';
      UPDATE author_group_passage SET group_id = '${DENTRO}' WHERE group_id = '${SECAO}' AND ordinal BETWEEN 2 AND 5;
      UPDATE author_group_item SET group_id = '${DENTRO}' WHERE group_id = '${SECAO}';
      CREATE TABLE versao_nova (grupo TEXT NOT NULL, ordinal INTEGER NOT NULL, artigo TEXT NOT NULL, grupo_do_artigo TEXT NOT NULL, geral TEXT NOT NULL, PRIMARY KEY (grupo, ordinal)) WITHOUT ROWID;
      CREATE TABLE diferenca (em TEXT NOT NULL, ordinal INTEGER NOT NULL, artigo TEXT NOT NULL, inicio INTEGER NOT NULL, fim INTEGER NOT NULL,
        livro TEXT NOT NULL, texto TEXT NOT NULL, de TEXT NOT NULL, nota INTEGER, PRIMARY KEY (em, ordinal)) WITHOUT ROWID;
      CREATE TABLE trecho_novo (trecho TEXT NOT NULL, novo TEXT NOT NULL, PRIMARY KEY (trecho, novo)) WITHOUT ROWID;
      INSERT INTO versao_nova VALUES ('${CAPITULO}', 1, '2099a', 'GR-TESTEN-02', '["As figuras têm outro número."]'), ('${CAPITULO}', 2, '2099b', 'GR-TESTEN-02-01', '["Este é em inglês."]');
      INSERT INTO diferenca VALUES ('${TRECHO}', 1, '2099a', 16, 26, 'ruge forte', 'ruge alto', '${DO_ARTIGO}', 0),
        ('${NOTA}', 1, '2099a', 0, 0, '', 'Veja a contribuição de teste.', '${DO_ARTIGO}', 1),
        ('${DENTRO}', 1, '2099a', 0, 9, 'Die Reihe', 'Die lange Reihe', '${DO_ARTIGO}', 0);
      INSERT INTO trecho_novo VALUES ('${DO_ARTIGO}', '${TRECHO}'), ('${DO_ARTIGO}', 'PA-TESTEN-outro');
      INSERT INTO passage_item VALUES ('${TRECHO}', '${PECA}', 'describes'), ('${DO_ARTIGO}', '${PECA}', 'describes'), ('${DO_ARTIGO}', '${SO_NO_ARTIGO}', 'describes');`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
  instalarMatchMedia(375)
})
beforeEach(() => instalarMatchMedia(375))
afterEach(() => esquecerAbaDaLeitura())

const numeroDe = async (id: string) => (await numerosEmOrdem([id]))[0]!
const abrir = (rota: string) =>
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )

it('o sinal fica depois das palavras do livro e abre as do artigo, com o link a ele; Esc fecha e devolve o foco', async () => {
  const { container } = abrir(rotaDoTrecho('TESTEN', TRECHO))
  await screen.findByText(/O leão de teste/)
  const linha = container.querySelector<HTMLElement>(`[data-trecho="${TRECHO}"]`)!
  const sinal = within(linha).getByRole('button', { name: 'O que o artigo (2099a) diz aqui' })
  expect(sinal.previousSibling?.textContent).toMatch(/ruge forte$/)
  fireEvent.click(sinal)
  const cartao = screen.getByRole('dialog', { name: 'No artigo (2099a)' })
  expect(cartao).toHaveTextContent('«ruge alto»')
  expect(cartao).toHaveTextContent('No livro«ruge forte»')
  expect(within(cartao).getByRole('link', { name: 'Ler no artigo' })).toHaveAttribute('href', rotaDoTrecho('TESTEN', DO_ARTIGO))
  expect(sinal).toHaveAttribute('aria-expanded', 'true')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(sinal).toHaveFocus()
  // o teclado abre também
  fireEvent.keyDown(sinal, { key: 'Enter' })
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

it('o que só o artigo diz, numa nota; o título da seção', async () => {
  const { container } = abrir(rotaDoTrecho('TESTEN', TRECHO))
  await screen.findByText(/O leão de teste/)
  fireEvent.click(within(container.querySelector<HTMLElement>(`[data-trecho="${NOTA}"]`)!).getByRole('button', { name: /O que o artigo/ }))
  expect(screen.getByRole('dialog')).toHaveTextContent('No artigo 2099a, numa nota«Veja a contribuição de teste.»')
  expect(screen.getByRole('dialog')).not.toHaveTextContent('No livro')
  fireEvent.click(within(container.querySelector<HTMLElement>('.ler-subtitulo')!).getByRole('button'))
  expect(screen.getByRole('dialog')).toHaveTextContent('«Die lange Reihe»')
})

it('só a 1ª seção do capítulo diz de que artigo ele veio, com o que mudou no geral; o artigo leva ao parágrafo do livro', async () => {
  const { unmount } = abrir(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-txt-1'))
  // um capítulo pode vir de dois artigos: os dois, na ordem do pacote, cada um com o que mudou
  const aviso2 = await screen.findByText(/Versão nova dos artigos/)
  expect(within(aviso2).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/grupo/GR-TESTEN-02', '/grupo/GR-TESTEN-02-01'])
  expect(aviso2).toHaveTextContent(/2099a · .+ e 2099b · .+ abre o que eles dizem de outro modo/)
  expect(screen.getByText('Este é em inglês.')).toBeInTheDocument()
  expect(screen.getByText('As figuras têm outro número.')).toBeInTheDocument()
  unmount()
  const outra = abrir(rotaDoTrecho('TESTEN', TRECHO))
  await screen.findByText(/O leão de teste/)
  expect(screen.queryByText(/Versão nova dos artigos/)).toBeNull()
  outra.unmount()
  abrir(rotaDoTrecho('TESTEN', DO_ARTIGO))
  const aviso = await screen.findByText(/Há uma versão nova deste texto em/)
  expect(within(aviso).getByRole('link')).toHaveAttribute('href', rotaDoTrecho('TESTEN', TRECHO))
})

it('a seção com seções dentro tem a página dela: as páginas, as seções e as peças de tudo o que está nela', async () => {
  const g = await grupo(SECAO)
  expect(g?.texto).toEqual({ paginas: { de: 46, ate: 49 }, citadas: 2 })
  expect(g?.subcolecoes.map((s) => [s.id, s.objetos])).toEqual([[DENTRO, 2]])
  // nos livros de dois níveis, a seção com peças fica como estava; a sem peça mostra o começo do texto (26/12/2026)
  const deDois = await grupo('GR-TESTEN-02')
  for (const x of deDois!.subcolecoes) expect([x.id, (await grupo(x.id))?.texto !== undefined]).toEqual([x.id, x.objetos === 0])
  const resumo = await resumoDosCapitulos('TESTEN')
  expect(resumo.get(SECAO)).toMatchObject({ figuras: 2, paginas: { de: 46, ate: 49 } })
  abrir(`/grupo/${SECAO}`)
  expect(await screen.findByRole('link', { name: /A série-modelo/ })).toHaveAttribute('href', `/grupo/${DENTRO}`)
  expect(screen.getByRole('heading', { name: /Peças citadas/ })).toHaveTextContent('2')
})

it('a página da peça não repete o parágrafo do artigo que o livro diz: fica o do livro, com o lugar do artigo; sem o do livro, fica o do artigo', async () => {
  const comOsDois = await item(await numeroDe(PECA))
  const lidos = comOsDois!.leituras.map((l) => l.passagemId)
  expect(lidos).toContain(TRECHO)
  expect(lidos).not.toContain(DO_ARTIGO)
  expect(comOsDois!.leituras.find((l) => l.passagemId === TRECHO)!.noArtigo).toEqual([{ artigo: 'K3.A', trecho: DO_ARTIGO, itens: [PECA] }])
  expect((await item(await numeroDe(SO_NO_ARTIGO)))!.leituras.map((l) => l.passagemId)).toContain(DO_ARTIGO)
})
