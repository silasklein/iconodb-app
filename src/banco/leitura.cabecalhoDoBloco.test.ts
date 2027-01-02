import { describe, expect, it } from 'vitest'
import { cabecalhoDoBloco } from './leitura'

describe('cabecalhoDoBloco', () => {
  it('o título entre o capítulo e o bloco (a Nunn)', () => {
    expect(cabecalhoDoBloco(['3. Kap', 'C. Katalog', '1. Gruppe'], ['3. Kap'])).toBe('C. Katalog')
  })
  it('a seção logo abaixo do capítulo não tem cabeçalho', () => {
    expect(cabecalhoDoBloco(['3. Kap', 'A. Einleitung'], ['3. Kap'])).toBeNull()
  })
  it('o livro em partes: o capítulo não se repete no caminho da seção dele', () => {
    expect(cabecalhoDoBloco(['Segunda parte', 'Capítulo VI', 'B. Módulos'], ['Segunda parte', 'Capítulo VI'])).toBeNull()
  })
})
