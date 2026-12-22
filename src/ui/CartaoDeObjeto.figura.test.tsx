/**
 * Tarefa 26, fix 1 (I1; desenhos 3, 5 e 7): o cartão da figura do livro em parágrafos sem tipo mostra o rótulo da figura («GGG:
 * 3a», decisão 39) na linha do tipo, nos dois tamanhos, e «sem sítio» embaixo quando não tem sítio. O cartão de um objeto do
 * catálogo sem tipo continua com «—».
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ObjetoResumo } from '../banco/tipos'
import { CartaoDeObjeto } from './CartaoDeObjeto'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async () => null) }))

const figura: ObjetoResumo = { numero: 'F200001', itemId: 'TESTEG-0001a', origem: 'TESTEG: 1a', tipo: null, sitio: null, miniatura: null, display_mode: null, figura: 'TESTEG: 1a' }
const doCatalogo: ObjetoResumo = { numero: 'BA00002', itemId: 'TESTE-0006', origem: 'TESTE I: 6', tipo: null, sitio: null, miniatura: null, display_mode: null }

const mostrar = (o: ObjetoResumo, grande: boolean) =>
  render(
    <MemoryRouter>
      <CartaoDeObjeto objeto={o} grande={grande} />
    </MemoryRouter>,
  )

describe.each([
  ['celular', false],
  ['computador', true],
])('o cartão da figura (%s)', (_, grande) => {
  it('a linha do tipo diz «TESTEG: 1a» e a de baixo «sem sítio», sem repetir o rótulo', () => {
    mostrar(figura, grande)
    const cartao = screen.getByRole('link')
    expect(cartao.querySelector('.cartao-tipo')).toHaveTextContent(/^TESTEG: 1a$/)
    expect(cartao.querySelector('.cartao-sitio')).toHaveTextContent(/^sem sítio$/)
  })

  it('com sítio, o nome dele embaixo', () => {
    mostrar({ ...figura, sitio: 'Tell Achado Teste' }, grande)
    expect(screen.getByRole('link').querySelector('.cartao-sitio')).toHaveTextContent(/^Tell Achado Teste$/)
  })

  it('o objeto do catálogo sem tipo continua com «—»; embaixo, o sítio e a fonte, como em todo cartão (B-4, 04/12/2026)', () => {
    mostrar(doCatalogo, grande)
    const cartao = screen.getByRole('link')
    expect(cartao.querySelector('.cartao-tipo')).toHaveTextContent(/^—$/)
    expect(cartao.querySelector('.cartao-sitio')).toHaveTextContent(grande ? /^sem sítio · TESTE I: 6$/ : /^sem sítio · TESTE$/)
  })

  it('a peça só da CSSL: o tipo com o motivo, o sítio e «CSSL» (O-6, B-4)', () => {
    mostrar({ numero: 'SD00001', itemId: 'CSSL-u', origem: 'CSSL Tell Novo 7', tipo: 'Escaraboide', motivos: [{ texto: 'leão de teste', certeza: 'asserted' }], sitio: 'Tell Novo', miniatura: null, display_mode: null }, grande)
    const cartao = screen.getByRole('link')
    expect(cartao.querySelector('.cartao-tipo')).toHaveTextContent(/^Escaraboide · leão de teste$/)
    expect(cartao.querySelector('.cartao-sitio')).toHaveTextContent(grande ? /^Tell Novo · CSSL Tell Novo 7$/ : /^Tell Novo · CSSL$/)
  })
})
