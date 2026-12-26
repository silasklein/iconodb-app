/**
 * O capítulo de texto do livro de catálogo e a seção dele (o IPIAO; pedido do usuário, 23/12/2026, 20:00). Só dados inventados: dois
 * grupos sem entradas, postos no modelo TESTE sobre trechos que ele já tem.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, publicacoesAbertas, usarMotor } from '../banco/cliente'
import { grupo, grupos } from '../banco/consultas'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Grupo } from './Grupo'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const CAPITULO = 'GR-TESTE-I-C01'
const SECAO = 'GR-TESTE-I-C01-01'
let citado = ''

beforeAll(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  Element.prototype.scrollIntoView = vi.fn()
  const esq = (await publicacoesAbertas()).find((p) => p.sigla === 'TESTE')!.esquema
  // dois trechos de introdução de páginas diferentes, o segundo com uma peça citada
  const trechos = await executar<{ id: string; locator: string }>(`SELECT id, locator FROM ${esq}.passage WHERE locator GLOB 'I.S.*' ORDER BY page, ordinal`)
  const [item] = await executar<{ id: string }>(`SELECT id FROM ${esq}.item WHERE kind = 'catalog' ORDER BY number LIMIT 1`)
  citado = item!.id
  const novo = (id: string, titulo: string, numero: string, pai: string | null, ordinal: number, trecho: string) =>
    executar(
      `INSERT INTO ${esq}.author_group (id, publication, volume, ordinal, path, title_de, title_pt, period_pt, intro_passage_id, parent_id, numero)
       VALUES ($id, 'TESTE', 'I', $ordinal, '[]', $de, $pt, 'Fase de prova', $trecho, $pai, $numero)`,
      { $id: id, $ordinal: ordinal, $de: `${numero}. ${titulo} DE`, $pt: titulo, $trecho: trecho, $pai: pai, $numero: numero },
    )
  const [a, b] = [trechos[0]!, trechos[trechos.length - 1]!]
  await novo(CAPITULO, 'Referências de prova', 'V', null, 90, a.id)
  await novo(SECAO, 'Bichos de prova', '1', CAPITULO, 1, b.id)
  await executar(`INSERT INTO ${esq}.author_group_passage (group_id, passage_id, ordinal) VALUES ('${CAPITULO}', '${a.id}', 1), ('${SECAO}', '${b.id}', 1)`)
  await executar(`INSERT OR IGNORE INTO ${esq}.passage_item (passage_id, item_id, role) VALUES ('${b.id}', '${citado}', 'mentions')`)
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

function abrir(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/grupo/${id}`]}>
      <Routes>
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('o capítulo de texto', () => {
  it('nas Coleções, entra na ordem do livro com as páginas (as dele e as das seções); o grupo com entradas não muda', async () => {
    const todos = await grupos('TESTE')
    const c = todos.find((g) => g.id === CAPITULO)!
    expect(c.texto?.paginas).toEqual({ de: expect.any(Number), ate: expect.any(Number) })
    expect(c.texto!.paginas!.de).toBeLessThan(c.texto!.paginas!.ate)
    expect(c.texto!.citadas).toBeGreaterThan(0)
    expect(todos.some((g) => g.id === SECAO)).toBe(false)
    expect(todos.filter((g) => g.objetos > 0).every((g) => g.texto === undefined)).toBe(true)
  })

  it('a página dele: o número romano no título, as páginas, as seções (que abrem logo o texto) e as peças citadas; nada de «0 objetos»', async () => {
    abrir(CAPITULO)
    expect(await screen.findByRole('heading', { level: 1, name: 'V. Referências de prova' })).toBeInTheDocument()
    expect(screen.getByText(/^pp\. \d+–\d+ · 1 seção · \d+ peças? citadas?$/)).toBeInTheDocument()
    const secoes = screen.getByRole('region', { name: 'Seções do capítulo' })
    expect(within(secoes).getByRole('link', { name: '1. Bichos de prova' })).toHaveAttribute('href', expect.stringMatching(/^\/ler\/TESTE\/trecho\//))
    expect(screen.getByRole('region', { name: 'Peças citadas' })).toBeInTheDocument()
    expect(screen.queryByText('0 objetos')).toBeNull()
    expect(await screen.findByRole('link', { name: 'Ler o capítulo' })).toBeInTheDocument()
  })

  it.each([375, 1280])('a página da seção (%i px): o caminho leva ao capítulo e à obra; «Ler a seção»', async (largura) => {
    instalarMatchMedia(largura)
    abrir(SECAO)
    expect(await screen.findByRole('heading', { level: 1, name: '1. Bichos de prova' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'V. Referências de prova' })).toHaveAttribute('href', `/grupo/${CAPITULO}`)
    expect(screen.getByRole('link', { name: 'TESTE I' })).toHaveAttribute('href', '/colecoes?obra=TESTE-I')
    expect(await screen.findByRole('link', { name: 'Ler a seção' })).toBeInTheDocument()
  })

  it('o detalhe traz as peças citadas na ordem do texto, cada uma uma vez', async () => {
    const g = (await grupo(SECAO))!
    expect(g.citadas!.map((x) => x.itemId)).toContain(citado)
    expect(new Set(g.citadas!.map((x) => x.numero)).size).toBe(g.citadas!.length)
    expect((await grupo('GR-TESTE-I-01'))!.citadas).toBeUndefined()
  })
})
