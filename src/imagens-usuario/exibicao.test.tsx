import { act, renderHook, waitFor } from '@testing-library/react'
import { aparelhoAtual } from '../usuario/aparelho'
import { trocarDeAparelho } from '../usuario/diarioLocal'
import type { Imagem } from '../banco/tipos'
import { comAsDosLigados, useEsteAparelho } from './exibicao'
import type { ImagemDoUsuario } from './registro'

/** Um `aparelhoAtual` que o teste pode segurar (a resposta chega só quando o teste a solta). */
const controle = vi.hoisted(() => ({ segurar: null as null | Promise<{ id: string; nome: string }> }))
vi.mock('../usuario/aparelho', async (original) => {
  const m = await original<typeof import('../usuario/aparelho')>()
  return { ...m, aparelhoAtual: (() => controle.segurar ?? m.aparelhoAtual()) as typeof m.aparelhoAtual }
})

describe('useEsteAparelho (A-23)', () => {
  it('depois de trocarDeAparelho, a tela montada passa a ter o id novo (sem recarregar a página)', async () => {
    const antes = (await aparelhoAtual()).id
    const { result } = renderHook(() => useEsteAparelho())
    await waitFor(() => expect(result.current).toBe(antes))
    let para = ''
    await act(async () => {
      para = (await trocarDeAparelho()).para
    })
    expect(para).not.toBe(antes)
    await waitFor(() => expect(result.current).toBe(para))
    // E uma tela montada depois também.
    const { result: depois } = renderHook(() => useEsteAparelho())
    await waitFor(() => expect(depois.current).toBe(para))
  })

  // Revisão 1 da Tarefa 17a (m4): um pedido do id ainda em voo na troca não pode gravar o id antigo depois dela.
  it('a resposta atrasada de um pedido feito antes da troca é descartada (o id antigo não volta)', async () => {
    const { avisarTrocaDeAparelho } = await import('../usuario/aparelho')
    // Uma troca antes, para começar sem nada guardado.
    act(() => avisarTrocaDeAparelho())
    let soltarVelho!: (a: { id: string; nome: string }) => void
    controle.segurar = new Promise((ok) => (soltarVelho = ok))
    const { result } = renderHook(() => useEsteAparelho())
    expect(result.current).toBeNull()
    // A troca acontece com o pedido em voo; a tela pede de novo e recebe o id novo.
    controle.segurar = Promise.resolve({ id: 'idnovo01', nome: 'Mac' })
    act(() => avisarTrocaDeAparelho())
    await waitFor(() => expect(result.current).toBe('idnovo01'))
    // Agora a resposta velha chega: nem a tela montada nem uma montada depois voltam ao id antigo.
    await act(async () => {
      soltarVelho({ id: 'idvelho1', nome: 'Mac' })
      await Promise.resolve()
    })
    expect(result.current).toBe('idnovo01')
    controle.segurar = null
    const { result: depois } = renderHook(() => useEsteAparelho())
    expect(depois.current).toBe('idnovo01')
  })
})

describe('comAsDosLigados: as imagens do objeto SKC ligado à peça (24/12/2026)', () => {
  const doPacote = (id: string, modo: 'traco' | 'tons') => ({ id, itemId: 'X', ordinal: 1, display_mode: modo }) as unknown as Imagem
  const minha = (id: string, tipo: 'traco' | 'tons') => ({ id, alvo: 'OB-testeaaa-1', tipo, credito: '', legenda: '' }) as unknown as ImagemDoUsuario
  const ids = (l: { id: string }[]) => l.map((i) => i.id)
  const ligadas = [minha('IM-a', 'tons'), minha('IM-b', 'traco')]

  it('a peça que só tem figuras das publicações dele começa pelo desenho do objeto; as fotos vão para o fim', () => {
    const r = comAsDosLigados([doPacote('IMG-KLEIN-2099x-f1-1', 'traco'), doPacote('IMG-KLEIN-2099x-f1-2', 'tons')], ligadas)
    expect(ids(r)).toEqual(['IM-b', 'IMG-KLEIN-2099x-f1-1', 'IMG-KLEIN-2099x-f1-2', 'IM-a'])
    expect(r.map((i) => i.ordinal)).toEqual([1, 2, 3, 4])
  })
  it('a peça de um livro ou da CSSL continua a abrir na imagem dela', () => {
    expect(ids(comAsDosLigados([doPacote('TESTE-1', 'traco')], ligadas))).toEqual(['TESTE-1', 'IM-a', 'IM-b'])
  })
  it('sem objeto ligado, nada muda', () => {
    expect(ids(comAsDosLigados([doPacote('TESTE-1', 'traco')], []))).toEqual(['TESTE-1'])
  })
})
