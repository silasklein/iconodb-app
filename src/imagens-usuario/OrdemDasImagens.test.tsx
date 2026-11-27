/** «Ordenar as imagens» (27/11/2026): os nomes da lista e o teclado (Alt+↑/↓ e «pegar»), com o IndexedDB de teste. */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ImagemExibida } from './exibicao'
import { ordemDoObjeto, useImagensNaOrdem } from './ordem'
import { nomesDasImagens, OrdemDasImagens } from './OrdemDasImagens'
import { estadoAtual } from '../usuario/estado'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const doPacote = (id: string, ordinal: number, modo: 'traco' | 'tons'): ImagemExibida => ({
  id,
  itemId: 'TESTE-0001',
  ordinal,
  display_mode: modo,
  tela: null,
  miniatura: `imagens/teste/${id}.webp`,
  largura: 10,
  altura: 10,
  credito: `Crédito ${ordinal}`,
  rotacao: null,
})
const PADRAO = [doPacote('IMG-TESTE-0001-1', 1, 'traco'), doPacote('IMG-TESTE-0001-2', 2, 'tons'), doPacote('CSSL-teste-1', 3, 'traco'), doPacote('IMG-TESTE-0001-3', 4, 'traco')]

function Tela({ alvo }: { alvo: string }) {
  const { imagens, escolhida } = useImagensNaOrdem(alvo, PADRAO)
  return <OrdemDasImagens alvo={alvo} numero={alvo} imagens={imagens} escolhida={escolhida} variante="dialogo" aoFechar={() => undefined} />
}
const linhas = () => within(screen.getByRole('list', { name: 'Imagens do objeto, na ordem' })).getAllByRole('listitem')
const nomes = () => linhas().map((l) => l.querySelector('.ordem-imagens-nome')!.textContent!.replace(/^\d+\s*/, ''))

describe('os nomes da lista', () => {
  it('o tipo, numerado quando há mais de um do mesmo tipo', () => {
    const n = nomesDasImagens(PADRAO)
    expect(PADRAO.map((i) => n.get(i.id)?.nome)).toEqual(['Desenho do livro 1', 'Foto do livro', 'Desenho da CSSL', 'Desenho do livro 2'])
    expect(n.get('IMG-TESTE-0001-2')).toEqual({ nome: 'Foto do livro', feminino: true })
  })
})

describe('o diálogo', () => {
  it('Alt+↓ no puxador desce a imagem e grava; pegar e Subir sobe; o aviso concorda com o nome', async () => {
    render(<Tela alvo="CA91001" />)
    expect(nomes()).toEqual(['Desenho do livro 1', 'Foto do livro', 'Desenho da CSSL', 'Desenho do livro 2'])
    const puxador = within(linhas()[0]!).getByRole('button', { name: 'Mover Desenho do livro 1' })
    puxador.focus()
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await waitFor(() => expect(nomes()).toEqual(['Foto do livro', 'Desenho do livro 1', 'Desenho da CSSL', 'Desenho do livro 2']))
    await waitFor(() => expect(screen.getByTestId('anuncio-ordem')).toHaveTextContent('Desenho do livro 1 movido para a posição 2 de 4'))
    expect(ordemDoObjeto(estadoAtual(), 'CA91001')).toEqual(['IMG-TESTE-0001-2', 'IMG-TESTE-0001-1', 'CSSL-teste-1', 'IMG-TESTE-0001-3'])
    // pegar a foto (Enter no puxador) e tentar subir: já é a primeira
    within(linhas()[0]!).getByRole('button', { name: 'Mover Foto do livro' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByTestId('anuncio-ordem')).toHaveTextContent('Foto do livro pega.')
    await userEvent.click(within(linhas()[0]!).getByRole('button', { name: 'Subir Foto do livro' }))
    expect(screen.getByTestId('anuncio-ordem')).toHaveTextContent('Foto do livro já é a primeira')
    await userEvent.click(within(linhas()[0]!).getByRole('button', { name: 'Descer Foto do livro' }))
    await waitFor(() => expect(screen.getByTestId('anuncio-ordem')).toHaveTextContent('Foto do livro movida para a posição 2 de 4'))
  })

  it('«Pôr em primeiro» não aparece na primeira; «Ordem padrão» só com uma escolha', async () => {
    render(<Tela alvo="CA91002" />)
    expect(within(linhas()[0]!).queryByRole('button', { name: 'Pôr em primeiro' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ordem padrão' })).toBeNull()
    await userEvent.click(within(linhas()[3]!).getByRole('button', { name: 'Pôr em primeiro' }))
    await waitFor(() => expect(nomes()[0]).toBe('Desenho do livro 2'))
    expect(screen.getByTestId('anuncio-ordem')).toHaveTextContent('Desenho do livro 2 posto em primeiro, de 4')
    await userEvent.click(screen.getByRole('button', { name: 'Ordem padrão' }))
    await waitFor(() => expect(nomes()).toEqual(['Desenho do livro 1', 'Foto do livro', 'Desenho da CSSL', 'Desenho do livro 2']))
    expect(screen.queryByRole('button', { name: 'Ordem padrão' })).toBeNull()
  })
})
