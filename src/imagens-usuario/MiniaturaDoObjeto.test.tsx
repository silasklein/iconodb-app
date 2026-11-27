/** A capa do objeto nas grades segue a ordem escolhida das imagens (27/11/2026), sobre o pacote sintético. */
import { act, render, screen } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { registrar } from '../usuario/estado'
import { MiniaturaDoObjeto } from './MiniaturaDoObjeto'
import { esquecerMiniaturasDaOrdem, miniaturaDaImagemDoPacote } from './ordem'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => usarMotor(await bancoDeTeste()))
afterAll(() => usarMotor(null))
afterEach(() => esquecerMiniaturasDaOrdem())

describe('a capa pela ordem das imagens', () => {
  it('sem ordem, a miniatura do livro; com ordem, a da primeira (do livro ou da CSSL); de volta à padrão, a do livro', async () => {
    render(<MiniaturaDoObjeto numero="CA00001" caminho="imagens/TESTE/TESTE-0001/thumb-1.webp" alt="capa" />)
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp')
    await act(async () => void (await registrar('ordem', 'CA00001', 'criar', { imagens: ['IMG-TESTE-0001-2', 'IMG-TESTE-0001-1'] })))
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-2.webp')
    await act(async () => void (await registrar('ordem', 'CA00001', 'excluir')))
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0001/thumb-1.webp')
  })

  it('a miniatura de uma imagem do pacote pelo id: do livro, da CSSL, ou null', async () => {
    await expect(miniaturaDaImagemDoPacote('IMG-TESTE-0001-2')).resolves.toBe('imagens/TESTE/TESTE-0001/thumb-2.webp')
    await expect(miniaturaDaImagemDoPacote('CSSL-0000C551-0000-4000-8000-000000000001-2')).resolves.toBe('imagens/CSSL/0000C551-0000-4000-8000-000000000001/thumb-2.webp')
    await expect(miniaturaDaImagemDoPacote('IMG-TESTE-9999-1')).resolves.toBeNull()
  })

  it('uma primeira que o pacote não tem mais: vale a capa de sempre', async () => {
    await registrar('ordem', 'CA00002', 'criar', { imagens: ['IMG-TESTE-9999-1'] })
    render(<MiniaturaDoObjeto numero="CA00002" caminho="imagens/TESTE/TESTE-0002/thumb-1.webp" alt="capa" />)
    expect(await screen.findByRole('img', { name: 'capa' })).toHaveAttribute('src', 'blob:imagens/TESTE/TESTE-0002/thumb-1.webp')
  })
})
