/** A capa do objeto nas grades segue a ordem escolhida das imagens (27/11/2026), sobre o pacote sintético. */
import { act, render, screen, waitFor } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { registrar } from '../usuario/estado'
import { esquecerCapas } from './capa'
import { MiniaturaDoObjeto } from './MiniaturaDoObjeto'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => usarMotor(await bancoDeTeste()))
afterAll(() => usarMotor(null))
afterEach(() => esquecerCapas())

describe('a capa pela ordem das imagens', () => {
  it('sem ordem, a miniatura do livro; com ordem, a da primeira (do livro ou da CSSL); de volta à padrão, a do livro', async () => {
    render(<MiniaturaDoObjeto numero="CA00001" caminho="imagens/TESTE/TESTE-0001/thumb-1.webp" alt="capa" />)
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp')
    await act(async () => void (await registrar('ordem', 'CA00001', 'criar', { imagens: ['IMG-TESTE-0001-2', 'IMG-TESTE-0001-1'] })))
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-2.webp')
    await act(async () => void (await registrar('ordem', 'CA00001', 'excluir')))
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp')
  })

  it('a imagem removida sai também da miniatura (o selo de Yaʾazanyahu; 31/12/2026)', async () => {
    render(<MiniaturaDoObjeto numero="CA00001" caminho="imagens/TESTE/TESTE-0001/thumb-1.webp" alt="capa" />)
    await act(async () => void (await registrar('ordem', 'CA00001', 'alterar', { ocultas: ['IMG-TESTE-0001-1'] })))
    await waitFor(() => expect(screen.getByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-2.webp'))
    await act(async () => void (await registrar('ordem', 'CA00001', 'alterar', { ocultas: [] })))
    await waitFor(() => expect(screen.getByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp'))
  })

  it('nas capas das Coleções, só desenho: a peça que o usuário fez abrir numa foto fica com a capa de sempre', async () => {
    await registrar('ordem', 'CA00001', 'alterar', { ocultas: ['IMG-TESTE-0001-1'] })
    render(<MiniaturaDoObjeto numero="CA00001" caminho="imagens/TESTE/TESTE-0001/thumb-1.webp" alt="capa" soDesenho />)
    await waitFor(() => expect(screen.getByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp'))
    await registrar('ordem', 'CA00001', 'alterar', { ocultas: [] })
  })

  it('uma primeira que o pacote não tem mais: vale a capa de sempre', async () => {
    await registrar('ordem', 'CA00002', 'criar', { imagens: ['IMG-TESTE-9999-1'] })
    render(<MiniaturaDoObjeto numero="CA00002" caminho="imagens/TESTE/TESTE-0002/thumb-1.webp" alt="capa" />)
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0002/thumb-1.webp')
  })
})
