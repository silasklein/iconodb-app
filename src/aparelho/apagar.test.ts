import { usarArmazemDasImagens, usarCacheDasImagens } from '../imagens-usuario/local'
import { adicionarImagem } from '../imagens-usuario/operacoes'
import { armazemMemoria } from '../pacote/armazem'
import { cacheMemoria } from '../pacote/imagens'
import { eventosLocaisNaoEnviados, marcarEnviados } from '../usuario/armazem'
import { registrar } from '../usuario/estado'
import { processadaFalsa } from '../../tests/suporte/imagensDeTeste'
import { apagarSePedido, haPedidoDeApagar, oQueSoEstaAqui, pedirParaApagar, podeApagar, resultadoDeApagar } from './apagar'

const enviarTudo = async () => marcarEnviados((await eventosLocaisNaoEnviados()).map((e) => e.id))

describe('apagar os dados deste aparelho', () => {
  beforeEach(() => {
    localStorage.clear()
    usarArmazemDasImagens(armazemMemoria())
    usarCacheDasImagens(cacheMemoria())
  })
  afterEach(() => {
    usarArmazemDasImagens(undefined)
    usarCacheDasImagens(undefined)
  })

  it('uma alteração por enviar, ou um texto guardado às pressas, impede; um rascunho só é contado', async () => {
    await registrar('nota', 'NT-TESTE-1', 'criar', { texto: 'TESTE' })
    expect((await oQueSoEstaAqui()).alteracoes).toBeGreaterThan(0)
    await enviarTudo()
    expect(podeApagar(await oQueSoEstaAqui())).toBe(true)

    localStorage.setItem('iconodb:emergencia:x', '{}')
    expect(podeApagar(await oQueSoEstaAqui())).toBe(false)
    localStorage.clear()
    localStorage.setItem('iconodb:nova-hipotese:CA00001', '{}')
    localStorage.setItem('iconodb:novo-sitio', '{}')
    localStorage.setItem('iconodb:sanfonas', '{}')
    const aqui = await oQueSoEstaAqui()
    expect(aqui.rascunhos).toBe(2)
    expect(podeApagar(aqui)).toBe(true)
  })

  it('uma imagem que ainda não subiu impede, mesmo com todas as alterações enviadas', async () => {
    await adicionarImagem({ objeto: 'CA00001' }, processadaFalsa(), { tipo: 'tons', legenda: '', credito: 'foto própria', principal: false })
    await enviarTudo()
    const aqui = await oQueSoEstaAqui()
    expect(aqui).toMatchObject({ alteracoes: 0, imagens: 1 })
    expect(podeApagar(aqui)).toBe(false)
  })

  it('o pedido vale uma vez só, e a conferência se repete na hora de apagar', async () => {
    expect(await apagarSePedido()).toBe('nada-a-fazer')
    const recarregar = vi.fn()
    pedirParaApagar(recarregar)
    expect(recarregar).toHaveBeenCalledOnce()
    expect(haPedidoDeApagar()).toBe(true)
    await registrar('nota', 'NT-TESTE-2', 'criar', { texto: 'TESTE' })
    expect(await apagarSePedido()).toBe('ha-por-enviar')
    expect(resultadoDeApagar()).toBe('ha-por-enviar')
    expect(haPedidoDeApagar()).toBe(false)
    expect((await eventosLocaisNaoEnviados()).length).toBeGreaterThan(0)
  })
})
