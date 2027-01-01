// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { comLinhasDoLivro, comVersos } from './linhasDoLivro'

describe('comLinhasDoLivro', () => {
  it('a legenda e o trecho de uma publicação do usuário guardam as linhas impressas; o parágrafo dos outros livros, não', () => {
    expect(comLinhasDoLivro('a', 'PA-TESTE-Fig001-cap-1')).toBe('a linhas-do-livro')
    expect(comLinhasDoLivro('a', 'PA-KLEIN-2026a-11.4-txt-3')).toBe('a linhas-do-livro')
    expect(comLinhasDoLivro('a', 'PA-TESTE-K1-txt-1')).toBe('a')
    expect(comLinhasDoLivro('a', null)).toBe('a')
  })

  it('as listas de tipos e os quadros do Muller saem um por linha, na leitura seguida também', () => {
    for (const id of ['PA-MAQ-K1.B-txt-5', 'PA-MAQII-Anx-txt-1']) {
      expect(comLinhasDoLivro('a', id)).toBe('a linhas-do-livro')
      expect(comVersos('a', id)).toBe('a linhas-do-livro')
    }
    expect(comVersos('a', 'PA-TESTE-K1-txt-1')).toBe('a')
  })
})
