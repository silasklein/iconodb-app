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
  it('raízes e filhos em ordem alfabética; a interpretação não entra na árvore do motivo', () => {
    const a = arvoreDe([
      no('deusa', 239, { pai: null }),
      no('deusa nua', 143, { pai: 'deusa', relacao: 'generica' }),
      no('deusa alada', 28, { pai: 'deusa', relacao: 'generica' }),
      no('tradição', 1, { pai: 'deusa nua', relacao: 'interpreta' }),
      no('deus', 119),
    ])
    expect(a.raizes).toEqual(['deus', 'deusa', 'tradição'])
    expect(a.filhos.get('deusa')).toEqual(['deusa alada', 'deusa nua'])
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
    // em ordem alfabética, com «Interpretações» no fim
    expect(grupos.map((g) => [g.codigo, g.termos])).toEqual([
      ['posturas', 1],
      ['seres', 2],
      ['interpretacoes', 1],
    ])
    expect(grupos[1]!.subfacetas[0]!.arvore.raizes).toEqual(['deusa'])
    expect(grupos[1]!.subfacetas[0]!.arvore.filhos.get('deusa')).toEqual(['deusa nua'])
    expect(grupos[2]!.arvore.raizes).toEqual(['tradição'])
    expect(semFaceta.raizes).toEqual(['faceta desconhecida', 'solto'])
    // nada se perde: todo termo está em alguma árvore
    const contados = grupos.reduce((n, g) => n + g.termos, 0) + semFaceta.termos
    expect(contados).toBe(6)
  })
})

describe('a ordem alfabética', () => {
  it('sem distinguir acentos nem maiúsculas; subfacetas também; «Interpretações» no fim', () => {
    const a = arvoreDe([no('Éfeso', 1), no('esfinge', 9), no('águia', 2), no('Baal', 5)])
    expect(a.raizes).toEqual(['águia', 'Baal', 'Éfeso', 'esfinge'])
    const { grupos } = gruposPorFaceta(
      [],
      [
        { codigo: 'seres', rotulo: 'Seres', pai: null, ordem: 0 },
        { codigo: 'seres.humanos', rotulo: 'humanos', pai: 'seres', ordem: 1 },
        { codigo: 'seres.animais', rotulo: 'animais', pai: 'seres', ordem: 2 },
        { codigo: 'interpretacoes', rotulo: 'Interpretações', pai: null, ordem: 3 },
        { codigo: 'cenas', rotulo: 'Cenas e composições', pai: null, ordem: 4 },
      ],
    )
    expect(grupos.map((g) => g.codigo)).toEqual(['cenas', 'seres', 'interpretacoes'])
    expect(grupos[1]!.subfacetas.map((s) => s.codigo)).toEqual(['seres.animais', 'seres.humanos'])
  })
})
