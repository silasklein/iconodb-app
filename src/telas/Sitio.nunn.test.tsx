/**
 * Tarefa 24b da Nunn (tela 4): o sítio do Anhang na página do sítio, sobre o pacote sintético, nos dois tamanhos. O `TESTEN` faz
 * as vezes da Nunn: `TESTEN-10` «Tell Musterhügel» (com coordenada; o achado do G 12, `PE00004`) e `TESTEN-11` «Ḫirbet
 * Musterquelle» (sem coordenada). Decisão 110, q4 A: o texto em português, com «Mostrar o alemão»; as peças da linha
 * «Achados» viram links. Tudo inventado (repositório público).
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { desfazerMescla } from '../sitios/operacoes'
import { registrar } from '../usuario/estado'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

const ROTULO = 'No livro: TESTEN, Anhang'
const secao = () => screen.findByRole('region', { name: ROTULO })
const etiquetas = (s: HTMLElement) => [...s.querySelectorAll('.ler-etiqueta')].map((e) => e.textContent)
const antes = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeAll(usarFoldDoPacoteSintetico)

describe.each([
  ['celular', 375, 1],
  ['computador', 1280, 2],
])('o sítio do Anhang na página do sítio (%s)', (_, largura, nivel) => {
  beforeEach(async () => {
    instalarMatchMedia(largura)
    usarMotor(await bancoDeTeste())
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => {
    instalarMatchMedia(375)
    usarMotor(null)
  })

  it('a seção «No livro: TESTEN, Anhang»: as páginas, «Ler no livro», a bibliografia como impressa, as partes e a nota', async () => {
    renderizarRota('/sitio/TESTEN-10')
    expect(await screen.findByRole('heading', { level: nivel, name: 'Tell Musterhügel' })).toBeInTheDocument()
    const s = await secao()
    expect(within(s).getByRole('heading', { level: 2, name: ROTULO })).toBeInTheDocument()
    expect(within(s).getByText('p. 208')).toHaveClass('codigo')
    expect(within(s).getByRole('link', { name: 'Ler no livro' })).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-ANH.musterhugel-txt-1'))
    expect(within(s).getByRole('switch', { name: 'Mostrar o alemão' })).toHaveAttribute('aria-checked', 'false')
    // o cabeçalho «Nome - grade» não se repete; a bibliografia fica como impressa
    expect(within(s).queryByText(/Tell Musterhügel - B5/)).toBeNull()
    const bib = within(s).getByText('E. Musterfrau, Grabungen im Musterland, 1990.')
    expect(bib).toHaveClass('sitio-anhang-bib')
    expect(bib).toHaveAttribute('lang', 'de')
    expect(etiquetas(s)).toEqual(['a · Localização', 'b · Cronologia', 'Achados'])
    expect(within(s).getByText('Numa colina junto ao rio-modelo.')).toBeInTheDocument()
    // a chamada da nota em `<sup>`, e a nota com o número do livro, que volta à chamada
    const chamada = within(s).getByRole('link', { name: 'nota 1' })
    expect(chamada.querySelector('sup')).toHaveTextContent('1')
    const notas = s.querySelector('.sitio-anhang-notas')!
    expect(notas).toHaveTextContent(/^1 As camadas-modelo só foram publicadas em parte\.$/)
    expect(within(notas as HTMLElement).getByRole('link', { name: 'Voltar à chamada da nota 1' })).toBeInTheDocument()
  })

  it('a linha «Achados»: cada peça é um link ao objeto, em negrito como impressa', async () => {
    renderizarRota('/sitio/TESTEN-10')
    const s = await secao()
    const achados = [...s.querySelectorAll('p')].find((p) => p.querySelector('.ler-etiqueta')?.textContent === 'Achados')!
    expect(achados).toHaveTextContent(/^Achadosglíptica Nr\. 12, 13a; terracotas Tf\. 9,1\.$/)
    const links = within(achados).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Nr. 12', '/item/PE00004'],
      ['13a', '/item/PE00006'],
      ['Tf. 9,1', '/item/PE00001'],
    ])
    for (const a of links) expect(a).toHaveClass('paragrafo-fig-proprio')
  })

  it('«Mostrar o alemão» troca o texto pelo original, com as etiquetas do livro; de novo, volta ao português', async () => {
    renderizarRota('/sitio/TESTEN-10')
    const s = await secao()
    const chave = within(s).getByRole('switch', { name: 'Mostrar o alemão' })
    await userEvent.click(chave)
    expect(chave).toHaveAttribute('aria-checked', 'true')
    expect(etiquetas(s)).toEqual(['a · Lage', 'b · Chronologie', 'Funde'])
    expect(within(s).getByText('Auf einem Hügel am Musterfluss.').closest('[lang]')).toHaveAttribute('lang', 'de')
    expect(within(s).getByRole('link', { name: 'Tf. 9,1' })).toHaveAttribute('href', '/item/PE00001')
    expect(s.querySelector('.sitio-anhang-notas')).toHaveTextContent('Die Musterschichten sind nur teilweise veröffentlicht.')
    await userEvent.click(chave)
    expect(etiquetas(s)).toEqual(['a · Localização', 'b · Cronologia', 'Achados'])
  })

  it('o lugar da seção: depois da coordenada, antes dos objetos; o achado do livro em «Objetos»', async () => {
    renderizarRota('/sitio/TESTEN-10')
    const s = await secao()
    expect(antes(screen.getByRole('region', { name: 'Coordenada' }), s)).toBe(true)
    const objetos = screen.getByRole('region', { name: 'Objetos deste sítio' })
    expect(antes(s, objetos)).toBe(true)
    // o cartão do objeto e, embaixo, a marca «do texto» com o link à entrada de onde veio o lugar (Tarefa 25a)
    await waitFor(() => expect(within(objetos).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/item/PE00004', '/ler/TESTEN/entrada/G12']))
  })

  it('o sítio sem coordenada: «sem coordenada», sem «Abrir no mapa», e o trecho dele, sem erro', async () => {
    renderizarRota('/sitio/TESTEN-11')
    expect(await screen.findByRole('heading', { level: nivel, name: 'Ḫirbet Musterquelle' })).toBeInTheDocument()
    const s = await secao()
    expect(within(screen.getByRole('region', { name: 'Coordenada' })).getByText('sem coordenada')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Abrir no mapa' })).toBeNull()
    expect(within(s).getByText('p. 209')).toBeInTheDocument()
    expect(etiquetas(s)).toEqual(['a · Localização', 'Achados'])
    expect(within(s).getByRole('link', { name: 'AI/Nr. 907' })).toHaveAttribute('href', '/item/PE00003')
    expect(s.querySelector('.sitio-anhang-notas')).toBeNull()
  })

  it('um sítio sem trecho no Anhang não tem a seção', async () => {
    renderizarRota('/sitio/TESTE-1')
    await screen.findByRole('heading', { level: nivel, name: 'Maḥteṣ Teste' })
    await screen.findByRole('region', { name: 'Objetos deste sítio' })
    expect(screen.queryByRole('region', { name: /^No livro: / })).toBeNull()
  })
})

describe('o sítio com trechos em dois livros (o do registro, mesclado com o do Anhang)', () => {
  beforeEach(async () => {
    instalarMatchMedia(375)
    usarMotor(await bancoDeTeste())
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => usarMotor(null))

  it('mesclado TESTEN-10 em TESTE-2, a página do TESTE-2 traz o «No livro» do TESTE e a seção do Anhang; desfeita, sai', async () => {
    await registrar('sitio', 'TESTEN-10', 'alterar', { mescladoEm: 'TESTE-2' })
    try {
      renderizarRota('/sitio/TESTE-2')
      await screen.findByRole('heading', { level: 1, name: 'Tell Probe Teste' })
      expect(screen.getByText('am Testbach (erfunden)')).toHaveAttribute('lang', 'de')
      const s = await secao()
      expect(etiquetas(s)).toEqual(['a · Localização', 'b · Cronologia', 'Achados'])
      // a grafia da TESTEN, com o livro e a página, entre as outras grafias
      const dados = screen.getByRole('region', { name: 'Dados do sítio' })
      await waitFor(() => expect(within(dados).getByText('TESTEN, p. 208').closest('li')).toHaveTextContent(/^Tell MusterhügelTESTEN, p\. 208$/))
      // e o sítio da TESTEN em «Mesclado aqui»
      expect(within(dados).getByRole('link', { name: 'Tell Musterhügel' })).toHaveAttribute('href', '/sitio/TESTEN-10')
    } finally {
      await desfazerMescla('TESTEN-10', [])
    }
    renderizarRota('/sitio/TESTE-2')
    await screen.findAllByRole('heading', { level: 1, name: 'Tell Probe Teste' })
    await waitFor(() => expect(screen.queryAllByRole('region', { name: ROTULO })).toHaveLength(0))
  })

  it('fix round 1 (M4): mesclado TESTEN-10 no sítio seu, e a pessoa fica com o seu, a página do seu traz a seção do Anhang', async () => {
    await registrar('sitio', 'SI-anhangaa-1', 'criar', { nome: 'Tell Seu Teste' })
    await registrar('sitio', 'TESTEN-10', 'alterar', { mescladoEm: 'SI-anhangaa-1' })
    try {
      renderizarRota('/sitio/SI-anhangaa-1')
      await screen.findByRole('heading', { level: 1, name: 'Tell Seu Teste' })
      const s = await secao()
      expect(etiquetas(s)).toEqual(['a · Localização', 'b · Cronologia', 'Achados'])
      expect(within(s).getByRole('link', { name: 'Tf. 9,1' })).toHaveAttribute('href', '/item/PE00001')
    } finally {
      await desfazerMescla('TESTEN-10', [])
      await registrar('sitio', 'SI-anhangaa-1', 'excluir')
    }
  })

  it('fix round 1 (M3): a chamada de nota no fim da bibliografia é link, e a nota volta a ela', async () => {
    const { executar } = await import('../banco/cliente')
    usarMotor(await bancoDeTeste({ escrita: true }))
    // a chamada sai da linha «b» e vai para o fim da bibliografia, nas duas línguas
    for (const [tabela, coluna, id] of [
      ['passage', 'text', 'id'],
      ['passage', 'translation_pt', 'id'],
      ['unit_pt_render', 'texto', 'unit_id'],
    ] as const)
      await executar(
        `UPDATE pub_TESTEN.${tabela} SET ${coluna} = replace(replace(${coluna}, '.¹', '.'), '1990.', '1990.¹') WHERE ${id} = 'PA-TESTEN-ANH.musterhugel-txt-1'`,
      )
    renderizarRota('/sitio/TESTEN-10')
    const s = await secao()
    const bib = within(s).getByText(/^E\. Musterfrau, Grabungen im Musterland, 1990\./).closest('p')!
    expect(bib).toHaveClass('sitio-anhang-bib')
    expect(bib).toHaveAttribute('lang', 'de')
    expect(within(bib).getByRole('link', { name: 'nota 1' }).querySelector('sup')).toHaveTextContent('1')
    expect(within(s.querySelector('.sitio-anhang-notas') as HTMLElement).getByRole('link', { name: 'Voltar à chamada da nota 1' })).toBeInTheDocument()
  })

  it('dois trechos do mesmo sítio no Anhang: uma seção para cada, cada uma com o cabeçalho impresso', async () => {
    const { executar } = await import('../banco/cliente')
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar(`INSERT INTO pub_TESTEN.passage (id, publication, locator, kind, ordinal, language, text, page, translation_pt,
                      translation_state, translation_stale, translation_terms, aligned_passage, heading_path)
                    VALUES ('PA-TESTEN-ANH.musterhugel-2-txt-1', 'TESTEN', 'ANH.musterhugel-2', 'running_text', 1, 'de',
                      'Tell Musterhügel - B5 (Nekropole)\nE. Musterfrau, Mustergräber, 1991.\nGräber am Hang.', 209, NULL, NULL, 0,
                      '{}', NULL, '["TESTEN", "Anhang", "Tell Musterhügel"]')`)
    await executar(`INSERT INTO pub_TESTEN.author_group_passage (group_id, passage_id, ordinal)
                    VALUES ('GR-TESTEN-03', 'PA-TESTEN-ANH.musterhugel-2-txt-1', 4)`)
    renderizarRota('/sitio/TESTEN-10')
    await screen.findByRole('heading', { level: 1, name: 'Tell Musterhügel' })
    await waitFor(() => expect(screen.getAllByRole('region', { name: ROTULO })).toHaveLength(2))
    const [a, b] = screen.getAllByRole('region', { name: ROTULO })
    expect(within(a!).getByText('Tell Musterhügel - B5')).toHaveAttribute('lang', 'de')
    expect(within(b!).getByText('Tell Musterhügel - B5 (Nekropole)')).toHaveAttribute('lang', 'de')
    // sem tradução: o original, sem a chave, com o aviso uma vez
    expect(within(b!).queryByRole('switch', { name: 'Mostrar o alemão' })).toBeNull()
    expect(within(b!).getByText('sem tradução ainda; o original:')).toBeInTheDocument()
    expect(within(b!).getByText('Gräber am Hang.').closest('[lang]')).toHaveAttribute('lang', 'de')
  })
})
