import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { grupos, imagensDosObjetos, numerosDosItens } from '../banco/consultas'
import { urlImagem } from '../pacote/imagens'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerCapas } from '../imagens-usuario/capa'
import { registrar } from '../usuario/estado'
import { definirSync, zerarSync } from '../../tests/suporte/syncSimulada'
import { Inicio } from './Inicio'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

function Onde() {
  const { pathname, search } = useLocation()
  return <p data-testid="onde">{pathname + search}</p>
}

function abrir() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Início', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))
  afterEach(() => instalarMatchMedia(375))

  it('mostra o logo 38 x 22, o título e as contagens do pacote', async () => {
    abrir()
    const logo = screen.getByRole('img', { name: 'Logo SKC' })
    expect(logo).toHaveAttribute('width', '38')
    expect(logo).toHaveAttribute('height', '22')
    expect(screen.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeInTheDocument()
    const contagens = screen.getByRole('group', { name: 'O que há no banco' })
    await waitFor(() => expect(within(contagens).getByText('Objetos').nextElementSibling).toHaveTextContent('14')) // pacote 11: com as figuras F200001 e F200002; pacote 12: com as 6 peças do TESTEN (a Abb. 1 não é peça)
    expect(within(contagens).getByText('Hipóteses').nextElementSibling).toHaveTextContent('19') // com as 6 dos §§ do TESTEG (HY-900206, Tarefa 5b) e as 4 da seção do TESTEN (n8)
    expect(within(contagens).getByText('Verbetes').nextElementSibling).toHaveTextContent('10') // com o GL-900010 (Tarefa 16)
  })

  it('na abertura seguinte as contagens guardadas aparecem já, e as do banco valem sobre elas', async () => {
    localStorage.setItem('iconodb:contagens', JSON.stringify({ objetos: 7, hipoteses: 8, verbetes: 9 }))
    abrir()
    const contagens = screen.getByRole('group', { name: 'O que há no banco' })
    expect(within(contagens).getByText('Objetos').nextElementSibling).toHaveTextContent('7')
    await waitFor(() => expect(within(contagens).getByText('Objetos').nextElementSibling).toHaveTextContent('14'))
    expect(JSON.parse(localStorage.getItem('iconodb:contagens')!)).toMatchObject({ objetos: 14 })
  })

  it('um valor guardado estragado não aparece: o traço até o banco responder', async () => {
    localStorage.setItem('iconodb:contagens', '{"objetos":"muitos"}')
    abrir()
    const contagens = screen.getByRole('group', { name: 'O que há no banco' })
    expect(within(contagens).getByText('Objetos').nextElementSibling).toHaveTextContent('—')
    await waitFor(() => expect(within(contagens).getByText('Objetos').nextElementSibling).toHaveTextContent('14'))
  })

  it('o resumo diz o alcance do catálogo (texto do usuário, 16/11)', () => {
    abrir()
    expect(document.querySelector('.inicio-resumo')).toHaveTextContent(
      /^Do Natufiano ao Período Persa\. Catálogo pessoal de iconografia do Levante Meridional antigo\.$/,
    )
  })

  it('tem o campo de busca com nome visível "Buscar" e o placeholder genérico', () => {
    abrir()
    const campo = screen.getByRole('combobox', { name: 'Buscar' })
    expect(campo).toHaveAttribute('placeholder', 'termo, sítio ou número…')
    expect(screen.getByText('Buscar', { selector: 'label' })).toBeVisible()
  })

  it('Enter leva à Busca com o que foi digitado', async () => {
    abrir()
    await userEvent.type(screen.getByRole('combobox', { name: 'Buscar' }), 'leão{Enter}')
    expect(screen.getByTestId('onde')).toHaveTextContent('/busca?q=le%C3%A3o')
  })

  it('o ícone do campo leva aos filtros: no celular, à lista; no computador, à Busca', async () => {
    abrir()
    await userEvent.type(screen.getByRole('combobox', { name: 'Buscar' }), 'íbex')
    await userEvent.click(screen.getByRole('button', { name: 'Filtrar os objetos' }))
    expect(screen.getByTestId('onde')).toHaveTextContent('/busca?q=%C3%ADbex&filtrar=lista')
  })

  it('oferece as entradas Coleções, Glossário, Sítios, Bibliografia, Bíblia e Notas, cada uma com o seu ícone', () => {
    abrir()
    const nav = screen.getByRole('navigation', { name: 'Entradas' })
    const esperado: [string, string][] = [
      ['Coleções', '/colecoes'],
      ['Glossário', '/glossario'],
      ['Sítios', '/sitios'],
      ['Bibliografia', '/bibliografia'],
      ['Bíblia', '/biblia'],
      ['Notas', '/notas'],
    ]
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(esperado.map(([nome]) => nome))
    for (const [nome, href] of esperado) expect(within(nav).getByRole('link', { name: nome })).toHaveAttribute('href', href)
    for (const a of within(nav).getAllByRole('link')) expect(a.querySelectorAll('svg')).toHaveLength(1)
  })

  it('a imagem decorativa é a capa de um grupo do pacote, sorteada entre os desenhos de traço de peças', async () => {
    const sorteio = vi.spyOn(Math, 'random').mockReturnValue(0.999)
    try {
      abrir()
      const todas = (await grupos()).flatMap((g) => (g.capa && g.capa.peca && g.capa.display_mode === 'traco' ? [g.capa] : []))
      // toda capa de peça sabe a peça, também a dos sítios da CSSL (19/12/2026: a capa da CSSL não levava a lugar nenhum)
      expect(todas.every((c) => !!c.item)).toBe(true)
      const capas = todas.filter((c) => c.item)
      expect(capas.length).toBeGreaterThan(0)
      const ultima = capas[capas.length - 1]!
      const imagem = await waitFor(() => {
        const el = document.querySelector('.inicio-capa img')
        expect(el).not.toBeNull()
        return el!
      })
      expect(imagem).toHaveAttribute('src', `blob:${ultima.miniatura}`)
      expect(imagem).toHaveAttribute('alt', '')
      expect(urlImagem).toHaveBeenCalledWith(ultima.miniatura)
      // um clique na capa abre a peça que ela mostra (pedido do usuário de 19/12/2026)
      expect(ultima.item).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Abrir a peça da imagem' })).toHaveAttribute('href', `/item/${encodeURIComponent(ultima.item!)}`)
    } finally {
      sorteio.mockRestore()
    }
  })

  // pedidos do usuário, 25/12 e 31/12/2026: a capa do Início é a primeira imagem da página da peça
  it('a peça que o usuário fez abrir numa foto (a ordem, ou o desenho removido): sai outra peça; de volta ao desenho, ela', async () => {
    const capas = (await grupos()).flatMap((g) => (g.capa && g.capa.peca && g.capa.display_mode === 'traco' && g.capa.item ? [g.capa] : []))
    const numeros = await numerosDosItens(capas.map((c) => c.item!))
    const da = (item: string) => numeros.get(item)!
    const ultima = capas[capas.length - 1]!
    const outra = capas.find((c) => da(c.item!) !== da(ultima.item!))!
    const src = () => document.querySelector('.inicio-capa img')?.getAttribute('src')
    const sorteio = vi.spyOn(Math, 'random').mockReturnValue(0.999)
    try {
      const desenhos = (await imagensDosObjetos([da(ultima.item!)])).get(da(ultima.item!))!.filter((i) => i.display_mode === 'traco').map((i) => i.id)
      await registrar('ordem', da(ultima.item!), 'criar', { ocultas: desenhos })
      const tela = abrir()
      await waitFor(() => expect(src()).toBeTruthy())
      expect(src()).not.toBe(`blob:${ultima.miniatura}`)
      tela.unmount()
      await registrar('ordem', da(ultima.item!), 'alterar', { ocultas: [] })
      const outraVez = abrir()
      await waitFor(() => expect(src()).toBe(`blob:${ultima.miniatura}`))
      expect(screen.getByRole('link', { name: 'Abrir a peça da imagem' })).toHaveAttribute('href', `/item/${encodeURIComponent(ultima.item!)}`)
      outraVez.unmount()
      // uma foto em primeiro lugar: o Início só mostra desenhos (18/12/2026), e a peça fica fora do sorteio
      const comFoto = capas.find((c) => c.miniatura === 'imagens/TESTE/TESTE-0001/thumb-1.webp')!
      await registrar('ordem', da(comFoto.item!), 'criar', { imagens: ['IMG-TESTE-0001-2'] })
      for (const x of [0, 0.25, 0.5, 0.75, 0.999]) {
        sorteio.mockReturnValue(x)
        const t = abrir()
        await waitFor(() => expect(src()).toBeTruthy())
        expect(src()).not.toMatch(/TESTE-0001\//)
        t.unmount()
      }
      await registrar('ordem', da(comFoto.item!), 'excluir')
      expect(outra).toBeTruthy()
    } finally {
      sorteio.mockRestore()
      await registrar('ordem', da(ultima.item!), 'excluir')
      esquecerCapas()
    }
  })

  it('sem a imagem no aparelho e sem internet, não desenha nada no lugar (nem imagem quebrada)', async () => {
    vi.mocked(urlImagem).mockResolvedValueOnce(null)
    abrir()
    await screen.findByRole('heading', { level: 1 })
    await new Promise((r) => setTimeout(r, 20))
    expect(document.querySelector('.inicio-capa img')).toBeNull()
  })

  describe('celular', () => {
    it('tem a lupa, o menu e, tudo sincronizado, nenhum indicador de sincronização', () => {
      zerarSync()
      abrir()
      expect(screen.getByRole('button', { name: 'Buscar' })).toHaveAttribute('aria-keyshortcuts', '/')
      expect(screen.getByRole('button', { name: 'Abrir o menu' })).toBeInTheDocument()
      expect(screen.queryByLabelText(/sincroniz/i)).not.toBeInTheDocument()
    })

    it('com algo por enviar, o indicador (com o ponto) aparece antes da lupa e abre o menu', async () => {
      zerarSync()
      definirSync({ porEnviar: 3 })
      abrir()
      const indicador = screen.getByRole('button', { name: '3 alterações por enviar — abrir sincronização' })
      expect(indicador.querySelector('[data-marca="ponto"]')).not.toBeNull()
      expect(indicador.nextElementSibling).toBe(screen.getByRole('button', { name: 'Buscar' }))
      await userEvent.click(indicador)
      expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
      expect(indicador).toHaveAttribute('aria-expanded', 'true')
      zerarSync()
    })

    it('a lupa leva o foco ao campo', async () => {
      abrir()
      await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
      expect(screen.getByRole('combobox', { name: 'Buscar' })).toHaveFocus()
    })

    it('o menu abre como folha, Esc fecha e o foco volta ao botão', async () => {
      abrir()
      const botao = screen.getByRole('button', { name: 'Abrir o menu' })
      await userEvent.click(botao)
      expect(botao).toHaveAttribute('aria-expanded', 'true')
      const folha = screen.getByRole('dialog', { name: 'Menu' })
      expect(folha).toHaveClass('menu-folha')
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
      expect(botao).toHaveFocus()
    })
  })

  describe('computador', () => {
    it('não repete o logo, a lupa e o menu (a barra superior os traz) e tem o campo grande', () => {
      instalarMatchMedia(1280)
      abrir()
      act(() => definirSync({ porEnviar: 3 }))
      expect(screen.queryByRole('button', { name: 'Abrir o menu' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/por enviar/)).not.toBeInTheDocument()
      act(() => zerarSync())
      expect(screen.queryByRole('img', { name: 'Logo SKC' })).not.toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Buscar' })).toBeInTheDocument()
      expect(document.querySelector('.campo-busca-inicio')).not.toBeNull()
      expect(screen.getByRole('heading', { level: 1, name: 'Iconografia do Levante antigo' })).toBeInTheDocument()
    })
  })
})
