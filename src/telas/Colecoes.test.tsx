import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import * as consultas from '../banco/consultas'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerPreferenciasDaMemoria, gravarPosicao } from '../leitura/preferencias'
import { Colecoes } from './Colecoes'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(url = '/colecoes') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Colecoes />
    </MemoryRouter>,
  )
}

describe('Coleções', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))
  afterEach(() => instalarMatchMedia(375))

  it('a Estante: SKC primeiro e um quadro por obra do pacote, com a sigla, os autores e o ano', async () => {
    abrir()
    expect(screen.getByRole('heading', { level: 1, name: 'Coleções' })).toBeInTheDocument()
    const obras = within(await screen.findByRole('navigation', { name: 'Obras' }))
    // pacote 11: o livro em parágrafos (TESTEG) é outra obra; a tradução (TESTEGEN) não tem grupos; pacote 12: o livro em capítulos
    expect(obras.getAllByRole('link').map((l) => [l.querySelector('.estante-sigla')?.textContent, l.getAttribute('href')])).toEqual([
      ['SKC', '/colecoes?obra=SKC'],
      ['TESTE I', '/colecoes?obra=TESTE-I'],
      ['TESTEG', '/colecoes?obra=TESTEG'],
      ['TESTEN', '/colecoes?obra=TESTEN'],
    ])
    // sem a tabela das capas (o pacote de teste), a capa é a da primeira peça da obra
    await waitFor(() => expect(obras.getByRole('link', { name: /TESTE I/ }).querySelector('img')).not.toBeNull())
    // nem as abas de antes nem o painel SKC na primeira tela
    expect(screen.queryByRole('region', { name: 'Meus objetos' })).not.toBeInTheDocument()
  })

  it('a Estante não espera a lista de todos os capítulos: as obras saem das fichas, e a página abre já com a sigla', async () => {
    const lenta = vi.spyOn(consultas, 'grupos').mockReturnValue(new Promise(() => undefined))
    try {
      abrir()
      const obras = within(await screen.findByRole('navigation', { name: 'Obras' }))
      expect(obras.getAllByRole('link').map((l) => l.querySelector('.estante-sigla')?.textContent)).toEqual(['SKC', 'TESTE I', 'TESTEG', 'TESTEN'])
      cleanup()
      abrir('/colecoes?obra=TESTE-I')
      expect(await screen.findByRole('heading', { level: 1, name: 'TESTE I' })).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Capítulos de TESTE I' })).not.toBeInTheDocument()
    } finally {
      lenta.mockRestore()
    }
  })

  it('os dois ícones trocam a vista, e o endereço a guarda', async () => {
    abrir()
    await screen.findByRole('navigation', { name: 'Obras' })
    const vistas = within(screen.getByRole('group', { name: 'Como mostrar as obras' }))
    expect(vistas.getByRole('link', { name: 'Estante' })).toHaveAttribute('aria-current', 'page')
    expect(vistas.getByRole('link', { name: 'Períodos' })).toHaveAttribute('href', '#/colecoes?vista=periodos')
    cleanup()
    abrir('/colecoes?vista=periodos')
    const linhas = within(await screen.findByRole('navigation', { name: 'Obras por período' }))
    expect(screen.getByRole('link', { name: 'Períodos' })).toHaveAttribute('aria-current', 'page')
    // o nome da linha diz as contagens; o bloco é só o desenho delas
    const teste = await linhas.findByRole('link', { name: /^TESTE I, \d+ peças: / })
    expect(teste).toHaveAttribute('href', '/colecoes?obra=TESTE-I')
    expect(teste.querySelectorAll('.periodos-celula')).toHaveLength(10)
    expect(teste.querySelectorAll('.periodos-bloco').length).toBeGreaterThan(0)
  })

  it('a página da obra: o título publicado na língua dele, os grupos por período na ordem do livro, com as peças e o link', async () => {
    abrir('/colecoes?obra=TESTE-I')
    expect(await screen.findByRole('heading', { level: 1, name: 'TESTE I' })).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.obra-titulo')).toHaveAttribute('lang', 'de'))
    const g1 = await screen.findByRole('link', { name: /Animais de teste e figuras de prova/ })
    expect(g1).toHaveAttribute('href', '/grupo/GR-TESTE-I-01')
    expect(g1.querySelector('.obra-grupo-n')).toHaveTextContent(/^3 peças$/)
    const g2 = screen.getByRole('link', { name: /Selos de prova e padrões denteados/ })
    expect(g2).toHaveAttribute('href', '/grupo/GR-TESTE-I-02')
    expect(g1.compareDocumentPosition(g2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // decisão 81: o número do livro antes do título só no grupo com subcoleções; as subcoleções não viram linhas
    expect(g1.querySelector('.obra-grupo-nome')).toHaveTextContent(/^1\. Animais de teste e figuras de prova$/)
    expect(g2.querySelector('.obra-grupo-nome')).toHaveTextContent(/^Selos de prova e padrões denteados$/)
    expect(screen.queryByRole('link', { name: /Animais de prova|Figuras de prova e sinais/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Calcolítico (fase de teste)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Época de transição (fase de teste)' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Minhas coleções' })).not.toBeInTheDocument()
    // a obra de um volume só não tem o seletor de volumes
    expect(screen.queryByRole('navigation', { name: 'Volumes' })).not.toBeInTheDocument()
  })

  it('tocar num quadro abre a página da obra; o da SKC, os objetos, as publicações e as coleções do usuário', async () => {
    abrir()
    await userEvent.click(await screen.findByRole('link', { name: /TESTE I/ }))
    expect(await screen.findByRole('link', { name: /Animais de teste/ })).toBeInTheDocument()
    cleanup()
    abrir()
    await userEvent.click(await screen.findByRole('link', { name: /^SKC/ }))
    expect(screen.getByRole('heading', { level: 1, name: 'SKC' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Meus objetos' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Minhas coleções' })).toBeInTheDocument()
  })

  it('uma só região principal (<main>) com o título da tela', async () => {
    abrir()
    await screen.findByRole('navigation', { name: 'Obras' })
    const principal = screen.getByRole('main')
    expect(within(principal).getByRole('heading', { level: 1, name: 'Coleções' })).toBeInTheDocument()
    expect(within(principal).getByRole('navigation', { name: 'Obras' })).toBeInTheDocument()
  })

  it('uma obra que não está no pacote cai na Estante; a sigla sem o volume, no primeiro volume; a das publicações do usuário, na SKC', async () => {
    abrir('/colecoes?obra=NAO-HA')
    expect(await screen.findByRole('navigation', { name: 'Obras' })).toBeInTheDocument()
    cleanup()
    abrir('/colecoes?obra=TESTE')
    expect(await screen.findByRole('heading', { level: 1, name: 'TESTE I' })).toBeInTheDocument()
    cleanup()
    abrir('/colecoes?obra=KLEIN')
    expect(await screen.findByRole('heading', { level: 1, name: 'SKC' })).toBeInTheDocument()
  })

  it('enquanto carrega, só o título: nem a Estante com um quadro só nem a página da obra', async () => {
    usarMotor({ abrir: () => new Promise(() => {}), reabrir: async () => ({ estado: 'sem-pacote' }), executar: async () => [] })
    try {
      for (const url of ['/colecoes', '/colecoes?obra=TESTE-I']) {
        abrir(url)
        expect(screen.getByRole('heading', { level: 1, name: 'Coleções' })).toBeInTheDocument()
        expect(screen.queryByRole('navigation', { name: 'Obras' })).not.toBeInTheDocument()
        expect(screen.queryByRole('region', { name: 'Meus objetos' })).not.toBeInTheDocument()
        cleanup()
      }
    } finally {
      usarMotor(await bancoDeTeste())
    }
  })

  it('no celular, a página da obra tem Voltar às coleções, a lupa e uma imagem de cada grupo', async () => {
    abrir('/colecoes?obra=TESTE-I')
    await screen.findByRole('link', { name: /Animais de teste/ })
    expect(screen.getByRole('link', { name: 'Voltar às coleções' })).toHaveAttribute('href', '#/colecoes')
    expect(screen.getByRole('link', { name: 'Buscar' })).toHaveAttribute('href', '#/busca')
    await waitFor(() => expect(document.querySelectorAll('.obra-grupo-capa img').length).toBeGreaterThan(0))
  })

  it('no computador não repete o topo do celular: «‹ Coleções» em cima do desenho da obra', async () => {
    instalarMatchMedia(1280)
    abrir('/colecoes?obra=TESTE-I')
    await screen.findByRole('link', { name: /Animais de teste/ })
    expect(screen.queryByRole('link', { name: 'Voltar às coleções' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Coleções' })).toHaveAttribute('href', '/colecoes')
    await waitFor(() => expect(document.querySelectorAll('.obra-grupo-capa img').length).toBeGreaterThan(0))
  })

  describe.each([
    ['celular', 375],
    ['computador', 1280],
  ] as const)('«Ler o livro» na página de cada obra, sem «Continuar» (pedido do usuário de 18/12/2026) (%s)', (_, largura) => {
    beforeEach(() => instalarMatchMedia(largura))
    afterEach(() => {
      localStorage.clear()
      esquecerPreferenciasDaMemoria()
    })

    it('«Ler o livro» abre o 1º passo do volume', async () => {
      abrir('/colecoes?obra=TESTE-I')
      expect(await screen.findByRole('link', { name: 'Ler o livro' })).toHaveAttribute('href', '/ler/TESTE/trecho/PA-TESTE-I.S.3-txt-1')
      expect(screen.queryByRole('link', { name: /^Continuar/ })).not.toBeInTheDocument()
    })

    it('com uma posição guardada, a primeira tela da obra continua sem «Continuar»', async () => {
      gravarPosicao('TESTE', '/ler/TESTE/entrada/2')
      abrir('/colecoes?obra=TESTE-I')
      expect(await screen.findByRole('link', { name: 'Ler o livro' })).toHaveAttribute('href', '/ler/TESTE/trecho/PA-TESTE-I.S.3-txt-1')
      expect(screen.queryByRole('link', { name: /^Continuar/ })).not.toBeInTheDocument()
    })

    it('a página do livro em parágrafos (TESTEG) também tem «Ler o livro», que abre o primeiro §', async () => {
      gravarPosicao('TESTEG', '/ler/TESTEG/trecho/PA-TESTEG-§2-txt-1')
      abrir('/colecoes?obra=TESTEG')
      await screen.findByRole('link', { name: /Época de teste e imagens de prova/ })
      expect((await screen.findByRole('link', { name: 'Ler o livro' })).getAttribute('href')).toMatch(/TESTEG/)
      expect(screen.queryByRole('link', { name: /^Continuar/ })).not.toBeInTheDocument()
    })
  })

  it('sem o banco no aparelho avisa e leva a preparar', async () => {
    usarMotor({ abrir: async () => ({ estado: 'sem-pacote' }), reabrir: async () => ({ estado: 'sem-pacote' }), executar: async () => [] })
    try {
      abrir('/colecoes?obra=TESTE-I')
      expect(await screen.findByRole('alert')).toHaveTextContent('O banco ainda não está no aparelho.')
      expect(screen.getByRole('link', { name: 'Preparar o banco' })).toHaveAttribute('href', '/preparando')
    } finally {
      usarMotor(await bancoDeTeste())
    }
  })
})

describe('Coleções: a capa escolhida e os volumes (banco mudado no teste)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar('CREATE TABLE main.capa_da_obra (obra TEXT PRIMARY KEY, item_id TEXT NOT NULL, imagem TEXT NOT NULL)')
    await executar("INSERT INTO main.capa_da_obra VALUES ('TESTE-I', 'TESTE-0001', 'imagens/CAPAS/TESTE-I/thumb-1.webp')")
    await executar("CREATE TEMP TABLE v2 AS SELECT * FROM pub_TESTE.volume WHERE volume = 'I'")
    await executar("UPDATE temp.v2 SET volume = 'II', ordinal = 2, label = 'TESTE II'")
    await executar('INSERT INTO pub_TESTE.volume SELECT * FROM temp.v2')
    await executar("UPDATE pub_TESTE.author_group SET volume = 'II' WHERE id = 'GR-TESTE-I-02'")
  })
  afterAll(() => usarMotor(null))

  it('a capa da tabela do pacote aparece na Estante e na página da obra', async () => {
    abrir()
    await waitFor(() => expect(screen.getByRole('link', { name: /^TESTE / }).querySelector('img')).toHaveAttribute('src', 'blob:imagens/CAPAS/TESTE-I/thumb-1.webp'))
    cleanup()
    abrir('/colecoes?obra=TESTE-I')
    await waitFor(() => expect(document.querySelector('.obra-capa img')).toHaveAttribute('src', 'blob:imagens/CAPAS/TESTE-I/thumb-1.webp'))
  })

  it('o livro de dois volumes: um quadro só nas duas vistas (pedido de 23/12/2026, 22:03); na página dele, o seletor I | II', async () => {
    abrir('/colecoes?vista=periodos')
    const linhas = within(await screen.findByRole('navigation', { name: 'Obras por período' }))
    expect(linhas.getAllByRole('link', { name: /^TESTE[ ,]/ })).toHaveLength(1)
    cleanup()
    abrir()
    const obras = within(await screen.findByRole('navigation', { name: 'Obras' }))
    expect(obras.getAllByRole('link').map((l) => l.querySelector('.estante-sigla')?.textContent)).toEqual(['SKC', 'TESTE', 'TESTEG', 'TESTEN'])
    await userEvent.click(obras.getByRole('link', { name: /^TESTE / }))
    // o nome da obra sem o volume, que está no seletor com o ano dele (aprovado em 25/12/2026, 20:23)
    expect(await screen.findByRole('heading', { level: 1, name: 'TESTE' })).toBeInTheDocument()
    const volumes = within(await screen.findByRole('navigation', { name: 'Volumes' }))
    expect(volumes.getAllByRole('link').map((v) => v.querySelector('span')!.textContent)).toEqual(['I', 'II'])
    expect(volumes.getAllByRole('link').every((v) => /^\d{4}$/.test(v.querySelector('.obra-volume-ano')?.textContent ?? ''))).toBe(true)
    expect(volumes.getByRole('link', { name: 'TESTE I' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(volumes.getByRole('link', { name: 'TESTE II' }))
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Volumes' })).getByRole('link', { name: 'TESTE II' })).toHaveAttribute('aria-current', 'page'))
    expect(await screen.findByRole('link', { name: /Selos de prova/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Animais de teste/ })).not.toBeInTheDocument()
  })
})

describe('A página de um volume só de texto (Leith 2020)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("CREATE TEMP TABLE v3 AS SELECT * FROM pub_TESTE.volume WHERE volume = 'I'")
    await executar("UPDATE temp.v3 SET volume = 'III', ordinal = 3, label = 'TESTE III'")
    await executar('INSERT INTO pub_TESTE.volume SELECT * FROM temp.v3')
    await executar("UPDATE pub_TESTE.author_group SET volume = 'III' WHERE id = 'GR-TESTE-I-02'")
    await executar("DELETE FROM pub_TESTE.author_group_item WHERE group_id = 'GR-TESTE-I-02'")
  })
  afterAll(() => usarMotor(null))

  it('sem peça nem capa, não há a caixa vazia: o nome começa na margem', async () => {
    abrir('/colecoes?obra=TESTE-III')
    await waitFor(() => expect(document.querySelector('.obra-cabeca h1')).toBeInTheDocument())
    expect(document.querySelector('.obra-capa')).toBeNull()
    expect(document.querySelector('.obra-cabeca')).toHaveClass('obra-sem-capa')
  })
})
