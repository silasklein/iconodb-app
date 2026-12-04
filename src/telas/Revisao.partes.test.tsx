/**
 * A Revisão em duas partes (auditoria de UI de 04/12/2026, R-1, R-2): «Afeta a leitura», aberta; «Controle do processamento»,
 * recolhida; cada fila com rótulo em português e a linha que explica. Dados sintéticos.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Revisao } from './Revisao'

vi.mock('../pacote/local', async (original) => {
  const real = await original<typeof import('../pacote/local')>()
  return { ...real, lerEstado: vi.fn(async (armazem?: Parameters<typeof real.lerEstado>[0]) => (await real.lerEstado(armazem).catch(() => null)) ?? ({ schema: 5 } as never)) }
})
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

beforeAll(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  await executar("INSERT INTO pub_TESTE.review_queue (entity, entity_id, reason, detail) VALUES ('passage', 'PA-TESTE-0001-cat-1', 'ao_sem_anterior', 'a.O. 12')")
  await executar("INSERT INTO pub_TESTE.review_queue (entity, entity_id, reason, detail) VALUES ('passage', 'PA-TESTE-0001-cat-1', 'divergencia_markitdown', 'Testtext')")
})
afterAll(() => usarMotor(null))
beforeEach(() => instalarMatchMedia(375))

it('as filas de controle ficam recolhidas, com a contagem; abertas, com o rótulo em português e a linha que explica', async () => {
  render(
    <MemoryRouter initialEntries={['/revisao']}>
      <Revisao />
    </MemoryRouter>,
  )
  const leitura = await screen.findByRole('list', { name: 'Casos por tipo' })
  expect(within(leitura).queryByText(/a\.O\./)).toBeNull()
  const botao = screen.getByRole('button', { name: /^Controle do processamento/ })
  expect(botao).toHaveAttribute('aria-expanded', 'false')
  expect(botao).toHaveTextContent('2 filas · 2 casos')
  await userEvent.click(botao)
  const controle = screen.getByRole('list', { name: 'Casos de controle do processamento' })
  expect(within(controle).getByText('Citações «a.O.» sem a anterior')).toBeInTheDocument()
  expect(within(controle).getByText('Diferenças entre duas leituras do PDF')).toBeInTheDocument()
  expect(within(controle).getByText(/segunda leitura do mesmo PDF/)).toBeInTheDocument()
  expect(within(controle).queryByText(/MarkItDown/)).toBeNull()
})
