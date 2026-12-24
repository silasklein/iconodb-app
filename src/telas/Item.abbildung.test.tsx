/**
 * Tarefa 25b da Nunn (decisão 106; d3 da Parada 2): a página da Abbildung do livro em capítulos. A Abb. não é peça: o título é o
 * rótulo impresso («TESTEN Abb. 1», na Nunn «Nunn Abb. 5»), nunca o id cru do item («TESTEN-A001»), e a página não tem nenhuma
 * parte de objeto (o número, o sítio, as coleções, Comparar, as hipóteses, o catálogo, as relações, a bibliografia, a posição
 * entre as peças, «Adicionar imagem»). Ficam «No livro» com «Ler no livro» e a legenda. Tudo inventado (repositório público).
 *
 * Desde 24/12/2026 esta página é só a da figura SEM imagem no pacote: a que tem imagem abre ampliada, com a legenda
 * (src/telas/FiguraAmpliada.test.tsx). Aqui a imagem da Abb. 1 sai do banco de teste.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { abrirBanco, executar, usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from './Item'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe.each([
  ['celular', 375],
  ['computador', 1280],
])('a página da Abbildung (%s)', (_, largura) => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    await executar("DELETE FROM pub_TESTEN.image WHERE item_id = 'TESTEN-A001'")
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  beforeEach(() => instalarMatchMedia(largura))
  afterEach(() => instalarMatchMedia(375))

  it('o título é o rótulo impresso, e o id cru do item não aparece', async () => {
    const { container } = abrir('/item/TESTEN-A001')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^TESTEN Abb\. 1$/)
    expect(screen.getByTestId('numeros-nas-fontes')).toHaveTextContent(/^Abbildung da TESTEN$/)
    const noLivro = screen.getByRole('region', { name: 'No livro' })
    expect(await within(noLivro).findByRole('link', { name: /^Ler no livro/ })).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.A-txt-1'))
    expect(await within(screen.getByRole('region', { name: 'Leituras' })).findByText('Abb. 1: Molde-modelo de uma terracota')).toBeInTheDocument()
    expect(container.querySelector('.item-numero')).toBeNull()
    expect(container.textContent).not.toContain('TESTEN-A001')
  })

  it('nenhuma parte de objeto: sem sítio, coleção, Comparar, hipóteses, catálogo, relações, bibliografia, posição nem «Adicionar imagem»', async () => {
    abrir('/item/TESTEN-A001')
    await screen.findByRole('heading', { level: 1 })
    await screen.findByRole('region', { name: 'Leituras' })
    expect(screen.queryByRole('group', { name: 'Ficha' })).toBeNull()
    for (const nome of ['Adicionar à coleção', /^Comparar/, 'Ver todas as hipóteses por nível', 'Adicionar imagem', 'Escolher ou trocar o sítio']) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull()
    }
    for (const nome of [/Hipóteses por nível/, /^Catálogo/, /Paralelos e relações/, /^Bibliografia/]) {
      expect(screen.queryByRole('heading', { level: 2, name: nome })).toBeNull()
    }
    expect(screen.queryByRole('navigation', { name: /Posição/ })).toBeNull()
  })

  it('as figuras e as peças continuam como antes', async () => {
    abrir('/item/PE00001')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^TESTEN Tf\. 9,1$/)
    expect(screen.getByRole('button', { name: 'Adicionar à coleção' })).toBeInTheDocument()
    expect(screen.getByText('PE00001', { selector: '.item-numero' })).toBeInTheDocument()
  })
})
