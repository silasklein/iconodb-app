import { fonteDeTeste } from '../../tests/suporte/fonteDeTeste'
import { armazemMemoria } from '../pacote/armazem'
import type { Manifesto } from '../pacote/manifesto'
import { esquecerNovidade, procurarAgora, usarProcura } from '../pacote/novidade'
import { usarRegistro } from './atualizacao'
import { vigiarVersoes } from './vigiarVersoes'

const visivel = (v: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('vigiarVersoes', () => {
  const update = vi.fn(async () => undefined as never)
  let parar: () => void
  beforeEach(() => {
    update.mockClear()
    usarRegistro({ waiting: null, update })
    parar = vigiarVersoes()
  })
  afterEach(() => {
    parar()
    usarRegistro(undefined)
    usarProcura(null)
    esquecerNovidade()
    vi.restoreAllMocks()
  })

  it('ao voltar à tela, procura a versão nova do app; ao sair, não', () => {
    visivel('hidden')
    expect(update).not.toHaveBeenCalled()
    visivel('visible')
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('quando os livros do Dropbox pedem um app mais novo, procura-o', async () => {
    const base = fonteDeTeste()
    const fonte = {
      listar: () => base.listar(),
      async baixar(c: string) {
        const m = JSON.parse(new TextDecoder().decode(await base.baixar(c))) as Manifesto
        m.schema = 99
        return new TextEncoder().encode(JSON.stringify(m)).buffer as ArrayBuffer
      },
    }
    usarProcura({ obterFonte: async () => fonte, armazem: armazemMemoria() })
    await procurarAgora()
    expect(update).toHaveBeenCalledTimes(1)
    await procurarAgora()
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('sem service worker ou com a procura a falhar, nada acontece', () => {
    update.mockRejectedValueOnce(new Error('sem rede'))
    visivel('visible')
    usarRegistro(undefined)
    visivel('visible')
    expect(update).toHaveBeenCalledTimes(1)
  })
})
