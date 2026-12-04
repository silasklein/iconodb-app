/**
 * A Bibliografia do objeto agrupada por obra (auditoria de UI de 04/12/2026, O-2): a obra uma vez; embaixo, cada citação dela
 * com a marca da fonte. Dados sintéticos.
 */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Bibliografia } from './Secoes'

const ref = (id: number, sigla: string, bruto: string, obraId: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  sigla,
  itemId: `IT-${id}`,
  categoria: 7,
  bruto,
  curta: null,
  paginas: null,
  obraId,
  resolvida: obraId !== null,
  resolvidaPor: 'auto' as const,
  chicago: obraId ? `Obra de ${obraId}. 1965.` : null,
  chicagoHtml: null,
  hipoteseId: null,
  passagemId: null,
  ...extra,
})

describe('Bibliografia agrupada por obra (O-2)', () => {
  it('a mesma obra citada por dois livros: a forma Chicago uma vez, e as duas citações embaixo, cada uma com a marca', () => {
    render(
      <MemoryRouter>
        <Bibliografia
          referencias={[ref(1, 'IPIAO', 'Autora 1965: 633', 'BIB-1'), ref(2, 'GGG', 'Autora 1965: Fig. 2', 'BIB-1'), ref(3, 'IPIAO', 'Outro 2000: 5', 'BIB-2'), ref(4, 'GGG', 'Sem obra 1900', null)]}
          fonteDe={(r) => r.sigla}
        />
      </MemoryRouter>,
    )
    const obras = document.querySelectorAll('.bibliografia-item > li')
    expect(obras).toHaveLength(3)
    expect(screen.getAllByText('Obra de BIB-1. 1965.')).toHaveLength(1)
    const primeira = obras[0] as HTMLElement
    const citacoes = within(primeira).getByRole('list', { name: 'Citações desta obra' })
    expect(within(citacoes).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Autora 1965: 633IPIAO', 'Autora 1965: Fig. 2GGG'])
    // a não resolvida fica sozinha, sem Chicago
    expect(obras[2]).toHaveTextContent('Sem obra 1900')
    expect(obras[2]!.querySelector('.bibliografia-chicago')).toBeNull()
  })

  it('o campo 8 (o paralelo) diz que está em «Paralelos e relações»', () => {
    render(
      <MemoryRouter>
        <Bibliografia referencias={[ref(1, 'IPIAO', 'Autora 1989: No 42', 'BIB-1', { categoria: 8 })]} />
      </MemoryRouter>,
    )
    expect(screen.getByText('paralelo · ver Paralelos e relações')).toBeInTheDocument()
  })
})
