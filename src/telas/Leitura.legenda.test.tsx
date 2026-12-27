/** O rótulo da legenda na leitura (27/12/2026): nas publicações do usuário, leva à figura inteira, ampliada. Só dados TESTE. */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { RotuloDaLegenda } from './Leitura'

const t = (id: string) => ({ id }) as unknown as Parameters<typeof RotuloDaLegenda>[0]['t']
const mostrar = (id: string) => render(<MemoryRouter><RotuloDaLegenda t={t(id)} referencias={[]} /></MemoryRouter>)

it('a figura de uma publicação dele abre inteira', () => {
  mostrar('PA-KLEIN-2099c-Fig11.3-cap-1')
  expect(screen.getByRole('link', { name: 'Fig. 11.3, inteira' })).toHaveAttribute('href', '/imagem/IMG-KLEIN-2099c-Fig11.3-1')
})

it('a de outro livro continua «Legenda», sem link', () => {
  mostrar('PA-TESTE-1-cap-1')
  expect(screen.getByText('Legenda')).toBeInTheDocument()
  expect(screen.queryByRole('link')).toBeNull()
})
