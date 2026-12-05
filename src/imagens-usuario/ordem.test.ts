/** A ordem das imagens de um objeto (27/11/2026), com o IndexedDB de teste. Só ids TESTE. */
import { estadoAtual, registrar } from '../usuario/estado'
import { aplicarOrdem, gravarOrdem, moverImagemPara, ocultarImagem, ocultasDoObjeto, ordemDoObjeto, primeiraDaOrdem, restaurarImagem, voltarAOrdemPadrao } from './ordem'

const img = (id: string, ordinal: number) => ({ id, ordinal })

describe('aplicarOrdem', () => {
  const padrao = [img('TESTE-0001-1', 1), img('CSSL-teste-1', 2), img('IM-a-1', 3)]

  it('sem ordem, a padrão (uma cópia)', () => {
    const r = aplicarOrdem(padrao, null)
    expect(r).toEqual(padrao)
    expect(r).not.toBe(padrao)
    expect(aplicarOrdem(padrao, [])).toEqual(padrao)
  })

  it('as da lista primeiro, na ordem dela; as outras depois, na padrão; o ordinal renumerado', () => {
    const r = aplicarOrdem(padrao, ['IM-a-1', 'CSSL-teste-1'])
    expect(r.map((i) => i.id)).toEqual(['IM-a-1', 'CSSL-teste-1', 'TESTE-0001-1'])
    expect(r.map((i) => i.ordinal)).toEqual([1, 2, 3])
  })

  it('um id que o objeto não tem mais é ignorado; um repetido vale na primeira vez', () => {
    const r = aplicarOrdem(padrao, ['IM-sumiu-1', 'CSSL-teste-1', 'CSSL-teste-1', 'TESTE-0001-1'])
    expect(r.map((i) => i.id)).toEqual(['CSSL-teste-1', 'TESTE-0001-1', 'IM-a-1'])
  })
})

describe('gravar, mover e voltar à padrão', () => {
  it('mover cria a ordem, mover de novo altera, voltar à padrão exclui, mover de novo restaura', async () => {
    const alvo = 'CA90001'
    const ids = ['TESTE-0001-1', 'TESTE-0001-2', 'IM-a-1']
    expect(ordemDoObjeto(estadoAtual(), alvo)).toBeNull()
    expect(await moverImagemPara(alvo, ids, 'IM-a-1', 0)).toEqual({ para: 0, total: 3 })
    expect(ordemDoObjeto(estadoAtual(), alvo)).toEqual(['IM-a-1', 'TESTE-0001-1', 'TESTE-0001-2'])
    expect(estadoAtual().registro('ordem', alvo)?.campos.imagens).toEqual(['IM-a-1', 'TESTE-0001-1', 'TESTE-0001-2'])

    // além do fim fica no fim
    expect(await moverImagemPara(alvo, ['IM-a-1', 'TESTE-0001-1', 'TESTE-0001-2'], 'IM-a-1', 9)).toEqual({ para: 2, total: 3 })
    expect(ordemDoObjeto(estadoAtual(), alvo)).toEqual(['TESTE-0001-1', 'TESTE-0001-2', 'IM-a-1'])

    expect(await voltarAOrdemPadrao(alvo)).toBe(true)
    expect(ordemDoObjeto(estadoAtual(), alvo)).toBeNull()
    expect(await voltarAOrdemPadrao(alvo)).toBe(false)

    // uma escolha nova depois de voltar à padrão vale (o restaurar vai junto)
    await moverImagemPara(alvo, ids, 'TESTE-0001-2', 0)
    expect(ordemDoObjeto(estadoAtual(), alvo)).toEqual(['TESTE-0001-2', 'TESTE-0001-1', 'IM-a-1'])
  })

  it('recusa uma imagem que não é do objeto, um id vazio ou repetido', async () => {
    await expect(moverImagemPara('CA90002', ['TESTE-0001-1'], 'TESTE-0009-1', 0)).rejects.toThrow('não é deste objeto')
    await expect(gravarOrdem('CA90002', ['TESTE-0001-1', 'TESTE-0001-1'])).rejects.toThrow('repetido')
    await expect(gravarOrdem('CA90002', ['TESTE-0001-1', ''])).rejects.toThrow('vazio')
    await expect(gravarOrdem('', ['TESTE-0001-1'])).rejects.toThrow('sem alvo')
    expect(ordemDoObjeto(estadoAtual(), 'CA90002')).toBeNull()
  })

  it('um campo estranho na camada (de outro aparelho) vale como ordem padrão', async () => {
    await registrar('ordem', 'CA90003', 'criar', { imagens: 'TESTE-0001-1' })
    expect(ordemDoObjeto(estadoAtual(), 'CA90003')).toBeNull()
    await registrar('ordem', 'CA90003', 'alterar', { imagens: ['TESTE-0001-1', 3] })
    expect(ordemDoObjeto(estadoAtual(), 'CA90003')).toBeNull()
  })
})

describe('primeiraDaOrdem (a capa)', () => {
  it('a primeira da lista; uma imagem do usuário que o objeto não tem (excluída, ou de outro objeto) é pulada', async () => {
    expect(primeiraDaOrdem(estadoAtual(), 'CA90004')).toBeNull()
    await gravarOrdem('CA90004', ['IM-naoexiste-1', 'TESTE-0001-2', 'TESTE-0001-1'])
    expect(primeiraDaOrdem(estadoAtual(), 'CA90004')).toBe('TESTE-0001-2')
  })
})

describe('remover e restaurar (05/12/2026)', () => {
  it('remover grava só as removidas (sem ordem escolhida); restaurar tira da lista; vale depois de «Ordem padrão»', async () => {
    const alvo = 'CA90009'
    expect(ocultasDoObjeto(estadoAtual(), alvo)).toEqual([])
    await ocultarImagem(alvo, 'IMG-TESTE-0001-1')
    await ocultarImagem(alvo, 'IMG-TESTE-0001-1')   // de novo: nada muda
    expect(ocultasDoObjeto(estadoAtual(), alvo)).toEqual(['IMG-TESTE-0001-1'])
    expect(ordemDoObjeto(estadoAtual(), alvo)).toBeNull()
    await gravarOrdem(alvo, ['CSSL-teste-1', 'IMG-TESTE-0001-1'])
    await ocultarImagem(alvo, 'CSSL-teste-2')
    expect(ordemDoObjeto(estadoAtual(), alvo)).toEqual(['CSSL-teste-1', 'IMG-TESTE-0001-1'])   // a ordem fica
    await voltarAOrdemPadrao(alvo)
    expect(ordemDoObjeto(estadoAtual(), alvo)).toBeNull()
    expect(ocultasDoObjeto(estadoAtual(), alvo)).toEqual(['IMG-TESTE-0001-1', 'CSSL-teste-2'])   // as removidas ficam
    await restaurarImagem(alvo, 'IMG-TESTE-0001-1')
    expect(ocultasDoObjeto(estadoAtual(), alvo)).toEqual(['CSSL-teste-2'])
  })

  it('a capa pula a removida', async () => {
    const alvo = 'CA90010'
    await gravarOrdem(alvo, ['CSSL-teste-1', 'IMG-TESTE-0001-1'])
    expect(primeiraDaOrdem(estadoAtual(), alvo)).toBe('CSSL-teste-1')
    await ocultarImagem(alvo, 'CSSL-teste-1')
    expect(primeiraDaOrdem(estadoAtual(), alvo)).toBe('IMG-TESTE-0001-1')
  })
})
