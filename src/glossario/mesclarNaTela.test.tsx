/**
 * Mesclar verbetes nas telas (04/12/2026; design: docs/superpowers/specs/2026-12-04-mesclar-verbetes-design.md). «estrela de
 * prova» (GL-900008: CA00002, 1 hipótese, «Probestern») entra em «figura denteada» (GL-900002: CA00001, CA00003).
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { estadoAtual, registrar } from '../usuario/estado'
import { duplicadosNoGlossario } from './doUsuario'

/** O verbete do livro abre em modo de leitura (G-1, 04/12/2026): «Editar» abre a edição da forma (no-op quando já aberta). */
async function abrirEdicao() {
  const b = screen.queryByRole('button', { name: 'Editar o verbete' })
  if (b) await userEvent.click(b)
  await abrirDados()
}

/** No celular, «Dados do verbete» começa fechada (sanfonas, 18/12/2026): abre (no-op quando já aberta ou sem a seção). */
async function abrirDados() {
  const d = screen.queryByRole('button', { name: 'Dados do verbete' })
  if (d && d.getAttribute('aria-expanded') === 'false') await userEvent.click(d)
}


vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

const mesclar = () => registrar('verbete', 'GL-900008', 'alterar', { mescladoEm: 'GL-900002' })
const desfazer = () => registrar('verbete', 'GL-900008', 'alterar', { mescladoEm: null })
const linha = (id: string) => document.querySelector<HTMLElement>(`[data-verbete="${id}"]`)

describe('a lista do Glossário', () => {
  afterEach(desfazer)

  it('o que saiu some; o que fica soma os objetos e é achado pelas formas do que saiu', async () => {
    await mesclar()
    renderizarRota('/glossario?ver=az')
    await waitFor(() => expect(linha('GL-900002')).not.toBeNull())
    expect(linha('GL-900008')).toBeNull()
    await waitFor(() => expect(linha('GL-900002')!).toHaveTextContent(/2 objetos$/))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar no glossário' }), 'Probestern')
    await waitFor(() => expect(linha('GL-900001')).toBeNull())
    expect(linha('GL-900002')).not.toBeNull()
    expect(screen.getByText(/^1 de 9 verbetes$/)).toBeInTheDocument()
  })

  it('desfeita a mescla, os dois voltam como antes', async () => {
    await mesclar()
    await desfazer()
    renderizarRota('/glossario?ver=az')
    await waitFor(() => expect(linha('GL-900008')).not.toBeNull())
    await waitFor(() => expect(linha('GL-900002')!).toHaveTextContent(/1 objeto$/))
  })
})

describe('os possíveis duplicados', () => {
  it('um verbete que saiu não é duplicado de ninguém', () => {
    const livros = [
      { id: 'GL-000001', nome: 'Tell X', editado: true },
      { id: 'GL-000002', nome: 'Tell X', editado: false },
    ]
    expect(duplicadosNoGlossario([], livros).size).toBe(2)
    expect(duplicadosNoGlossario([], livros, new Set(['GL-000002'])).size).toBe(0)
  })
})

describe('a página do verbete', () => {
  afterEach(desfazer)

  it('o endereço do que saiu abre o que fica', async () => {
    await mesclar()
    renderizarRota('/verbete/GL-900008')
    expect(await screen.findByRole('heading', { level: 1, name: 'figura denteada' })).toBeInTheDocument()
    await abrirEdicao()
    expect(await screen.findByText('Você abriu estrela de prova, que foi mesclado em figura denteada.')).toHaveAttribute('role', 'status')
  })

  it('o que fica: «Mesclado aqui» com o desfazer, e os objetos, as hipóteses e as grafias do que saiu', async () => {
    await mesclar()
    renderizarRota('/verbete/GL-900002')
    await screen.findByRole('heading', { level: 1, name: 'figura denteada' })
    await abrirEdicao()
    const linhaDaMescla = (await screen.findByText('Mesclado aqui')).closest('div')!
    expect(within(linhaDaMescla).getByRole('link', { name: 'estrela de prova' })).toHaveAttribute('href', expect.stringContaining('GL-900008'))
    expect(linhaDaMescla).toHaveTextContent('GL-900008')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    await waitFor(() => expect(objetos.textContent).toContain('CA00002'))
    expect(objetos.textContent).toContain('CA00001')
    expect(objetos.textContent).toContain('CA00003')
    const hipoteses = screen.getByRole('region', { name: 'Hipóteses com este termo' })
    expect(hipoteses.querySelector('.sanfona-secao-topo')).toHaveTextContent('3 hipóteses')
    // «Outras grafias»: só as que a página ainda não mostra (G-2, 04/12/2026)
    expect(screen.getByText('Outras grafias').closest('div')).toHaveTextContent('Probestern')

    await userEvent.click(within(linhaDaMescla).getByRole('button', { name: 'Desfazer a mescla de estrela de prova' }))
    const confirmar = screen.getByRole('group', { name: 'Desfazer a mescla de estrela de prova?' })
    expect(within(confirmar).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expect(confirmar).toHaveTextContent('«estrela de prova» volta ao glossário, com os objetos, as hipóteses e as notas dele; «figura denteada» fica como era antes.')
    await userEvent.click(within(confirmar).getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(estadoAtual().registro('verbete', 'GL-900008')!.campos.mescladoEm).toBeNull())
    await waitFor(() => expect(screen.queryByText('Mesclado aqui')).toBeNull())
    expect(await screen.findByText('«estrela de prova» voltou ao glossário.')).toHaveAttribute('role', 'status')
  })
})

describe('«Mesclar com outro verbete…»', () => {
  afterEach(desfazer)

  it('a) com qual, b) qual fica (sugerido), c) Mesclar grava e leva ao que ficou', async () => {
    renderizarRota('/verbete/GL-900008')
    await screen.findByRole('heading', { level: 1, name: 'estrela de prova' })
    await abrirEdicao()
    await userEvent.click(screen.getByRole('button', { name: 'Mesclar com outro verbete' }))
    const campo = await screen.findByRole('combobox', { name: 'Com qual verbete?' })
    expect(campo).toHaveFocus()
    await userEvent.type(campo, 'Zackenfigur')
    await userEvent.click(await screen.findByRole('option', { name: /^figura denteada/ }))
    const caixa = await screen.findByRole('group', { name: 'Mesclar estrela de prova e figura denteada' })
    expect(within(caixa).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    // um objeto cada um: a peça em que a fonte questiona «figura denteada» não conta (22/12/2026)
    expect(within(caixa).getByText('Sugestão: o de número menor fica.')).toBeInTheDocument()
    expect(within(caixa).getByRole('radio', { name: /figura denteada/ })).toBeChecked()
    expect(caixa).toHaveTextContent('figura denteada fica. estrela de prova sai do glossário')
    // nada gravado antes de «Mesclar»
    expect(estadoAtual().registro('verbete', 'GL-900008')?.campos.mescladoEm ?? null).toBeNull()
    await userEvent.click(within(caixa).getByRole('button', { name: 'Mesclar' }))
    await waitFor(() => expect(estadoAtual().registro('verbete', 'GL-900008')!.campos.mescladoEm).toBe('GL-900002'))
    expect(await screen.findByRole('heading', { level: 1, name: 'figura denteada' })).toBeInTheDocument()
    await abrirEdicao()
    expect(await screen.findByText('figura denteada e estrela de prova agora são um só.')).toHaveAttribute('role', 'status')
  })

  it('o aviso de «possível duplicado» abre a caixa já com o outro; trocar «qual fica» muda o texto; Cancelar não grava', async () => {
    await registrar('verbete', 'GL-900007', 'alterar', { formaEmUso: 'estrela de prova' })
    renderizarRota('/verbete/GL-900007')
    const aviso = await screen.findByRole('note', { name: 'Possível duplicado' })
    await userEvent.click(within(aviso).getByRole('button', { name: 'Mesclar com estrela de prova (GL-900008)…' }))
    const caixa = await screen.findByRole('group', { name: /^Mesclar estrela de prova e estrela de prova$/ })
    const radios = within(caixa).getAllByRole('radio')
    await userEvent.click(radios.find((r) => !(r as HTMLInputElement).checked)!)
    await userEvent.click(within(caixa).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('group', { name: /^Mesclar/ })).toBeNull()
    expect(estadoAtual().registro('verbete', 'GL-900008')?.campos.mescladoEm ?? null).toBeNull()
    expect(estadoAtual().registro('verbete', 'GL-900007')?.campos.mescladoEm ?? null).toBeNull()
    await registrar('verbete', 'GL-900007', 'alterar', { formaEmUso: null })
  })
})

describe('um verbete seu', () => {
  it('mesclado num dos livros: sai da lista, o endereço leva ao que fica, e as hipóteses SKC dele aparecem lá', async () => {
    await registrar('verbete', 'GL-aaaaaaaa-9', 'criar', { forma: 'estrelinha-de-teste', status: 'proposed' })
    await registrar('hipotese', 'HY-aaaaaaaa-9', 'criar', { objeto: 'CA00004', sobre: 'objeto', termos: ['GL-aaaaaaaa-9'], termosRotulos: ['estrelinha-de-teste'], nivel: 'iconographic', modalidade: 'probable', justificativa: 'uma justificativa de teste', ancora: null })
    await registrar('verbete', 'GL-aaaaaaaa-9', 'alterar', { mescladoEm: 'GL-900002' })
    renderizarRota('/verbete/GL-aaaaaaaa-9')
    expect(await screen.findByRole('heading', { level: 1, name: 'figura denteada' })).toBeInTheDocument()
    await abrirEdicao()
    const linhaDaMescla = (await screen.findByText('Mesclado aqui')).closest('div')!
    expect(linhaDaMescla).toHaveTextContent('estrelinha-de-teste(seu)')
    const hipoteses = screen.getByRole('region', { name: 'Hipóteses com este termo' })
    expect(hipoteses.querySelector('.sanfona-secao-topo')).toHaveTextContent('3 hipóteses')
    await registrar('verbete', 'GL-aaaaaaaa-9', 'alterar', { mescladoEm: null })
    await registrar('hipotese', 'HY-aaaaaaaa-9', 'excluir')
    await registrar('verbete', 'GL-aaaaaaaa-9', 'excluir')
  })
})
