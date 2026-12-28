/** A ordem das imagens de um objeto (27/11/2026), com o IndexedDB de teste. Só ids TESTE. */
import { estadoAtual, registrar } from '../usuario/estado'
import { aplicarOrdem, mostradasDoObjeto, separarAsDeFora, capaDaMinhaPublicacao, gravarOrdem, moverImagemPara, ocultarImagem, ocultasDoObjeto, ordemDoObjeto, primeiraDaOrdem, restaurarImagem, voltarAOrdemPadrao } from './ordem'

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

  it('o desenho da publicação do usuário vem antes de uma ordem que ainda não o tem; posto na lista, fica onde ela diz (23/12/2026)', () => {
    const p = [img('IMG-KLEIN-2099a-f1-1', 1), img('IMG-KLEIN-2099a-f1-2', 2), img('CSSL-teste-1', 3), img('CSSL-teste-2', 4)]
    expect(aplicarOrdem(p, ['CSSL-teste-2', 'CSSL-teste-1']).map((i) => i.id)).toEqual(['IMG-KLEIN-2099a-f1-1', 'IMG-KLEIN-2099a-f1-2', 'CSSL-teste-2', 'CSSL-teste-1'])
    expect(aplicarOrdem(p, ['CSSL-teste-2', 'IMG-KLEIN-2099a-f1-1']).map((i) => i.id)).toEqual(['CSSL-teste-2', 'IMG-KLEIN-2099a-f1-1', 'IMG-KLEIN-2099a-f1-2', 'CSSL-teste-1'])
    // sem o desenho no começo da ordem padrão (o artigo não o tem), a figura nova vai para o fim, como qualquer outra
    const semDesenho = [img('TESTE-0001-1', 1), img('IMG-KLEIN-2099a-f1-1', 2)]
    expect(aplicarOrdem(semDesenho, ['TESTE-0001-1']).map((i) => i.id)).toEqual(['TESTE-0001-1', 'IMG-KLEIN-2099a-f1-1'])
  })
})

describe('capaDaMinhaPublicacao', () => {
  it('a miniatura do artigo do usuário é a capa até ele pôr uma imagem do artigo na ordem', async () => {
    const caminho = 'imagens/KLEIN/KLEIN-2099a-f1/thumb-1.webp'
    expect(capaDaMinhaPublicacao(estadoAtual(), 'CA90077', caminho)).toBe(true)
    expect(capaDaMinhaPublicacao(estadoAtual(), 'CA90077', 'imagens/TESTE/TESTE-0001/thumb-1.webp')).toBe(false)
    expect(capaDaMinhaPublicacao(estadoAtual(), 'CA90077', null)).toBe(false)
    await gravarOrdem('CA90077', ['CSSL-teste-1'])
    expect(capaDaMinhaPublicacao(estadoAtual(), 'CA90077', caminho)).toBe(true)
    await gravarOrdem('CA90077', ['CSSL-teste-1', 'IMG-KLEIN-2099a-f1-1'])
    expect(capaDaMinhaPublicacao(estadoAtual(), 'CA90077', caminho)).toBe(false)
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

describe('separarAsDeFora: a composta, a de legendas e a repetida (27/12/2026)', () => {
  const img = (id: string, ordinal: number, credito: string, fora?: { motivo: 'composta' | 'legendas' | 'repetida'; fica: string | null }) => ({ id, ordinal, credito, creditoPt: null, ...(fora ? { fora } : {}) })
  const A = img('IMG-KLEIN-TESTE-fA-1', 1, 'SKC TESTE a, fig. 1a · teste', { motivo: 'repetida', fica: 'CSSL-TESTE-1' })
  const B = img('IMG-KLEIN-TESTE-fA-2', 2, 'SKC TESTE a, fig. 1 · teste', { motivo: 'composta', fica: null })
  const C = img('IMG-KLEIN-TESTE-fB-1', 3, 'SKC TESTE b, fig. 7 · teste', { motivo: 'repetida', fica: 'CSSL-TESTE-1' })
  const D = img('CSSL-TESTE-1', 4, '© Teste')
  const E = img('IMG-TESTE-0001-1', 5, 'Teste, nº 1')
  it('a que fica toma o lugar da primeira repetida e diz onde mais saiu; as outras vão para as de fora', () => {
    const r = separarAsDeFora([A, B, C, D, E], [])
    expect(r.imagens.map((i) => [i.id, i.ordinal, i.credito])).toEqual([['CSSL-TESTE-1', 1, '© Teste · também em SKC TESTE a, fig. 1a; SKC TESTE b, fig. 7'], ['IMG-TESTE-0001-1', 2, 'Teste, nº 1']])
    expect(r.ocultas.map((i) => i.id)).toEqual([A.id, B.id, C.id])
  })
  it('a cópia de outro livro diz o livro e o número dela, e não o crédito, que é o da própria imagem que fica (28/12/2026)', () => {
    const X = { ...img('IMG-TESTE-0003-1', 1, 'Teste 1994: No 24', { motivo: 'repetida', fica: 'IMG-TESTEN-24-1' }), itemId: 'TESTE-0003' }
    const Y = { ...img('IMG-TESTEN-24-1', 2, 'desenho'), itemId: 'TESTEN-24' }
    const fonte = (item: string) => (item === 'TESTE-0003' ? 'TESTE IV: 3' : 'TESTEN I, nº 24')
    expect(separarAsDeFora([X, Y], [], [], fonte).imagens.map((i) => i.credito)).toEqual(['desenho · também em TESTE IV: 3'])
  })
  it('sem a que fica à vista (não chegou, ou a pessoa a removeu), fica a primeira repetida: a peça nunca perde o desenho', () => {
    expect(separarAsDeFora([A, B, C, E], []).imagens.map((i) => i.id)).toEqual([A.id, E.id])
    expect(separarAsDeFora([A, B, C, D, E], [D.id]).imagens.map((i) => i.id)).toEqual([A.id, E.id])
    expect(separarAsDeFora([A, B, C, D, E], [D.id, A.id]).imagens.map((i) => i.id)).toEqual([C.id, E.id])
  })
  it('a que a pessoa trouxe de volta aparece; sem nada de fora, a lista é a mesma', () => {
    expect(separarAsDeFora([A, B, D], [], [B.id]).imagens.map((i) => i.id)).toEqual([D.id, B.id])
    expect(separarAsDeFora([D, E], [])).toEqual({ imagens: [D, E], ocultas: [] })
  })
  it('restaurar uma do pacote grava `mostradas`; removê-la de novo e restaurar funciona', async () => {
    await restaurarImagem('TESTE-FORA', B.id, true)
    expect(mostradasDoObjeto(estadoAtual(), 'TESTE-FORA')).toEqual([B.id])
    await ocultarImagem('TESTE-FORA', B.id)
    expect(separarAsDeFora([B, D], ocultasDoObjeto(estadoAtual(), 'TESTE-FORA'), mostradasDoObjeto(estadoAtual(), 'TESTE-FORA')).imagens.map((i) => i.id)).toEqual([D.id])
    await restaurarImagem('TESTE-FORA', B.id, true)
    expect(separarAsDeFora([B, D], ocultasDoObjeto(estadoAtual(), 'TESTE-FORA'), mostradasDoObjeto(estadoAtual(), 'TESTE-FORA')).imagens.map((i) => i.id)).toEqual([B.id, D.id])
  })
})
