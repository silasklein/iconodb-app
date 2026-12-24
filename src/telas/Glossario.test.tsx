import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { verbetes } from '../banco/consultas'
import { irPara, renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

const linhas = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('a.lista-linha'))
const linha = (id: string) => linhas().find((a) => a.getAttribute('href')?.startsWith(`/verbete/${id}`))!
const nomes = () => linhas().map((a) => a.querySelector('.glossario-pt')?.textContent)

describe('Glossário (celular)', () => {
  it('lista os verbetes em ordem alfabética, por letra, com o link, o alemão e a contagem de objetos', async () => {
    renderizarRota('/glossario?ver=az')
    expect(screen.getByRole('heading', { level: 1, name: 'Glossário' })).toBeInTheDocument()
    await screen.findAllByRole('link', { name: /leão-de-teste/ })
    expect(linhas()).toHaveLength(10)
    expect(nomes()).toEqual((await verbetes()).map((v) => v.pt))
    const leao = linha('GL-900001')
    expect(leao).toHaveAttribute('href', '/verbete/GL-900001?ver=az')
    expect(within(leao).getByText('Testlöwe')).toBeInTheDocument()
    // a contagem chega depois da lista
    expect(await within(leao).findByText('2')).toBeInTheDocument()
    // um cabeçalho por letra, em ordem
    const letras = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(letras).toEqual([...letras].sort((a, b) => a.localeCompare(b, 'pt')))
    expect(letras).toContain('L')
  })

  it('resume o total e quantos estão aprovados', async () => {
    renderizarRota('/glossario?ver=az')
    const aprovados = (await verbetes()).filter((v) => v.status === 'approved').length
    // 10: com o GL-900010, publicado da camada do usuário (Tarefa 16)
    expect(await screen.findByText(`10 verbetes · ${aprovados} aprovados`)).toBeInTheDocument()
  })

  it('as abas são só por tipo (Todos, Conceitos, Nomes, Técnicos), sem aba de estado', async () => {
    renderizarRota('/glossario?ver=az')
    const abas = screen.getByRole('navigation', { name: 'Tipos' })
    expect(within(abas).getAllByRole('link').map((a) => a.textContent)).toEqual(['Todos', 'Conceitos', 'Nomes', 'Técnicos'])
    expect(within(abas).getByRole('link', { name: 'Todos' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(within(abas).getByRole('link', { name: 'Nomes' }))
    await waitFor(() => expect(nomes()).toEqual(['Maḥteṣ Teste', 'Tell Probe Teste']))
    expect(within(abas).getByRole('link', { name: 'Nomes' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(within(abas).getByRole('link', { name: 'Técnicos' }))
    await waitFor(() => expect(nomes()).toEqual(['gravação de teste']))
    await userEvent.click(within(abas).getByRole('link', { name: 'Conceitos' }))
    await waitFor(() => expect(linhas()).toHaveLength(7)) // com o GL-900010 (Tarefa 16)
  })

  it('o tipo vem do endereço (?tipo=nomes)', async () => {
    renderizarRota('/glossario?ver=az&tipo=nomes')
    await waitFor(() => expect(linhas()).toHaveLength(2))
  })

  it('"a revisar" fica no ícone de filtro (liga e desliga) e mostra a etiqueta do filtro', async () => {
    renderizarRota('/glossario?ver=az')
    const filtro = await screen.findByRole('button', { name: /Filtrar verbetes por estado/ })
    expect(filtro).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('link', { name: 'A revisar' })).not.toBeInTheDocument()
    const proposta = (await verbetes()).filter((v) => v.status === 'proposed')
    await userEvent.click(filtro)
    await waitFor(() => expect(linhas()).toHaveLength(proposta.length))
    expect(nomes()).toEqual(proposta.map((v) => v.pt))
    expect(filtro).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Tirar o filtro Estado: a revisar' })).toBeInTheDocument()
    expect(screen.getByText(`${proposta.length} a revisar · de 10 verbetes`)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    await waitFor(() => expect(linhas()).toHaveLength(10))
    expect(screen.getByRole('button', { name: /Filtrar verbetes por estado/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('a marca ✓ aparece só nos aprovados', async () => {
    renderizarRota('/glossario?ver=az')
    await screen.findAllByRole('link', { name: /leão-de-teste/ })
    const todos = await verbetes()
    expect(screen.getAllByRole('img', { name: 'aprovado' })).toHaveLength(todos.filter((v) => v.status === 'approved').length)
    expect(within(linha('GL-900001')).getByRole('img', { name: 'aprovado' })).toBeInTheDocument()
    expect(within(linha('GL-900002')).queryByRole('img', { name: 'aprovado' })).not.toBeInTheDocument()
  })

  it('o filtro de texto usa a dobra do pacote: "mahtes" acha "Maḥteṣ", "testlowe" acha "Testlöwe"; sem acerto, avisa', async () => {
    renderizarRota('/glossario?ver=az')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar no glossário' })
    await userEvent.type(campo, 'mahtes')
    await waitFor(() => expect(nomes()).toEqual(['Maḥteṣ Teste']))
    await userEvent.clear(campo)
    await userEvent.type(campo, 'TESTLOWE')
    await waitFor(() => expect(nomes()).toEqual(['filhote de leão-de-teste', 'leão-de-teste']))
    await userEvent.clear(campo)
    await userEvent.type(campo, 'test lion')
    await waitFor(() => expect(nomes()).toEqual(['filhote de leão-de-teste', 'leão-de-teste']))
    await userEvent.clear(campo)
    await userEvent.type(campo, 'zzzz')
    expect(await screen.findByText('Nenhum verbete encontrado.')).toBeInTheDocument()
    await userEvent.clear(campo)
    await waitFor(() => expect(linhas()).toHaveLength(10))
  })

  it('uma linha leva ao verbete, que no celular ocupa a tela (sem a lista) e volta ao glossário', async () => {
    renderizarRota('/glossario?ver=az&tipo=nomes')
    await userEvent.click(await screen.findByRole('link', { name: /Tell Probe Teste/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Tell Probe Teste' })).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao glossário' })).toHaveAttribute('href', '#/glossario?tipo=nomes&ver=az')
  })

  it('sem pacote no aparelho mostra o aviso, não uma lista vazia', async () => {
    // O motor responde "sem pacote", como o worker antes da primeira sincronização completa.
    usarMotor({ abrir: async () => ({ estado: 'sem-pacote' }), reabrir: async () => ({ estado: 'sem-pacote' }), executar: async () => [] })
    try {
      renderizarRota('/glossario?ver=az')
      expect(await screen.findByRole('alert')).toHaveTextContent('O banco ainda não está no aparelho.')
      expect(linhas()).toHaveLength(0)
    } finally {
      usarMotor(await bancoDeTeste())
    }
  })
})

describe('Glossário (computador): lista e detalhe na mesma tela', () => {
  beforeEach(() => instalarMatchMedia(1280))

  it('em /glossario o detalhe pede para escolher um verbete', async () => {
    renderizarRota('/glossario?ver=az')
    await screen.findAllByRole('link', { name: /leão-de-teste/ })
    expect(screen.getByRole('heading', { level: 1, name: 'Glossário' })).toBeInTheDocument()
    expect(screen.getByText('Escolha um verbete na lista.')).toBeInTheDocument()
  })

  it('em /verbete/:id a lista fica à esquerda com o verbete marcado e o detalhe à direita', async () => {
    renderizarRota('/verbete/GL-900001?ver=az')
    expect(await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Glossário' })).toBeInTheDocument()
    expect(linhas()).toHaveLength(10)
    const atual = linha('GL-900001')
    expect(atual).toHaveAttribute('aria-current', 'page')
    expect(linha('GL-900002')).not.toHaveAttribute('aria-current')
  })

  it('escolher outro verbete troca o detalhe sem remontar a lista: o texto do filtro e a rolagem ficam', async () => {
    renderizarRota('/glossario?ver=az')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar no glossário' })
    const lista = document.querySelector('.lista-rolagem') as HTMLElement
    await userEvent.type(campo, 'test')
    await waitFor(() => expect(linhas().length).toBeGreaterThan(1))
    lista.scrollTop = 37
    await userEvent.click(linha('GL-900009'))
    expect(await screen.findByRole('heading', { level: 2, name: 'selo de teste' })).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Buscar no glossário' })).toBe(campo)
    expect(campo).toHaveValue('test')
    expect(document.querySelector('.lista-rolagem')).toBe(lista)
    expect(lista.scrollTop).toBe(37)
    await userEvent.click(linha('GL-900001'))
    expect(await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })).toBeInTheDocument()
    expect(document.querySelector('.lista-rolagem')).toBe(lista)
    expect(screen.getByTestId('endereco')).toHaveTextContent('/verbete/GL-900001')
  })

  it('o tipo escolhido segue nos links (a lista não muda ao abrir um verbete)', async () => {
    renderizarRota('/glossario?ver=az&tipo=nomes')
    await userEvent.click(await screen.findByRole('link', { name: /Tell Probe Teste/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Tell Probe Teste' })).toBeInTheDocument()
    expect(screen.getByTestId('endereco')).toHaveTextContent('/verbete/GL-900005?tipo=nomes')
    expect(linhas()).toHaveLength(2)
  })
})

describe('Glossário: filtro de texto no endereço (?filtro=)', () => {
  it('o endereço traz o texto para o campo e para a lista', async () => {
    renderizarRota('/glossario?ver=az&filtro=mahtes')
    expect(await screen.findByRole('searchbox', { name: 'Buscar no glossário' })).toHaveValue('mahtes')
    await waitFor(() => expect(nomes()).toEqual(['Maḥteṣ Teste']))
  })

  it('digitar grava ?filtro= (com replace) e limpar o tira', async () => {
    renderizarRota('/glossario?ver=az&tipo=nomes')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar no glossário' })
    await userEvent.type(campo, 'tell')
    await waitFor(() => expect(screen.getByTestId('endereco')).toHaveTextContent('/glossario?ver=az&tipo=nomes&filtro=tell'))
    await userEvent.clear(campo)
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/glossario?ver=az&tipo=nomes'))
  })

  it('"Limpar filtros" tira o tipo, o estado e o texto do endereço de uma vez', async () => {
    renderizarRota('/glossario?ver=az&tipo=conceitos&revisar=1&filtro=prova')
    await screen.findByRole('button', { name: 'Limpar filtros' })
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/glossario?ver=az'))
    expect(screen.getByRole('searchbox', { name: 'Buscar no glossário' })).toHaveValue('')
  })

  it('celular: abrir um verbete e voltar devolve o texto e a lista filtrada', async () => {
    renderizarRota('/glossario?ver=az')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar no glossário' }), 'leao')
    await waitFor(() => expect(screen.getByTestId('endereco')).toHaveTextContent('?ver=az&filtro=leao'))
    await waitFor(() => expect(linhas().length).toBeLessThan(9))
    const antes = nomes()
    await userEvent.click(linha('GL-900001'))
    expect(await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })).toBeInTheDocument()
    act(() => irPara(-1))
    expect(await screen.findByRole('searchbox', { name: 'Buscar no glossário' })).toHaveValue('leao')
    await waitFor(() => expect(nomes()).toEqual(antes))
  })

  it('computador: o texto fica no endereço ao escolher um verbete e volta no Voltar', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/glossario?ver=az')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar no glossário' }), 'leao')
    await waitFor(() => expect(linhas().length).toBeLessThan(9))
    await userEvent.click(linha('GL-900001'))
    await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })
    await waitFor(() => expect(screen.getByTestId('endereco').textContent).toBe('/verbete/GL-900001?ver=az&filtro=leao'))
    act(() => irPara(-1))
    await screen.findByText('Escolha um verbete na lista.')
    expect(screen.getByRole('searchbox', { name: 'Buscar no glossário' })).toHaveValue('leao')
  })
})

describe('Glossário (computador): a seleção', () => {
  beforeEach(() => instalarMatchMedia(1280))

  it('o painel de detalhe volta ao topo ao escolher outro verbete', async () => {
    renderizarRota('/verbete/GL-900001?ver=az')
    await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })
    const painel = document.querySelector('.lista-principal') as HTMLElement
    painel.scrollTop = 120
    await userEvent.click(linha('GL-900009'))
    await screen.findByRole('heading', { level: 2, name: 'selo de teste' })
    expect(painel.scrollTop).toBe(0)
  })

  it('o título do verbete escolhido é anunciado numa região educada', async () => {
    renderizarRota('/glossario?ver=az')
    await screen.findAllByRole('link', { name: /leão-de-teste/ })
    const anuncio = document.querySelector('[data-anuncio]') as HTMLElement
    expect(anuncio).toHaveAttribute('aria-live', 'polite')
    expect(anuncio).toHaveTextContent('')
    await userEvent.click(linha('GL-900009'))
    await waitFor(() => expect(anuncio).toHaveTextContent('selo de teste'))
  })

  it('o detalhe anterior fica na tela até o novo chegar (sem piscar)', async () => {
    const real = await bancoDeTeste()
    let solta: () => void = () => {}
    let segura = false
    const porta = new Promise<void>((r) => (solta = r))
    usarMotor({
      abrir: () => real.abrir(),
      reabrir: () => real.reabrir(),
      executar: async (sql, p) => {
        if (segura && sql.includes('LEFT JOIN main.glossary_entry pai')) await porta
        return real.executar(sql, p)
      },
    })
    renderizarRota('/verbete/GL-900001?ver=az')
    await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })
    segura = true
    await userEvent.click(linha('GL-900009'))
    expect(linha('GL-900009')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 2, name: 'leão-de-teste' })).toBeInTheDocument()
    solta()
    expect(await screen.findByRole('heading', { level: 2, name: 'selo de teste' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'leão-de-teste' })).not.toBeInTheDocument()
    usarMotor(await bancoDeTeste())
  })
})

describe('Glossário: contagens com unidade para o leitor de tela', () => {
  it('cada linha diz "n objetos" (o número visível fica como está)', async () => {
    renderizarRota('/glossario?ver=az')
    await screen.findAllByRole('link', { name: /leão-de-teste/ })
    const l = linha('GL-900001')
    await waitFor(() => expect(l).toHaveTextContent('2 objetos'))
    expect(within(l).getByText('2')).toBeInTheDocument()
    expect(linha('GL-900008')).toHaveTextContent('1 objeto')
    expect(linha('GL-900008')).not.toHaveTextContent('1 objetos')
    for (const a of linhas()) expect(a.querySelector('.lista-n .so-leitor')).not.toBeNull()
  })
})
