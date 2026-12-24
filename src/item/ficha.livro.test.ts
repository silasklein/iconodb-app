import type { ItemDetalhe } from '../banco/tipos'
import { livroDoDado } from './ficha'

const itens = [
  { id: 'TESTEN-T1', publicacao: 'TESTEN', tipo: 'figura' },
  { id: 'TESTE-0001', publicacao: 'TESTE', tipo: 'catalog' },
  { id: 'PROVA-7', publicacao: 'PROVA', tipo: 'catalog' },
] as unknown as ItemDetalhe['itens']

describe('livroDoDado', () => {
  it('a marca é a do livro que dá o dado, também quando não é o primeiro da peça', () => {
    expect(livroDoDado({ itens }, 'PROVA-7')).toBe('PROVA')
    expect(livroDoDado({ itens }, 'TESTEN-T1')).toBe('TESTEN')
  })
  it('sem a peça do dado, o primeiro que não é figura; só figuras, a primeira', () => {
    expect(livroDoDado({ itens }, undefined)).toBe('TESTE')
    expect(livroDoDado({ itens: itens.slice(0, 1) }, undefined)).toBe('TESTEN')
    expect(livroDoDado({ itens: [] }, undefined)).toBe('')
  })
})
