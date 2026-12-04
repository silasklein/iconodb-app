/**
 * Mesclar verbetes do glossário (04/12/2026, design docs/superpowers/specs/2026-12-04-mesclar-verbetes-design.md): o campo
 * `mescladoEm` no registro do verbete que sai, o destino pela cadeia, os absorvidos, o desfazer e a sugestão de qual fica.
 */
import { ev, A, B } from '../../tests/suporte/eventosDeTeste'
import { estadoAtual } from '../usuario/estado'
import { fundir } from '../usuario/fusao'
import { mesclasDoGlossario, sugestaoDeQualFica } from './mesclas'
import { desfazerMesclaDoVerbete, mesclarVerbetes } from './operacoes'

const alterar = (ap: string, seq: number, reg: string, campos: Record<string, unknown>) => ev({ ap, seq, tipo: 'verbete', reg, op: 'alterar', campos: campos as never })

describe('mesclasDoGlossario', () => {
  it('sem mescla: cada verbete é o próprio destino, sem absorvidos', () => {
    const m = mesclasDoGlossario(fundir([alterar(A, 1, 'GL-900001', { formaEmUso: 'x' })]))
    expect(m.destino('GL-900001')).toBe('GL-900001')
    expect(m.absorvidos('GL-900001')).toEqual([])
    expect(m.mapa.size).toBe(0)
  })

  it('a cadeia leva ao fim; o destino reúne os diretos e os indiretos, em ordem', () => {
    const m = mesclasDoGlossario(fundir([alterar(A, 1, 'GL-900008', { mescladoEm: 'GL-900002' }), alterar(A, 2, 'GL-900002', { mescladoEm: 'GL-900001' })]))
    expect(m.destino('GL-900008')).toBe('GL-900001')
    expect(m.destino('GL-900002')).toBe('GL-900001')
    expect(m.absorvidos('GL-900001')).toEqual(['GL-900002', 'GL-900008'])
    expect(m.mesclouEm('GL-900008')).toBe('GL-900002')
    expect([...m.mapa]).toEqual([
      ['GL-900002', 'GL-900001'],
      ['GL-900008', 'GL-900001'],
    ])
  })

  it('null desfaz; consigo mesmo, um valor que não é GL e um verbete seu excluído não mesclam', () => {
    const m = mesclasDoGlossario(
      fundir([
        alterar(A, 1, 'GL-900008', { mescladoEm: 'GL-900002' }),
        alterar(A, 2, 'GL-900008', { mescladoEm: null }),
        alterar(A, 3, 'GL-900003', { mescladoEm: 'GL-900003' }),
        alterar(A, 4, 'GL-900004', { mescladoEm: 'x' }),
        ev({ ap: A, seq: 5, tipo: 'verbete', reg: 'GL-aaaaaaaa-1', op: 'criar', campos: { forma: 'termo', status: 'proposed', mescladoEm: 'GL-900001' } }),
        ev({ ap: A, seq: 6, tipo: 'verbete', reg: 'GL-aaaaaaaa-1', op: 'excluir' }),
      ]),
    )
    expect(m.mapa.size).toBe(0)
  })

  it('um círculo (dois aparelhos) não mescla ninguém do círculo; quem leva a ele fica no último antes do círculo', () => {
    const m = mesclasDoGlossario(
      fundir([alterar(A, 1, 'GL-900001', { mescladoEm: 'GL-900002' }), alterar(B, 1, 'GL-900002', { mescladoEm: 'GL-900001' }), alterar(A, 2, 'GL-900008', { mescladoEm: 'GL-900001' })]),
    )
    expect(m.destino('GL-900001')).toBe('GL-900001')
    expect(m.destino('GL-900002')).toBe('GL-900002')
    expect(m.destino('GL-900008')).toBe('GL-900001')
    expect(m.absorvidos('GL-900001')).toEqual(['GL-900008'])
  })
})

describe('sugestaoDeQualFica', () => {
  it('o de mais objetos; empate: o dos livros; depois o menor número', () => {
    expect(sugestaoDeQualFica({ id: 'GL-002156', objetos: 0 }, { id: 'GL-002236', objetos: 10 })).toBe('GL-002236')
    expect(sugestaoDeQualFica({ id: 'GL-aaaaaaaa-1', objetos: 1 }, { id: 'GL-900002', objetos: 1 })).toBe('GL-900002')
    expect(sugestaoDeQualFica({ id: 'GL-900009', objetos: 1 }, { id: 'GL-900002', objetos: 1 })).toBe('GL-900002')
  })
})

describe('mesclarVerbetes e desfazerMesclaDoVerbete (um evento cada, no registro do que sai)', () => {
  it('grava mescladoEm e o desfaz com null', async () => {
    await mesclarVerbetes('GL-900002', 'GL-900008')
    expect(estadoAtual().registro('verbete', 'GL-900008')!.campos.mescladoEm).toBe('GL-900002')
    expect(mesclasDoGlossario(estadoAtual()).destino('GL-900008')).toBe('GL-900002')
    await desfazerMesclaDoVerbete('GL-900008')
    expect(estadoAtual().registro('verbete', 'GL-900008')!.campos.mescladoEm).toBeNull()
  })

  it('recusa consigo mesmo, um id que não é verbete e mesclar num que já saiu', async () => {
    await expect(mesclarVerbetes('GL-900002', 'GL-900002')).rejects.toThrow()
    await expect(mesclarVerbetes('CA00001', 'GL-900002')).rejects.toThrow()
    await mesclarVerbetes('GL-900002', 'GL-900008')
    await expect(mesclarVerbetes('GL-900008', 'GL-900001')).rejects.toThrow(/já foi mesclado/)
    await desfazerMesclaDoVerbete('GL-900008')
  })
})
