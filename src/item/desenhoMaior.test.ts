import { describe, expect, it } from 'vitest'
import { desenhoMaiorPrimeiro } from './desenhoMaior'

const img = (id: string, itemId: string, modo: 'traco' | 'tons' | null, l: number, a: number, ordinal = 1) => ({
  id, itemId, display_mode: modo, largura: l, altura: a, ordinal,
})

describe('desenhoMaiorPrimeiro', () => {
  it('objeto de vários livros: o desenho de traço de maior resolução vem primeiro', () => {
    const r = desenhoMaiorPrimeiro([img('a', 'MAQ-001', 'traco', 400, 300), img('b', 'KATZ-2.033', 'tons', 2000, 2000), img('c', 'MAQII-III-04', 'traco', 900, 1200)])
    expect(r.map((i) => i.id)).toEqual(['c', 'a', 'b'])
    expect(r.map((i) => i.ordinal)).toEqual([1, 2, 3])
  })
  it('um livro só: a ordem do livro fica', () => {
    const lista = [img('a', 'MAQ-001', 'traco', 100, 100), img('b', 'MAQ-001', 'traco', 900, 900, 2)]
    expect(desenhoMaiorPrimeiro(lista).map((i) => i.id)).toEqual(['a', 'b'])
  })
  it('sem desenho de traço, ou o maior já é o primeiro: nada muda', () => {
    expect(desenhoMaiorPrimeiro([img('a', 'X-1', 'tons', 10, 10), img('b', 'Y-1', 'tons', 99, 99)]).map((i) => i.id)).toEqual(['a', 'b'])
    expect(desenhoMaiorPrimeiro([img('a', 'X-1', 'traco', 900, 900), img('b', 'Y-1', 'traco', 10, 10)]).map((i) => i.id)).toEqual(['a', 'b'])
  })
  it('empate: fica o que já vinha antes', () => {
    expect(desenhoMaiorPrimeiro([img('a', 'X-1', 'tons', 9, 9), img('b', 'Y-1', 'traco', 50, 50), img('c', 'Z-1', 'traco', 50, 50)]).map((i) => i.id)).toEqual(['b', 'a', 'c'])
  })
  it('só a primeira imagem de cada livro concorre (MAQ 217: o perfil das cerâmicas não vira capa)', () => {
    const lista = [
      img('m', 'MAQ-217', 'traco', 735, 510, 1), img('cer', 'MAQ-217', 'traco', 1872, 1842, 2),
      img('v', 'MAQII-V-05', 'traco', 900, 700, 1),
    ]
    expect(desenhoMaiorPrimeiro(lista).map((i) => i.id)).toEqual(['v', 'm', 'cer'])
  })
})
