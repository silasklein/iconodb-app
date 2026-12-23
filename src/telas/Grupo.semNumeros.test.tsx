/**
 * Passo 4 do plano geral (23/12/2026): a lista das seções que o livro não numera (o número vazio no pacote) fica sem a coluna do
 * número, no celular e no computador. Sobre o pacote sintético, com os números do capítulo 3 da TESTEN tirados.
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Grupo } from './Grupo'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const abrir = async () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/grupo/GR-TESTEN-02']}>
      <Routes>
        <Route path="/grupo/:id" element={<Grupo />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1 })
  return container
}

describe.each([375, 1280])('as seções sem número, a %i px', (largura) => {
  beforeEach(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    instalarMatchMedia(largura)
  })
  afterEach(() => {
    usarMotor(null)
    instalarMatchMedia(375)
  })

  it('com número, a coluna fica', async () => {
    const com = await abrir()
    expect(com.querySelector('.lista-sem-numeros')).toBeNull()
  })

  it('sem nenhum número, a lista fica sem a coluna dele', async () => {
    await executar("UPDATE pub_TESTEN.author_group SET numero = '' WHERE parent_id = 'GR-TESTEN-02'")
    const sem = await abrir()
    expect(sem.querySelector('.lista-sem-numeros')).not.toBeNull()
    expect([...sem.querySelectorAll('.lista-sem-numeros .codigo')].map((x) => x.textContent).filter((x) => /^[A-Z\d]/.test(x ?? '') && x !== 'Todas' && !/^\d+$/.test(x ?? ''))).toEqual([])
  })
})
