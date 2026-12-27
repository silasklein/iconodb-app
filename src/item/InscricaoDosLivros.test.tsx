import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { InscricaoDoLivro } from '../banco/consultas/inscricoes'
import { juntarInscricoes, linhasDasInscricoes, textoDaLingua } from './InscricaoDosLivros'

const uma = (x: Partial<InscricaoDoLivro>): InscricaoDoLivro => ({ publicacao: 'TESTE', leitura: 'tst', linguas: ['aramaico'], escrita: 'aramaica', base: 'dita', trecho: 'PA-TESTE-1', ...x })

describe('a inscrição que os livros dizem (26/12/2026)', () => {
  it('a língua por extenso, e quando foi deduzida do texto', () => {
    expect(textoDaLingua({ linguas: ['aramaico'], base: 'dita' })).toBe('aramaico')
    expect(textoDaLingua({ linguas: ['grego', 'aramaico'], base: 'geral' })).toBe('grego e aramaico')
    expect(textoDaLingua({ linguas: ['persa antigo', 'elamita', 'acádio'], base: 'dita' })).toBe('persa antigo, elamita e acádio')
    expect(textoDaLingua({ linguas: ['egípcio'], base: 'leitura' })).toBe('egípcio (pelo texto)')
  })
  it('a leitura com a marca do livro, a língua leva ao parágrafo, e a escrita', () => {
    const [linha] = linhasDasInscricoes([uma({})])
    expect(linha![0]).toBe('Inscrição')
    render(<MemoryRouter>{linha![1]}</MemoryRouter>)
    expect(screen.getByText('tst')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'aramaico' })).toHaveAttribute('href', '/ler/TESTE/trecho/PA-TESTE-1')
    expect(screen.getByText(/· escrita aramaica/)).toBeInTheDocument()
    expect(screen.getByText('TESTE')).toBeInTheDocument()
  })
  it('sem leitura nem parágrafo: a língua sem link, com a marca do livro', () => {
    render(<MemoryRouter>{linhasDasInscricoes([uma({ leitura: null, trecho: null, linguas: ['não determinada'], escrita: null })])[0]![1]}</MemoryRouter>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/Língua: não determinada/)).toBeInTheDocument()
  })
  it('vários livros dizem o mesmo: uma linha, a marca de todos, a escrita de quem a diz; quem não traz nada cala', () => {
    const nada = { leitura: null, linguas: ['não determinada'], escrita: null, base: 'nada' }
    const j = juntarInscricoes([
      uma({ publicacao: 'A', escrita: 'alfabética semítica', trecho: 'PA-A' }),
      uma({ publicacao: 'B', ...nada }),
      uma({ publicacao: 'C', trecho: 'PA-C' }),
    ])
    expect(j).toHaveLength(1)
    expect(j[0]).toMatchObject({ livros: ['A', 'C'], escrita: 'aramaica', publicacao: 'C', trecho: 'PA-C' })
    expect(juntarInscricoes([uma(nada), uma({ ...nada, publicacao: 'B' })])).toMatchObject([{ livros: ['TESTE', 'B'] }])
    expect(juntarInscricoes([uma({}), uma({ leitura: 'tsd' })])).toHaveLength(2)
  })
  it('nada nos livros: nenhuma linha', () => expect(linhasDasInscricoes([])).toEqual([]))
})
