/**
 * A linha da seção abre logo o texto (relato do usuário, 26/12/2026: a página da seção abria vazia no celular, e no computador não
 * abria nada). O capítulo com seções e o bloco do catálogo continuam com a página deles. Só os dados inventados do modelo TESTEN.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, publicacoesAbertas, usarMotor } from '../banco/cliente'
import { grupo } from '../banco/consultas'
import { resumoDosCapitulos, secoesDeTexto } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Colecoes } from './Colecoes'
import { Grupo } from './Grupo'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const SO_TITULO = 'GR-TESTEN-02-90'
let capitulos: string[] = []

beforeAll(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  Element.prototype.scrollIntoView = vi.fn()
  const esq = (await publicacoesAbertas()).find((p) => p.sigla === 'TESTEN')!.esquema
  // uma seção que é só um título, antes de todas as outras: o texto vem na seguinte
  await executar(`INSERT INTO ${esq}.author_group (id, publication, volume, ordinal, path, title_de, title_pt, period_pt, intro_passage_id, parent_id, numero)
    SELECT '${SO_TITULO}', publication, volume, -1, '[]', 'NUR EIN TITEL', 'Só um título', NULL, NULL, 'GR-TESTEN-02', '' FROM ${esq}.author_group WHERE id = 'GR-TESTEN-02'`)
  capitulos = (await executar<{ id: string }>(`SELECT DISTINCT parent_id AS id FROM ${esq}.author_group WHERE parent_id IS NOT NULL ORDER BY 1`)).map((l) => l.id)
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

const Onde = () => <p data-testid="onde">{useLocation().pathname}</p>
const abrir = (id: string) =>
  render(
    <MemoryRouter initialEntries={[`/grupo/${id}`]}>
      <Routes>
        <Route path="/grupo/:id" element={<Grupo />} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  )

it('a rota que vem com a lista é a mesma que a ordem do livro dá, e a seção que é só um título leva ao texto da seguinte', async () => {
  const daOrdem = await secoesDeTexto('TESTEN')
  let quantas = 0
  for (const c of capitulos)
    for (const s of (await grupo(c))!.subcolecoes) {
      if (!s.leitura || s.id === SO_TITULO) continue
      expect([s.id, s.leitura]).toEqual([s.id, daOrdem.get(s.id)])
      quantas++
    }
  expect(quantas).toBeGreaterThan(0)
  const [titulo, seguinte] = (await grupo('GR-TESTEN-02'))!.subcolecoes
  expect(titulo!.id).toBe(SO_TITULO)
  expect(titulo!.leitura).toMatch(/^\/ler\/TESTEN\/trecho\//)
  expect([titulo!.leitura, undefined]).toContain(seguinte!.leitura)
})

it('o bloco do catálogo e o capítulo com seções não são seções de texto', async () => {
  const [textos, resumo] = await Promise.all([secoesDeTexto('TESTEN'), resumoDosCapitulos('TESTEN')])
  const blocos = [...resumo].filter(([, r]) => r.cabecalho).map(([id]) => id)
  expect(blocos.length).toBeGreaterThan(0)
  for (const id of [...blocos, ...capitulos]) expect([id, textos.has(id)]).toEqual([id, false])
})

it.each([375, 1280])('tocar na seção abre o texto dela (%i px)', async (largura) => {
  instalarMatchMedia(largura)
  const g = (await grupo('GR-TESTEN-02'))!
  const s = g.subcolecoes.find((x) => x.leitura && x.id !== SO_TITULO)!
  abrir(g.id)
  await userEvent.click(await screen.findByRole('link', { name: new RegExp(s.titulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }))
  expect(await screen.findByTestId('onde')).toHaveTextContent(s.leitura!)
})

// relato do usuário, 26/12/2026, 19:40: em Uehlinger e Leith, cujos títulos são todos da página da obra, tocar num deles abria uma tela sem texto
describe('na página da obra', () => {
  const daObra = async (chave: string) => {
    render(
      <MemoryRouter initialEntries={[`/colecoes?obra=${chave}`]}>
        <Routes>
          <Route path="/colecoes" element={<Colecoes />} />
        </Routes>
      </MemoryRouter>,
    )
    const lista = await screen.findByRole('region', { name: /^Capítulos de / })
    await waitFor(() => expect(within(lista).getAllByRole('link').some((l) => l.getAttribute('href')!.startsWith('/ler/'))).toBe(true))
    return new Map(within(lista).getAllByRole('link').map((l) => [l.querySelector('.obra-grupo-nome')!.textContent!.replace(/^[\dA-Z]+\. /, ''), l.getAttribute('href')!]))
  }

  it('o capítulo só de texto, sem peça e sem seções, abre logo o texto; o que tem seções continua com a página dele', async () => {
    const linhas = await daObra('TESTEN')
    expect(linhas.get('Apêndice: sítios-modelo')).toMatch(/^\/ler\/TESTEN\/trecho\//)
    expect(linhas.get('As terracotas-modelo')).toBe('/grupo/GR-TESTEN-01')
    expect(linhas.get('A glíptica-modelo')).toBe('/grupo/GR-TESTEN-02')
  })

  it('no artigo, que não tem seções dentro de seções, todo título abre o texto, também o que lê peças', async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    const esq = (await publicacoesAbertas()).find((p) => p.sigla === 'TESTEN')!.esquema
    await executar(`DELETE FROM ${esq}.author_group WHERE id IN ('GR-TESTEN-01', 'GR-TESTEN-02')`)
    await executar(`UPDATE ${esq}.author_group SET ordinal = ordinal + 100 * CAST(substr(id, 11, 2) AS INTEGER), parent_id = NULL`)
    const linhas = await daObra('TESTEN')
    expect(linhas.get('A fabricação-modelo')).toMatch(/^\/ler\/TESTEN\/trecho\//)
    expect(linhas.get('Os tipos-modelo')).toMatch(/^\/ler\/TESTEN\/trecho\//)
    // o bloco do catálogo, que são só as peças, continua com a página dele
    expect(linhas.get('O primeiro grupo-modelo')).toBe('/grupo/GR-TESTEN-02-03')
  })
})
