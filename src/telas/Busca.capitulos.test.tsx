/**
 * Tarefa 24a da Nunn (tela 7 aprovada; decisão 110, q7 A): os trechos do livro em capítulos numa lista só, «No texto», com o
 * rótulo do livro e o lugar («TESTEN, Kap. 2 · B. III. 2», «TESTEN, Kap. 2, nota 1», «TESTEN Gl. 12», «TESTEN, Anhang · …»), a
 * etiqueta («Seção», «Nota», «Entrada do catálogo», «Apêndice») e o caminho embaixo; o cartão do selo sem figura diz «sem figura
 * no livro». A busca em si está em busca/capitulosNaBusca.test.ts; aqui `buscar` é simulada. Tudo inventado.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'
import { buscar, type ParagrafoAchado, type ResultadoDaBusca } from '../busca/consulta'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Busca } from './Busca'

vi.mock('../banco/consultas', () => ({ sitios: vi.fn(async () => []), redirecionamentos: vi.fn(async () => []), partesDoPacote: vi.fn(async () => []), grafiasDoPacote: vi.fn(async () => []), paresSugeridos: vi.fn(async () => []) }))
vi.mock('../pacote/local', () => ({ lerEstado: vi.fn(async () => ({ schema: 12 })) }))
vi.mock('../busca/consulta', async (original) => ({ ...(await original<typeof import('../busca/consulta')>()), buscar: vi.fn() }))

const pagina = (rotulo: string, rotuloDoTipo: NonNullable<ParagrafoAchado['rotuloDoTipo']>, caminho: string, trilha: string[]): ParagrafoAchado => ({
  tipo: 'pagina',
  rotuloDoTipo,
  sigla: 'TESTEN',
  numero: 47,
  rotulo,
  caminho,
  trechos: [caminho],
  publicacoes: ['TESTEN'],
  trecho: { id: caminho, nota: null, texto: 'O trono-modelo.', lingua: 'pt-BR', recorte: [{ texto: 'O ', forte: false }, { texto: 'trono', forte: true }, { texto: '-modelo.', forte: false }] },
  trilha,
})

const ACHADOS = [
  pagina('TESTEN, Kap. 2 · B. III. 2', 'secao', '/ler/TESTEN/trecho/PA-TESTEN-K2.B.III.2-txt-1', ['2. As terracotas-modelo', 'B. Os tipos-modelo']),
  pagina('TESTEN, Kap. 2, nota 1', 'nota', '/ler/TESTEN/trecho/PA-TESTEN-K2-nota-1', ['2. As terracotas-modelo']),
  pagina('TESTEN Gl. 12', 'entrada', '/ler/TESTEN/entrada/G12', ['3. A glíptica-modelo', 'C. Catálogo-modelo']),
  pagina('TESTEN, Anhang · Tell Musterhügel', 'apendice', '/ler/TESTEN/trecho/PA-TESTEN-ANH.musterhugel-txt-1', []),
]

const resultado = (): ResultadoDaBusca => ({
  vazia: false,
  curta: false,
  verbetesRelacionados: [],
  objetos: [{ numero: 'PE00006', itemId: 'TESTEN-G0013a', origem: 'TESTEN Gl. 13a', tipo: 'Cone-modelo', sitio: null, miniatura: null, display_mode: null, semFigura: true }],
  numeros: ['PE00006'],
  total: 1,
  totalSemFiltros: 1,
  contagens: { tudo: 1, texto: ACHADOS.length, termo: 0, local: 0, bibliografia: 0, colecao: 0 },
  usuario: [],
  contagensDoUsuario: { tudo: 0, texto: 0, termo: 0, local: 0, bibliografia: 0, colecao: 0 },
  paragrafos: ACHADOS,
  paginasNoTexto: ACHADOS.length,
  comLeitura: true,
  facetas: [],
})

function abrir(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/busca" element={<Busca />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe.each([
  ['celular', 375],
  ['computador', 1280],
])('o livro em capítulos na Busca (%s)', (_, largura) => {
  const mock = vi.mocked(buscar)
  beforeEach(() => {
    mock.mockReset()
    instalarMatchMedia(largura)
  })
  afterAll(() => instalarMatchMedia(375))

  it('os trechos (a aba «Texto»; no «Tudo», «No texto»): o rótulo do livro e o lugar, a etiqueta e o caminho; cada linha abre a leitura', async () => {
    mock.mockResolvedValue(resultado())
    abrir('/busca?q=trono&escopo=texto')
    const bloco = await screen.findByRole('region', { name: 'Trechos achados' })
    const linhas = within(bloco).getAllByRole('link')
    expect(linhas.map((a) => [a.querySelector('.busca-paragrafo-livro')?.textContent, a.querySelector('.busca-paragrafo-tipo')?.textContent, a.getAttribute('href')])).toEqual([
      ['TESTEN, Kap. 2 · B. III. 2', 'Seção', '/ler/TESTEN/trecho/PA-TESTEN-K2.B.III.2-txt-1'],
      ['TESTEN, Kap. 2, nota 1', 'Nota', '/ler/TESTEN/trecho/PA-TESTEN-K2-nota-1'],
      ['TESTEN Gl. 12', 'Entrada do catálogo', '/ler/TESTEN/entrada/G12'],
      ['TESTEN, Anhang · Tell Musterhügel', 'Apêndice', '/ler/TESTEN/trecho/PA-TESTEN-ANH.musterhugel-txt-1'],
    ])
    expect(linhas[0]!.querySelector('.busca-paragrafo-trilha')).toHaveTextContent('2. As terracotas-modelo › B. Os tipos-modelo')
    expect(linhas[3]!.querySelector('.busca-paragrafo-trilha')).toBeNull()
  })

  it('o cartão do selo sem figura: «sem figura no livro» no lugar da miniatura', async () => {
    mock.mockResolvedValue(resultado())
    abrir('/busca?q=trono')
    expect(await screen.findByText('sem figura no livro', { selector: '.sem-figura-cartao' })).toBeInTheDocument()
  })
})
