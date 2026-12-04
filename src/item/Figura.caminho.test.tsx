/** O caminho do § na voz da figura não repete o de «No livro» (auditoria de UI de 04/12/2026, O-3). Dados sintéticos. */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { DiscutidaEm } from './Figura'

const cita = (numero: number, caminho: string[]) => ({ sigla: 'TESTEG', numero, trechoId: `T-${numero}`, frase: 'Uma frase de teste (Abb. 2).', lingua: 'pt' as const, caminho })

it('o § no caminho de «No livro» fica sem o caminho; o de outro capítulo o mantém', () => {
  render(
    <MemoryRouter>
      <DiscutidaEm
        citacoes={[cita(11, ['TESTEG', 'III. Capítulo de teste', '1. Seção de teste']), cita(194, ['TESTEG', 'VIII. Outro capítulo', '4. Outra seção'])]}
        caminhoDoNoLivro="III. Capítulo de teste › 1. Seção de teste"
      />
    </MemoryRouter>,
  )
  expect(screen.queryByText('III. Capítulo de teste › 1. Seção de teste')).toBeNull()
  expect(screen.getByText('VIII. Outro capítulo › 4. Outra seção')).toBeInTheDocument()
})
