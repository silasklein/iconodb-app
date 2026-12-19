/**
 * A árvore do Glossário por facetas (19/12/2026; tela aprovada pelo usuário): os termos de uma faceta que não estão em
 * nenhuma subfaceta ficam na sanfona «outros termos de <faceta>», no nível das subfacetas, e não soltos depois da última.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { FacetaDoGlossario } from '../banco/tipos'
import { GlossarioPorFacetas } from './ArvoreDoGlossario'
import type { NoDaLista } from './facetas'

const facetas: FacetaDoGlossario[] = [
  { codigo: 'seres', rotulo: 'Seres', pai: null, ordem: 1 },
  { codigo: 'seres.animais', rotulo: 'animais', pai: 'seres', ordem: 2 },
  { codigo: 'objetos', rotulo: 'Objetos', pai: null, ordem: 3 },
]
const nos: NoDaLista[] = [
  { id: 'GL-1', rotulo: 'leão', objetos: 3, faceta: 'seres.animais' },
  { id: 'GL-2', rotulo: 'figura', objetos: 2, faceta: 'seres' },
  { id: 'GL-3', rotulo: 'figura caminhando', objetos: 1, faceta: 'seres', pai: 'GL-2' },
  { id: 'GL-4', rotulo: 'vaso', objetos: 1, faceta: 'objetos' },
]
const termos = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('a.arvore-termo')).map((a) => a.textContent)

beforeEach(() => localStorage.clear())

it('os termos sem subfaceta ficam em «outros termos de Seres», com a contagem, no nível das subfacetas', async () => {
  render(
    <MemoryRouter>
      <GlossarioPorFacetas nos={nos} facetas={facetas} busca="" />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: /^Seres/ }))
  const outros = screen.getByRole('button', { name: /^outros termos de Seres/ })
  expect(outros).toHaveAttribute('aria-expanded', 'false')
  expect(outros).toHaveTextContent('2')
  expect(outros.closest('.arvore-grupo')).toHaveAttribute('data-nivel', '1')
  expect(termos()).toEqual([])
  await userEvent.click(outros)
  expect(termos()).toEqual(['figura'])
  await userEvent.click(screen.getByRole('button', { name: 'Abrir figura' }))
  expect(termos()).toEqual(['figura', 'figura caminhando'])
})

it('numa faceta sem subfacetas, os termos ficam direto nela, sem «outros termos»', async () => {
  render(
    <MemoryRouter>
      <GlossarioPorFacetas nos={nos} facetas={facetas} busca="" />
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: /^Objetos/ }))
  expect(screen.queryByRole('button', { name: /^outros termos/ })).toBeNull()
  expect(termos()).toEqual(['vaso'])
})
