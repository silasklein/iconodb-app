import { describe, expect, it } from 'vitest'
import { textoDaSubcolecaoAberta } from './LivroEmCapitulos'

const base = { paginas: { de: 157, ate: 158 }, catalogo: 0, figuras: 0, semFigura: 0, faixa: null, secoes: 0, sitios: 0, leitura: null, cabecalho: null }

describe('textoDaSubcolecaoAberta', () => {
  it('a seção só de texto mostra as páginas, sem «0 peças»', () => {
    expect(textoDaSubcolecaoAberta(base, 0)).not.toContain('peças')
    expect(textoDaSubcolecaoAberta(base, 0)).toContain('157')
  })
  it('com peças, as duas coisas', () => {
    expect(textoDaSubcolecaoAberta(base, 3)).toMatch(/^3 peças · /)
  })
})
