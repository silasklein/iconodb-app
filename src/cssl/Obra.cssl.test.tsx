/**
 * A bibliografia da CSSL na Bibliografia do app, sobre o pacote sintético: a obra que só a CSSL cita (`BIB-990001`, origem
 * 'CSSL') aparece na lista; a página dela diz «na CSSL» e lista o objeto do registro que a cita (o TESTEN-G0013, PE00005).
 */
import { screen } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { obra, obras } from '../banco/consultas'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

describe('a bibliografia da CSSL', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    usarFoldDoPacoteSintetico()
  })
  afterAll(() => usarMotor(null))
  beforeEach(() => instalarMatchMedia(1280))

  it('a obra entra na lista com o objeto que a cita pela CSSL', async () => {
    const o = (await obras()).find((x) => x.id === 'BIB-990001')
    expect(o).toMatchObject({ curta: 'Teste 2030', origem: 'CSSL', objetos: 1 })
    const detalhe = await obra('BIB-990001')
    expect(detalhe!.objetos.map((x) => x.numero)).toEqual(['PE00005'])
  })

  it('a página da obra: a referência, «na CSSL» e o objeto', async () => {
    renderizarRota('/obra/BIB-990001')
    expect(await screen.findByRole('heading', { name: 'Teste 2030' })).toBeInTheDocument()
    expect(screen.getByText('Teste, Fulano (2030). Livro de teste da CSSL. Lugar de Teste.')).toBeInTheDocument()
    expect(screen.getByText('Citada como «Teste 2030» na CSSL')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /PE00005/ })).toBeInTheDocument()
  })
})
