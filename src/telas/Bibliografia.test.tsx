import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { irPara, renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { excluirLigacao, ligar } from '../revisao/ligacoes'
import { estadoAtual, registrar } from '../usuario/estado'
import { guardarPaineis } from '../app/rolagem'
import { chicagoEmTexto } from './Bibliografia'
import { mostrarNaLista } from '../ui/mostrarNaLista'

vi.mock('../ui/mostrarNaLista', () => ({ mostrarNaLista: vi.fn() }))

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
})
afterAll(() => usarMotor(null))
afterEach(() => {
  instalarMatchMedia(375)
  vi.restoreAllMocks()
})

// as linhas da lista (o «Nova obra», /obra/nova, é o botão do topo)
const linhas = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/obra/') && a.getAttribute('href') !== '/obra/nova')

function comAreaDeTransferencia() {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return writeText
}

describe('Bibliografia (celular)', () => {
  it('lista as obras pela citação curta, com o título e quantos objetos as citam', async () => {
    renderizarRota('/bibliografia')
    expect(screen.getByRole('heading', { level: 1, name: 'Bibliografia' })).toBeInTheDocument()
    await screen.findByRole('link', { name: /Autor 1999/ })
    // pacote 10: a obra do usuário publicada (BIB-900090, «Imaginária 2010») vem por último, pelo autor; pacote 11 (Tarefa 26):
    // o livro em parágrafos e a tradução dele (`LIVRO-…`), pela citação curta do CSL
    expect(linhas().map((a) => a.getAttribute('href'))).toEqual(['/obra/BIB-900001', '/obra/BIB-900002', '/obra/LIVRO-TESTEG', '/obra/LIVRO-TESTEGEN', '/obra/BIB-900090', '/obra/BIB-990001'])
    const primeira = screen.getByRole('link', { name: /Autor 1999/ })
    expect(within(primeira).getByText('Achados de teste no vale de prova')).toBeInTheDocument()
    expect(within(primeira).getByText('4')).toBeInTheDocument()
    expect(screen.getByText('6 obras · Chicago autor-data')).toBeInTheDocument()
  })

  it('busca por autor, ano ou título, com a dobra do pacote', async () => {
    renderizarRota('/bibliografia')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar na bibliografia' })
    await userEvent.type(campo, 'marduk')
    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(screen.getByRole('link', { name: /Autora 2004/ })).toBeInTheDocument()
    await userEvent.clear(campo)
    await userEvent.type(campo, '1999')
    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(screen.getByRole('link', { name: /Autor 1999/ })).toBeInTheDocument()
    await userEvent.clear(campo)
    await userEvent.type(campo, 'zzzz')
    expect(await screen.findByText('Nenhuma obra encontrada.')).toBeInTheDocument()
  })

  it('o botão de ordem alterna entre autor e ano', async () => {
    renderizarRota('/bibliografia')
    await screen.findByRole('link', { name: /Autor 1999/ })
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por ano' }))
    expect(screen.getByRole('button', { name: 'Ordenar por autor' })).toBeInTheDocument()
    // a ordem escolhida segue nos links, para a lista continuar assim ao voltar da obra
    expect(linhas().map((a) => a.getAttribute('href'))).toEqual([
      '/obra/BIB-900001?ordem=ano',
      '/obra/BIB-900002?ordem=ano',
      '/obra/BIB-900090?ordem=ano',
      '/obra/LIVRO-TESTEG?ordem=ano',
      '/obra/LIVRO-TESTEGEN?ordem=ano',
      '/obra/BIB-990001?ordem=ano',
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['1999', '2004', '2010', '2021', '2022', '2030'])
  })

  it('por ano a ordem segue o ano da citação, não o autor', async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar(`UPDATE main.bib_entry SET short_cites = '{"TESTE": ["Autor 2010"]}' WHERE id = 'BIB-900001'`)
    renderizarRota('/bibliografia?ordem=ano')
    await screen.findByRole('link', { name: /Autor 2010/ })
    expect(linhas().map((a) => a.getAttribute('href'))).toEqual([
      '/obra/BIB-900002?ordem=ano',
      '/obra/BIB-900001?ordem=ano',
      '/obra/BIB-900090?ordem=ano',
      '/obra/LIVRO-TESTEG?ordem=ano',
      '/obra/LIVRO-TESTEGEN?ordem=ano',
      '/obra/BIB-990001?ordem=ano',
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['2004', '2010', '2021', '2022', '2030'])
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por autor' }))
    await waitFor(() =>
      expect(linhas().map((a) => a.getAttribute('href'))).toEqual(['/obra/BIB-900001', '/obra/BIB-900002', '/obra/LIVRO-TESTEG', '/obra/LIVRO-TESTEGEN', '/obra/BIB-900090', '/obra/BIB-990001']),
    )
    usarMotor(await bancoDeTeste())
  })

  it('a obra mostra a referência Chicago completa (com o itálico), de onde vem a citação e os objetos que a citam', async () => {
    renderizarRota('/obra/BIB-900002')
    expect(await screen.findByRole('heading', { level: 1, name: 'Autora 2004' })).toBeInTheDocument()
    const chicago = screen.getByText(/Autora, Beltrana Teste\. 2004\./)
    expect(chicago.textContent).toBe(
      "Autora, Beltrana Teste. 2004. “O leito de Marduk's Teste e outros objetos de prova.” Em Coletânea inventada de teste. Lugar Algum.",
    )
    expect(chicago.querySelector('i')?.textContent).toBe('Coletânea inventada de teste')
    expect(screen.getByText('BIB-900002')).toHaveClass('codigo')
    expect(screen.getByText(/Citada como «Autora 2004» no TESTE/)).toBeInTheDocument()
    const objetos = screen.getByRole('region', { name: 'Objetos que citam esta obra' })
    expect(within(objetos).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/item/BA00001', '/item/BA00002'])
    expect(screen.getByRole('link', { name: 'Voltar à bibliografia' })).toHaveAttribute('href', '#/bibliografia')
  })

  it('"Copiar referência" copia o Chicago em texto puro e avisa "Referência copiada"', async () => {
    const writeText = comAreaDeTransferencia()
    renderizarRota('/obra/BIB-900002')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar referência completa' }))
    expect(writeText).toHaveBeenCalledTimes(1)
    const copiado = (writeText.mock.calls[0] as unknown as [string])[0]
    expect(copiado).toBe("Autora, Beltrana Teste. 2004. “O leito de Marduk's Teste e outros objetos de prova.” Em {Coletânea inventada de teste}. Lugar Algum.".replace(/[{}]/g, ''))
    expect(copiado).not.toMatch(/<|\{/)
    expect(await screen.findByRole('status')).toHaveTextContent('Referência copiada')
  })

  it('sem área de transferência: seleciona a referência e pede "Selecione e copie"', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    renderizarRota('/obra/BIB-900001')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar referência completa' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Selecione e copie')
    expect(window.getSelection()?.toString()).toContain('Achados de teste no vale de prova')
  })

  it('área de transferência recusada (sem permissão) cai no mesmo aviso', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => Promise.reject(new Error('negado'))) }, configurable: true })
    renderizarRota('/obra/BIB-900001')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar referência completa' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Selecione e copie')
  })

  it('obra que não existe: aviso', async () => {
    renderizarRota('/obra/BIB-000000')
    expect(await screen.findByRole('heading', { level: 1, name: 'Obra não encontrada' })).toBeInTheDocument()
  })
})

describe('Bibliografia (computador): lista e detalhe na mesma tela', () => {
  beforeEach(() => instalarMatchMedia(1280))

  it('em /bibliografia pede para escolher uma obra', async () => {
    renderizarRota('/bibliografia')
    await screen.findByRole('link', { name: /Autor 1999/ })
    expect(screen.getByText('Escolha uma obra na lista.')).toBeInTheDocument()
  })

  it('em /obra/:id a lista fica à esquerda com a obra marcada e a referência à direita; trocar de obra não remonta a lista', async () => {
    renderizarRota('/obra/BIB-900001')
    expect(await screen.findByRole('heading', { level: 2, name: 'Autor 1999' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Bibliografia' })).toBeInTheDocument()
    const lista = document.querySelector('.lista-rolagem')
    expect(screen.getAllByRole('link', { name: /Autor 1999/ })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('region', { name: 'Objetos que citam esta obra' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /Autora 2004/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Autora 2004' })).toBeInTheDocument()
    expect(document.querySelector('.lista-rolagem')).toBe(lista)
    expect(screen.getByRole('link', { name: /Autora 2004/ })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Bibliografia: filtro no endereço, contagens e seleção', () => {
  it('?filtro= vai para o campo e para a lista; digitar grava; Voltar devolve', async () => {
    renderizarRota('/bibliografia?filtro=marduk')
    expect(await screen.findByRole('searchbox', { name: 'Buscar na bibliografia' })).toHaveValue('marduk')
    await waitFor(() => expect(linhas()).toHaveLength(1))
    await userEvent.click(screen.getByRole('link', { name: /Autora 2004/ }))
    await screen.findByRole('heading', { level: 1, name: 'Autora 2004' })
    act(() => irPara(-1))
    expect(await screen.findByRole('searchbox', { name: 'Buscar na bibliografia' })).toHaveValue('marduk')
    await waitFor(() => expect(linhas()).toHaveLength(1))
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Buscar na bibliografia' }))
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/bibliografia'))
  })

  it('mudar a ordem não perde o texto do endereço', async () => {
    renderizarRota('/bibliografia?filtro=autor')
    await screen.findByRole('link', { name: /Autor 1999/ })
    await userEvent.click(screen.getByRole('button', { name: 'Ordenar por ano' }))
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/bibliografia?filtro=autor&ordem=ano'))
  })

  it('cada obra diz "n objetos" para o leitor de tela; a seção de objetos também', async () => {
    renderizarRota('/bibliografia')
    const primeira = await screen.findByRole('link', { name: /Autor 1999/ })
    expect(primeira.closest('a')).toHaveTextContent('4 objetos')
    expect(within(primeira).getByText('4')).toBeInTheDocument()
  })

  it('computador: escolher outra obra leva o painel ao topo e anuncia o título', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/obra/BIB-900001')
    await screen.findByRole('heading', { level: 2, name: 'Autor 1999' })
    const painel = document.querySelector('.lista-principal') as HTMLElement
    painel.scrollTop = 90
    await userEvent.click(screen.getByRole('link', { name: /Autora 2004/ }))
    await screen.findByRole('heading', { level: 2, name: 'Autora 2004' })
    expect(painel.scrollTop).toBe(0)
    expect(document.querySelector('[data-anuncio]')).toHaveTextContent('Autora 2004')
  })

  it('computador: a obra anterior fica até a nova chegar', async () => {
    instalarMatchMedia(1280)
    const real = await bancoDeTeste()
    let solta: () => void = () => {}
    let segura = false
    const porta = new Promise<void>((r) => (solta = r))
    usarMotor({
      abrir: () => real.abrir(),
      reabrir: () => real.reabrir(),
      executar: async (sql, p) => {
        if (segura && sql.includes('SELECT * FROM main.bib_entry')) await porta
        return real.executar(sql, p)
      },
    })
    renderizarRota('/obra/BIB-900001')
    await screen.findByRole('heading', { level: 2, name: 'Autor 1999' })
    segura = true
    await userEvent.click(screen.getByRole('link', { name: /Autora 2004/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'Autor 1999' })).toBeInTheDocument()
    solta()
    expect(await screen.findByRole('heading', { level: 2, name: 'Autora 2004' })).toBeInTheDocument()
    usarMotor(await bancoDeTeste())
  })
})

describe('M3 (revisão final): as citações que você ligou a uma obra no app', () => {
  afterEach(async () => {
    for (const r of estadoAtual().registros.get('citacao')?.values() ?? []) if (!r.excluido && r.id !== 'imaginaria 2010') await excluirLigacao(r.id)
  })
  const hrefs = (regiao: HTMLElement) => within(regiao).getAllByRole('link').map((a) => a.getAttribute('href'))

  it('a página da obra dos livros lista os objetos delas junto aos do pacote, e a contagem da lista concorda', async () => {
    // «Inventado 2001» (não resolvida em CA00004 e em BA00001, que já cita «Autora 2004») ligada a «Autora 2004»: o objeto
    // novo é CA00004, e BA00001 conta uma vez só (como na página e na contagem do pacote, um por objeto)
    await ligar('inventado 2001', 'BIB-900002')
    renderizarRota('/obra/BIB-900002')
    const objetos = await screen.findByRole('region', { name: 'Objetos que citam esta obra' })
    await waitFor(() => expect(hrefs(objetos).sort()).toEqual(['/item/BA00001', '/item/BA00002', '/item/CA00004']))
    expect(objetos).toHaveTextContent('3 objetos')
    renderizarRota('/bibliografia')
    const linha = await screen.findByRole('link', { name: /Autora 2004/ })
    await waitFor(() => expect(linha).toHaveTextContent('3 objetos'))
    // desfeita a ligação, as duas voltam ao que o pacote traz
    await act(() => excluirLigacao('inventado 2001'))
    await waitFor(() => expect(screen.getByRole('link', { name: /Autora 2004/ })).toHaveTextContent('2 objetos'))
  })

  it('a obra sua ainda não publicada lista os objetos dos livros ligados a ela, e a lista os soma', async () => {
    await registrar('obra', 'BIB-tbibl001-1', 'criar', { csl: { type: 'book', title: 'Ligada de teste' }, curta: 'Ligada 2020' })
    await ligar('inventado 2001', 'BIB-tbibl001-1')
    renderizarRota('/obra/BIB-tbibl001-1')
    const dosLivros = await screen.findByRole('region', { name: 'Objetos dos livros que citam esta obra' })
    expect(hrefs(dosLivros).sort()).toEqual(['/item/BA00001', '/item/CA00004'])
    renderizarRota('/bibliografia')
    const linha = await screen.findByRole('link', { name: /Ligada 2020/ })
    await waitFor(() => expect(linha).toHaveTextContent('2 objetos'))
    await registrar('obra', 'BIB-tbibl001-1', 'excluir')
  })
})

describe('chicagoEmTexto (o texto que "Copiar referência" copia)', () => {
  it('sem Chicago em texto, tira a marcação do HTML e decodifica as entidades', () => {
    expect(chicagoEmTexto({ chicago: null, chicagoHtml: 'Autora &amp; Autor. <i>Título d&#39;Teste</i>. Lugar: Ed.&nbsp;Teste.', titulo: null, curta: null })).toBe(
      "Autora & Autor. Título d'Teste. Lugar: Ed.\u00a0Teste.",
    )
  })
  it('o Chicago em texto, quando há, vale como está', () => {
    expect(chicagoEmTexto({ chicago: 'A &amp; B', chicagoHtml: '<i>x</i>', titulo: null, curta: null })).toBe('A &amp; B')
  })
})

describe('Tarefa 6c: a lista com 5 000 obras (sintéticas, geradas no teste) é desenhada aos poucos', () => {
  const TOTAL = 5000
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    // 5 000 obras inventadas, cada uma com uma citação curta («Sintética 0001»…), sem objeto
    await executar(`
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${TOTAL})
      INSERT INTO main.bib_entry (id, csl_json, chicago, chicago_html, short_cites, origin)
      SELECT printf('BIB-T%05d', i),
        json_object('id', printf('BIB-T%05d', i), 'type', 'book', 'title', 'Obra sintética ' || i, 'author', json_array(json_object('family', 'Sintética'))),
        NULL, NULL, json_object('TESTE', json_array(printf('Sintética %04d', i))), 'TESTE I'
      FROM n`)
  })
  afterAll(async () => usarMotor(await bancoDeTeste()))

  it('celular: a contagem diz todas, mas só as primeiras linhas estão no documento', { timeout: 20_000 }, async () => {
    instalarMatchMedia(375)
    renderizarRota('/bibliografia')
    expect(await screen.findByText(`${(TOTAL + 6).toLocaleString('pt-BR')} obras · Chicago autor-data`, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(linhas().length).toBeGreaterThan(0)
    expect(linhas().length).toBeLessThanOrEqual(300)
  })

  it('a busca acha uma obra do fim da lista (o filtro corre sobre todas)', { timeout: 20_000 }, async () => {
    instalarMatchMedia(375)
    renderizarRota('/bibliografia')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar na bibliografia' }, { timeout: 5000 })
    await screen.findByText(/obras · Chicago autor-data/, {}, { timeout: 5000 })
    await userEvent.type(campo, 'Sintética 4999')
    await waitFor(() => expect(linhas().map((a) => a.getAttribute('href'))).toEqual(['/obra/BIB-T04999']), { timeout: 5000 })
  })

  /** A linha marcada (aria-current), quando chega. */
  const marcada = () =>
    waitFor(
      () => {
        const a = linhas().find((l) => l.getAttribute('aria-current') === 'page')
        expect(a).toBeDefined()
        return a!
      },
      { timeout: 5000 },
    )

  it('fix round 1: computador, a obra do meio aberta a frio: a janela começa em volta dela (≤ 300 linhas), marcada e rolada até ela', { timeout: 20_000 }, async () => {
    instalarMatchMedia(1280)
    sessionStorage.clear()
    vi.mocked(mostrarNaLista).mockClear()
    renderizarRota('/obra/BIB-T02500')
    const atual = await marcada()
    expect(atual).toHaveAttribute('href', '/obra/BIB-T02500')
    expect(linhas().length).toBeLessThanOrEqual(300)
    // as de antes dela não estão desenhadas: o espaço de cima tem a altura delas
    expect(linhas().some((l) => l.getAttribute('href') === '/obra/BIB-T00001')).toBe(false)
    expect(document.querySelector('.lista-janela > .lista-espaco')).not.toBeNull()
    // a coluna da lista rola até ela, sem rolar a página (G-3, 04/12/2026)
    await waitFor(() => expect(vi.mocked(mostrarNaLista).mock.calls.map((c) => c[0])).toContain(atual))
  })

  it('fix round 1: subindo pelo teclado (o foco na primeira linha desenhada), desenham-se as de cima', { timeout: 20_000 }, async () => {
    instalarMatchMedia(1280)
    sessionStorage.clear()
    Element.prototype.scrollIntoView = vi.fn()
    renderizarRota('/obra/BIB-T02500')
    await marcada()
    const primeira = () => linhas()[0]!.getAttribute('href')
    const antes = primeira()
    act(() => linhas()[0]!.focus())
    await waitFor(() => expect(primeira()).not.toBe(antes))
    expect(Number(/T(\d+)/.exec(primeira()!)![1])).toBeLessThan(Number(/T(\d+)/.exec(antes!)![1]))
  })

  it('fix round 1: voltando (POP) com a lista rolada guardada, a janela vai do topo até a obra, para a posição restaurada valer', { timeout: 20_000 }, async () => {
    instalarMatchMedia(1280)
    sessionStorage.clear()
    Element.prototype.scrollIntoView = vi.fn()
    // a entrada inicial do MemoryRouter é um POP com a chave 'default'
    guardarPaineis('default', { lista: 40_000, principal: 0 })
    renderizarRota('/obra/BIB-T00800')
    const atual = await marcada()
    expect(atual).toHaveAttribute('href', '/obra/BIB-T00800')
    expect(linhas()[0]).toHaveAttribute('href', '/obra/BIB-900001')
    expect(linhas().length).toBeGreaterThanOrEqual(800)
    expect(linhas().length).toBeLessThan(900)
    sessionStorage.clear()
  })

  it('o teclado: o foco na última linha desenhada desenha as seguintes', { timeout: 20_000 }, async () => {
    instalarMatchMedia(375)
    renderizarRota('/bibliografia')
    await screen.findByText(/obras · Chicago autor-data/, {}, { timeout: 5000 })
    const antes = linhas().length
    act(() => linhas().at(-1)!.focus())
    await waitFor(() => expect(linhas().length).toBeGreaterThan(antes))
  })
})

describe('a referência que ninguém viu ainda', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste({ escrita: true })))
  afterAll(async () => usarMotor(await bancoDeTeste()))

  it('a obra cujo título ninguém viu ainda traz «título a conferir», na lista e na página dela', async () => {
    await executar(
      `INSERT INTO main.bib_entry (id, csl_json, chicago, short_cites, origin) VALUES
        ('BIB-900081', '{"type":"book","title":"Livro de memória","author":[{"family":"Zeta"}],"custom":{"conferir":"titulo"}}', 'Zeta. 1901. Livro de memória.', '{"TESTE":["Zeta 1901"]}', 'TESTE'),
        ('BIB-900082', '{"type":"article-journal","author":[{"family":"Zeta"}],"custom":{"conferir":"sem titulo"}}', 'Zeta. 1902. Revista-Teste 7: 1–9.', '{"TESTE":["Zeta 1902"]}', 'TESTE')`,
    )
    const { unmount } = renderizarRota('/bibliografia')
    expect(await screen.findByRole('link', { name: /Zeta 1901/ })).toHaveTextContent('Livro de memória · título a conferir')
    expect(screen.getByRole('link', { name: /Zeta 1902/ })).toHaveTextContent('o livro não dá o título')
    expect(screen.getByRole('link', { name: /Autor 1999/ })).not.toHaveTextContent('conferir')
    unmount()
    renderizarRota('/obra/BIB-900081')
    expect(await screen.findByText('título a conferir')).toHaveClass('obra-citada')
  })
})
