/** «Na CSSL» na Busca, sobre o pacote sintético: o identificador ou o fim do DOI acham o registro e levam ao objeto. */
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from '../banco/cliente'
import { lerTabelaDeFold, usarTabelaDeFold } from '../busca/fold'
import { Busca } from '../telas/Busca'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarTabelaDeFold(lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8'))))
  usarMotor(await bancoDeTeste())
})
afterAll(() => {
  usarTabelaDeFold(null)
  usarMotor(null)
})

const abrir = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Busca />
    </MemoryRouter>,
  )

describe('a CSSL na Busca', () => {
  it('o identificador acha o registro, que leva ao objeto', async () => {
    abrir('/busca?q=Teste-CSSL%202')
    const bloco = await screen.findByRole('region', { name: 'Na CSSL' })
    const link = within(bloco).getByRole('link', { name: 'Teste-CSSL 2' })
    expect(link).toHaveAttribute('href', '/item/F200002')
    expect(within(bloco).getByText('F200002')).toBeInTheDocument()
  })

  it('o fim do DOI acha o registro só citado no texto, que leva ao DOI', async () => {
    abrir('/busca?q=teste-4')
    const bloco = await screen.findByRole('region', { name: 'Na CSSL' })
    expect(within(bloco).getByRole('link', { name: 'Teste-CSSL 4' })).toHaveAttribute('href', 'https://doi.org/10.0000/teste-4')
    expect(within(bloco).getByText('só citado no texto')).toBeInTheDocument()
    expect(screen.queryByText(/Nada encontrado/)).not.toBeInTheDocument()
  })

  it('nada da CSSL: sem o bloco', async () => {
    abrir('/busca?q=leão')
    await screen.findByRole('region', { name: 'Resultados' })
    expect(screen.queryByRole('region', { name: 'Na CSSL' })).toBeNull()
  })
})
