import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { TextoComQuadro } from './Quadro'

const texto = (t: string) => [[{ tipo: 'texto', texto: t }, 0]] as const
const desenhar = (p: { texto?: string }) => p.texto

test('quadro de contagens: todas as colunas, na largura do que trazem', () => {
  render(<TextoComQuadro pecas={texto('Tipo | L 12 | L 13 | L 14 | Total\nA1 | 1 | - | 33 | 34\nB1 | 2 | 1 | 20 | 23')} desenhar={desenhar} />)
  expect(screen.getByRole('table').className).toContain('quadro-de-numeros')
  expect(screen.getByText('34')).toBeTruthy()
  expect(screen.getByRole('group', { name: 'Quadro' }).className).toBe('quadro-caixa') // nada escondido: sem a borda esfumada
})

test('quadro com frases nas células não é de números', () => {
  render(<TextoComQuadro pecas={texto('1 | Sítio TESTE | Período do Ferro II, Tipo 3 | 1987-193\n2 | Sítio TESTE | Período do Ferro I, Tipo 2 | 1966-396')} desenhar={desenhar} />)
  expect(screen.getByRole('table').className).not.toContain('quadro-de-numeros')
})

test('números e uma só coluna de frases: as de números ficam estreitas, e a caixa não rola', () => {
  render(<TextoComQuadro pecas={texto(`\tPeso (g)\tExemplar\na.\t0,69\t${'Museu TESTE, inv. 1. '.repeat(4)}\nb.\t0,63\tColeção TESTE.`)} desenhar={desenhar} />)
  expect(screen.getByText('0,69').className).toContain('quadro-curta')
  expect(screen.getByText('Peso (g)').className).toContain('quadro-curta')
  expect(screen.getByText('Coleção TESTE.').className).not.toContain('quadro-curta')
  expect(screen.getByRole('table').className).not.toContain('quadro-de-texto')
  expect(screen.queryByRole('group', { name: 'Quadro' })).toBeNull()
})

test('coluna escondida à direita: a borda se esfuma', () => {
  const largura = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')!
  Object.defineProperty(Element.prototype, 'scrollWidth', { configurable: true, get: () => 500 })
  try {
    render(<TextoComQuadro pecas={texto('A | 1 | 2 | 3\nB | 4 | 5 | 6')} desenhar={desenhar} />)
    expect(screen.getByRole('group', { name: 'Quadro' }).className).toContain('quadro-continua')
  } finally {
    Object.defineProperty(Element.prototype, 'scrollWidth', largura)
  }
})
