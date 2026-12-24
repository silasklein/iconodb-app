/**
 * O Glossário por facetas e por hierarquia (facetas do glossário, 18/12/2026; telas aprovadas pelo usuário): o seletor
 * A–Z | Facetas | Hierarquia, as facetas em sanfona com a árvore dos termos, e nenhum termo perdido entre as vistas.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { escolhaDaSanfona, esquecerSanfonas } from '../ui/sanfonas'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

const grupo = (nome: string | RegExp) => screen.getByRole('button', { name: nome })
const termosNaArvore = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('a.arvore-termo')).map((a) => a.textContent)

describe('o seletor de vistas', () => {
  it('abre em «Facetas» (pedido do usuário, 24/12/2026); «A–Z» e «Hierarquia» mudam a lista', async () => {
    renderizarRota('/glossario')
    const vistas = await screen.findByRole('group', { name: 'Ver o glossário por' })
    expect(within(vistas).getByRole('button', { name: 'Facetas' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('heading', { level: 2, name: 'Faceta' })).toBeInTheDocument()
    await userEvent.click(within(vistas).getByRole('button', { name: 'A–Z' }))
    expect(within(vistas).getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelectorAll('a.lista-linha').length).toBeGreaterThan(0)
    await userEvent.click(within(vistas).getByRole('button', { name: 'Facetas' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Faceta' })).toBeInTheDocument()
    await userEvent.click(within(vistas).getByRole('button', { name: 'Hierarquia' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Termos mais gerais' })).toBeInTheDocument()
  })

  it('em «Facetas», a contagem de objetos (a consulta demorada) nem se pede; com texto no filtro, sim', async () => {
    const real = await bancoDeTeste()
    const pedidas: string[] = []
    usarMotor({ abrir: () => real.abrir(), reabrir: () => real.reabrir(), executar: (sql, p) => (pedidas.push(sql), real.executar(sql, p)) })
    try {
      renderizarRota('/glossario')
      await screen.findByRole('heading', { level: 2, name: 'Faceta' })
      const contou = () => pedidas.some((x) => x.includes('GROUP BY p.gl'))
      expect(contou()).toBe(false)
      await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar no glossário' }), 'leão')
      await waitFor(() => expect(contou()).toBe(true))
      expect(await screen.findByText('2')).toBeInTheDocument()
    } finally {
      usarMotor(real)
    }
  })

  it('com texto no filtro, a lista fica em ordem alfabética e avisa', async () => {
    renderizarRota('/glossario?ver=facetas')
    await screen.findByRole('heading', { level: 2, name: 'Faceta' })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar no glossário' }), 'leão')
    expect(await screen.findByText('Com texto no filtro, a lista fica em ordem alfabética.')).toBeInTheDocument()
    expect(document.querySelectorAll('a.lista-linha').length).toBeGreaterThan(0)
  })
})

describe('a vista «Facetas»', () => {
  it('só as facetas com termos; a árvore dentro da faceta; o filho fica sob o pai', async () => {
    renderizarRota('/glossario?ver=facetas')
    await screen.findByRole('heading', { level: 2, name: 'Faceta' })
    // no sintético: «leão-de-teste» e o filhote (SSSL 9.1) em Posturas; «estrela de prova» em Interpretações; o resto sem faceta
    expect(screen.queryByRole('button', { name: /^Seres/ })).toBeNull()
    expect(grupo(/^Posturas, gestos e ações/)).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(grupo(/^Posturas, gestos e ações/))
    expect(grupo(/^Posturas, gestos e ações/)).toHaveAttribute('aria-expanded', 'true')
    expect(termosNaArvore()).toEqual(['leão-de-teste'])
    await userEvent.click(screen.getByRole('button', { name: 'Abrir leão-de-teste' }))
    expect(termosNaArvore()).toEqual(['leão-de-teste', 'filhote de leão-de-teste'])
    expect(screen.getByRole('link', { name: 'filhote de leão-de-teste' })).toHaveAttribute('href', '/verbete/GL-900007?ver=facetas')
  })

  it('nenhum termo se perde: as facetas e «Sem faceta» somam todos os verbetes da lista', async () => {
    renderizarRota('/glossario?ver=facetas')
    await screen.findByRole('heading', { level: 2, name: 'Faceta' })
    const contagens = Array.from(document.querySelectorAll('.arvore-grupo[data-nivel="0"] > .arvore-grupo-topo .arvore-n')).map((x) => Number(x.textContent))
    expect(contagens.reduce((a, b) => a + b, 0)).toBe(10)
    await userEvent.click(grupo(/^Sem faceta/))
    await userEvent.click(grupo(/^Interpretações/))
    expect(termosNaArvore()).toContain('estrela de prova')
  })

  it('a escolha de aberta fica lembrada neste aparelho', async () => {
    const { unmount } = renderizarRota('/glossario?ver=facetas')
    await screen.findByRole('heading', { level: 2, name: 'Faceta' })
    await userEvent.click(grupo(/^Interpretações/))
    unmount()
    renderizarRota('/glossario?ver=facetas')
    await screen.findByRole('heading', { level: 2, name: 'Faceta' })
    expect(grupo(/^Interpretações/)).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('no computador, com um verbete aberto por um link', () => {
  it('a faceta dele abre-se, com o caminho até ele, sem mudar a escolha guardada; fechada à mão, fica fechada', async () => {
    instalarMatchMedia(1280)
    esquecerSanfonas()
    renderizarRota('/verbete/GL-900007')
    expect(await screen.findByRole('link', { name: 'filhote de leão-de-teste', current: 'page' })).toBeInTheDocument()
    const faceta = grupo(/^Posturas, gestos e ações/)
    expect(faceta).toHaveAttribute('aria-expanded', 'true')
    expect(escolhaDaSanfona('glossario:faceta:posturas')).toBeNull()
    await userEvent.click(faceta)
    expect(faceta).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(faceta)
    expect(faceta).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('a vista «Hierarquia»', () => {
  it('as raízes com a seta só quando há termos abaixo; abrir mostra o filho', async () => {
    renderizarRota('/glossario?ver=hierarquia')
    await screen.findByRole('heading', { level: 2, name: 'Termos mais gerais' })
    const todos = termosNaArvore()
    expect(todos).toHaveLength(9)
    expect(todos).not.toContain('filhote de leão-de-teste')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir leão-de-teste' }))
    expect(termosNaArvore()).toHaveLength(10)
  })

  it('no computador, o verbete aberto já aparece na árvore, com o caminho aberto', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/verbete/GL-900007?ver=hierarquia')
    expect(await screen.findByRole('link', { name: 'filhote de leão-de-teste', current: 'page' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar leão-de-teste' })).toHaveAttribute('aria-expanded', 'true')
  })
})
