import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { linhasDaFila } from '../banco/consultas'
import { linhasDeTeste } from '../../tests/suporte/filaDeTeste'
import { definirSync, modulo as sync, zerarSync } from '../../tests/suporte/syncSimulada'
import { Menu } from './Menu'

vi.mock('../banco/consultas', () => ({ linhasDaFila: vi.fn(), verbetesAReverNoPacote: vi.fn(async () => []), citacoesNaoResolvidasNoPacote: vi.fn(async () => []), elementosSemRegiaoNoPacote: vi.fn(async () => []), traducoesNaoRevisadasNoPacote: vi.fn(async () => []), lugaresDosCasos: vi.fn(async () => new Map()), sitios: vi.fn(), redirecionamentos: vi.fn(async () => []), partesDoPacote: vi.fn(async () => []), grafiasDoPacote: vi.fn(async () => []), paresSugeridos: vi.fn(async () => []) }))
vi.mock('../pacote/local', () => ({ lerEstado: vi.fn(async () => ({ schema: 5 })) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

function abrir(props: Partial<React.ComponentProps<typeof Menu>> = {}) {
  const aoFechar = vi.fn()
  const gatilho = document.createElement('button')
  document.body.append(gatilho)
  const r = render(
    <MemoryRouter>
      <Menu variante="folha" aoFechar={aoFechar} gatilho={gatilho} {...props} />
    </MemoryRouter>,
  )
  return { aoFechar, gatilho, ...r }
}

describe('Menu', () => {
  beforeEach(() => {
    vi.mocked(linhasDaFila).mockResolvedValue(linhasDeTeste(4248))
  })

  it('é um diálogo modal "Menu"; em cima, as seis seções com o ícone e o nome (navegação A, 22/12/2026), e a Revisão diz quantas pendências há', async () => {
    abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Menu' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    const secoes = [...dialogo.querySelectorAll<HTMLAnchorElement>('.menu-secao')]
    expect(secoes.map((s) => [s.textContent, s.getAttribute('href'), s.querySelectorAll('svg').length])).toEqual([
      ['Coleções', '/colecoes', 1],
      ['Glossário', '/glossario', 1],
      ['Sítios', '/sitios', 1],
      ['Bibliografia', '/bibliografia', 1],
      ['Bíblia', '/biblia', 1],
      ['Revisão', '/revisao', 1],
    ])
    expect(await within(dialogo).findByRole('link', { name: 'Revisão, 4.248 pendências' })).toHaveAttribute('href', '/revisao')
    expect(dialogo.querySelector('.menu-secao-ponto')).not.toBeNull()
  })

  it('a seção da tela de agora fica marcada', () => {
    render(
      <MemoryRouter initialEntries={['/verbete/GL-900001']}>
        <Menu variante="folha" aoFechar={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Glossário' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Coleções' })).not.toHaveAttribute('aria-current')
  })

  it('embaixo, as outras entradas, na ordem, cada uma com o seu ícone; nada que não funcione', () => {
    abrir()
    const linhas = [...screen.getByRole('navigation', { name: 'Menu' }).querySelectorAll<HTMLAnchorElement>('.menu-item')]
    expect(linhas.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Novo objetoSKC', '/objeto/novo'],
      ['Comparar0/4', '/comparar'],
      ['Minhas notas', '/notas'],
      ['Cópias e exportação', '/copias'],
      ['Excluídos', '/excluidos'],
      ['Legenda dos ícones', '/atalhos'],
    ])
    for (const l of linhas) expect(l.querySelectorAll('svg')).toHaveLength(1)
    expect(screen.queryByText('Ajustes')).toBeNull()
  })

  describe('a seção Sincronização (Menu.dc.html)', () => {
    beforeEach(() => zerarSync())

    it('o link "Sincronização" com "Detalhes" leva à tela; o estado e a última; o botão "Salvar e sincronizar"', async () => {
      const as1910 = new Date(new Date().setHours(19, 10, 0, 0)).getTime()
      definirSync({ porEnviar: 3, ultimaEm: as1910 })
      const { aoFechar } = abrir()
      const secao = screen.getByRole('region', { name: 'Sincronização' })
      const link = within(secao).getByRole('link', { name: /Sincronização/ })
      expect(link).toHaveAttribute('href', '/sincronizacao')
      expect(link).toHaveTextContent('Detalhes')
      expect(link.querySelector('[data-marca="ponto"]')).not.toBeNull()
      expect(within(secao).getByText(/3 alterações por enviar/).parentElement).toHaveTextContent('3 alterações por enviar · última às 19:10')
      // A hora fica fora da região viva: não é lida de novo a cada rodada.
      expect(within(secao).getByRole('status')).toHaveTextContent(/^3 alterações por enviar$/)
      const botao = within(secao).getByRole('button', { name: 'Salvar e sincronizar' })
      expect(botao).toHaveAttribute('aria-keyshortcuts', 'Control+S Meta+S')
      await userEvent.click(botao)
      expect(sync.sincronizarAgora).toHaveBeenCalledWith('manual')
      expect(aoFechar).not.toHaveBeenCalled()
      await userEvent.click(link)
      expect(aoFechar).toHaveBeenCalled()
    })

    it('sincronizado: sem ponto; sem login, o aviso de entrar de novo', () => {
      definirSync({ estado: { erro: 'login', mensagem: 'Entre de novo para sincronizar' } })
      abrir()
      const secao = screen.getByRole('region', { name: 'Sincronização' })
      expect(within(secao).getByRole('status')).toHaveTextContent('Entre de novo para sincronizar')
      act(() => zerarSync())
      expect(within(secao).getByRole('link', { name: /Sincronização/ }).querySelector('[data-marca]')).toBeNull()
    })
  })

  it('Enter numa entrada a abre e fecha o menu', async () => {
    const { aoFechar } = abrir()
    screen.getByRole('link', { name: 'Cópias e exportação' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(aoFechar).toHaveBeenCalled()
  })

  it('no celular, "Legenda dos ícones" leva a /atalhos e declara a tecla ?', () => {
    abrir()
    const link = screen.getByRole('link', { name: /Legenda dos ícones/ })
    expect(link).toHaveAttribute('href', '/atalhos')
    expect(link).toHaveAttribute('aria-keyshortcuts', '?')
  })

  it('escolher uma entrada fecha o menu', async () => {
    const { aoFechar } = abrir()
    await userEvent.click(screen.getByRole('link', { name: /Minhas notas/ }))
    expect(aoFechar).toHaveBeenCalled()
  })

  it('Esc e o botão Fechar fecham; o foco volta ao gatilho', async () => {
    const { aoFechar, gatilho, unmount } = abrir()
    await userEvent.keyboard('{Escape}')
    expect(aoFechar).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Fechar o menu' }))
    expect(aoFechar).toHaveBeenCalledTimes(2)
    unmount()
    expect(gatilho).toHaveFocus()
  })

  it('o foco começa dentro do menu e o Tab não sai dele', async () => {
    abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Menu' })
    expect(dialogo).toContainElement(document.activeElement as HTMLElement)
    for (let i = 0; i < 12; i++) {
      await userEvent.tab()
      expect(dialogo).toContainElement(document.activeElement as HTMLElement)
    }
    for (let i = 0; i < 12; i++) {
      await userEvent.tab({ shift: true })
      expect(dialogo).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('o resto da tela fica inerte enquanto o menu está aberto', () => {
    const pagina = document.createElement('div')
    document.body.append(pagina)
    const { unmount } = abrir()
    expect(pagina).toHaveAttribute('inert')
    unmount()
    expect(pagina).not.toHaveAttribute('inert')
  })

  it('tocar fora (no fundo) fecha', async () => {
    const { aoFechar } = abrir()
    await userEvent.click(screen.getByTestId('menu-fundo'))
    expect(aoFechar).toHaveBeenCalled()
  })

  it('a variante popover usa o mesmo conteúdo', () => {
    abrir({ variante: 'popover' })
    expect(screen.getByRole('dialog', { name: 'Menu' })).toHaveClass('menu-popover')
    expect(screen.getByRole('link', { name: /Revisão/ })).toBeInTheDocument()
  })
})
