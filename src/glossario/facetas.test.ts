import { describe, expect, it } from 'vitest'
import type { FacetaDoGlossario } from '../banco/tipos'
import { arvoreDe, caminhoAte, gruposPorFaceta, type NoDaLista } from './facetas'

const no = (id: string, objetos: number, extra: Partial<NoDaLista> = {}): NoDaLista => ({ id, rotulo: id, objetos, ...extra })

const FACETAS: FacetaDoGlossario[] = [
  { codigo: 'seres', rotulo: 'Seres', pai: null, ordem: 0 },
  { codigo: 'seres.divinos', rotulo: 'divinos e demoníacos', pai: 'seres', ordem: 1 },
  { codigo: 'posturas', rotulo: 'Posturas, gestos e ações', pai: null, ordem: 2 },
  { codigo: 'interpretacoes', rotulo: 'Interpretações', pai: null, ordem: 3 },
]

describe('a árvore pela relação com o pai', () => {
  it('raízes e filhos por objetos; a interpretação não entra na árvore do motivo', () => {
    const a = arvoreDe([
      no('deusa', 239, { pai: null }),
      no('deusa nua', 143, { pai: 'deusa', relacao: 'generica' }),
      no('deusa alada', 28, { pai: 'deusa', relacao: 'generica' }),
      no('tradição', 1, { pai: 'deusa nua', relacao: 'interpreta' }),
      no('deus', 119),
    ])
    expect(a.raizes).toEqual(['deusa', 'deus', 'tradição'])
    expect(a.filhos.get('deusa')).toEqual(['deusa nua', 'deusa alada'])
    expect(a.filhos.get('deusa nua')).toBeUndefined()
    expect(a.termos).toBe(5)
  })

  it('o pai fora da lista faz o filho virar raiz; um ciclo não prende nem some com termos', () => {
    const a = arvoreDe([no('x', 1, { pai: 'fora' }), no('a', 2, { pai: 'b' }), no('b', 3, { pai: 'a' })])
    expect(new Set(a.raizes)).toEqual(new Set(['x', 'a']))
    expect(a.filhos.get('a')).toEqual(['b'])
    expect(caminhoAte(a, 'b')).toEqual(['a'])
  })
})

describe('os grupos por faceta', () => {
  it('cada termo cai na sua faceta ou subfaceta; o que não tem faceta fica à parte', () => {
    const { grupos, semFaceta } = gruposPorFaceta(
      [
        no('deusa', 10, { faceta: 'seres.divinos' }),
        no('deusa nua', 5, { faceta: 'seres.divinos', pai: 'deusa', relacao: 'generica' }),
        no('braços erguidos', 3, { faceta: 'posturas' }),
        no('tradição', 1, { faceta: 'interpretacoes', pai: 'deusa nua', relacao: 'interpreta' }),
        no('solto', 0, { faceta: null }),
        no('faceta desconhecida', 0, { faceta: 'xyz' }),
      ],
      FACETAS,
    )
    expect(grupos.map((g) => [g.codigo, g.termos])).toEqual([
      ['seres', 2],
      ['posturas', 1],
      ['interpretacoes', 1],
    ])
    expect(grupos[0]!.subfacetas[0]!.arvore.raizes).toEqual(['deusa'])
    expect(grupos[0]!.subfacetas[0]!.arvore.filhos.get('deusa')).toEqual(['deusa nua'])
    expect(grupos[2]!.arvore.raizes).toEqual(['tradição'])
    expect(semFaceta.raizes).toEqual(['faceta desconhecida', 'solto'])
    // nada se perde: todo termo está em alguma árvore
    const contados = grupos.reduce((n, g) => n + g.termos, 0) + semFaceta.termos
    expect(contados).toBe(6)
  })
})
