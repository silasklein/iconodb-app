/**
 * As obras citadas só no texto do registro da CSSL («Baines 1985», na descrição do Azor 1), na Bibliografia da peça (aprovado em
 * 23/12/2026, 23:07), sobre o pacote sintético com três remissões: duas à mesma obra e uma à obra que já está na bibliografia.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const U1 = '0000C551-0000-4000-8000-000000000001'
const REMISSOES = `INSERT INTO cssl_remissao VALUES
  ('${U1}', 'iconografia', 'original', 4, 13, '/obra/BIB-900090', 'Obra Imaginária 2010'),
  ('${U1}', 'iconografia', 'original', 18, 23, '/obra/BIB-990001', 'Obra Teste 2030'),
  ('${U1}', 'iconografia', 'original', 32, 38, '/obra/BIB-900090', 'Obra Imaginária 2010');`

/** A página da peça, com a Bibliografia aberta. */
async function abrir() {
  render(
    <MemoryRouter initialEntries={['/item/PE00005']}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
  await userEvent.click(await screen.findByRole('button', { name: /^Bibliografia/ }))
  return screen.getByRole('region', { name: 'Bibliografia' })
}

beforeEach(() => instalarMatchMedia(1400))
afterEach(() => usarMotor(null))

it('a obra citada só na descrição aparece uma vez, com o link; a que já está na bibliografia não se repete', async () => {
  usarMotor(await bancoDeTeste({ raiz: await pacoteComSql({ cssl: REMISSOES }) }))
  const grupo = within(await abrir()).getByRole('region', { name: 'Citadas na descrição' })
  const obras = within(grupo).getAllByRole('listitem')
  expect(obras).toHaveLength(1)
  expect(within(obras[0]!).getByRole('link', { name: 'Imaginária 2010' })).toHaveAttribute('href', '/obra/BIB-900090')
  expect(obras[0]).toHaveTextContent('Selos sonhados no planalto fictício')
})

it('sem citação nos textos, o grupo não aparece', async () => {
  usarMotor(await bancoDeTeste())
  const bibliografia = await abrir()
  expect(within(bibliografia).getAllByText(/Teste 1997/).length).toBeGreaterThan(0)
  expect(within(bibliografia).queryByRole('region', { name: 'Citadas na descrição' })).toBeNull()
})
