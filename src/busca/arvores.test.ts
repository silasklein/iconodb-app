import { CLASSES } from '../banco/classes'
import { alternarNaArvore, nomeDoGrupo, paiDoValor } from './arvores'

const pai = (v: string) => ({ megido: 'levante-sul', laquis: 'levante-sul', mari: 'levante-norte' })[v]

describe('as listas com um nível dentro', () => {
  it('cada material e cada livro da Bíblia tem o seu grupo; a argila fica em cima', () => {
    expect(paiDoValor('material', 'basalto')).toBe('fam-pedra')
    expect(paiDoValor('material', 'argila')).toBeUndefined()
    expect(nomeDoGrupo('material', 'fam-metal')).toBe('Metal')
    expect(nomeDoGrupo('biblia', paiDoValor('biblia', 'Gn')!)).toBe('Pentateuco')
    for (const c of CLASSES) expect(paiDoValor('classe', c.codigo)).toBe(c.pai)
  })

  it('as escritas semíticas de Figueras 2013 ficam dentro da alfabética semítica; a latina, em cima', () => {
    for (const e of ['quadrada', 'nabateia', 'palmirena', 'safaitica', 'samaritana', 'siriaca']) expect(paiDoValor('escrita', e)).toBe('alfabetica')
    expect(paiDoValor('escrita', 'latina')).toBeUndefined()
  })

  it('marcar o de cima tira os de dentro; marcar um de dentro estreita a ele; o resto da lista fica', () => {
    const f = alternarNaArvore({ sitio: ['megido', 'mari'], periodo: ['F2'] }, 'sitio', 'levante-sul', pai)
    expect(f).toEqual({ sitio: ['mari', 'levante-sul'], periodo: ['F2'] })
    expect(alternarNaArvore(f, 'sitio', 'laquis', pai).sitio).toEqual(['mari', 'laquis'])
    expect(alternarNaArvore({ sitio: ['megido'] }, 'sitio', 'laquis', pai).sitio).toEqual(['megido', 'laquis'])
  })

  it('com mais níveis: marcar um tira os de cima e os de dentro dele, e deixa os irmãos', () => {
    const paiDe = (v: string) => ({ 'selo-estampar': 'selo', escaraboide: 'selo-estampar', placa: 'selo-estampar', 'escaraboide.II': 'escaraboide', 'escaraboide.I': 'escaraboide' })[v]
    expect(alternarNaArvore({ classe: ['selo'] }, 'classe', 'escaraboide.II', paiDe).classe).toEqual(['escaraboide.II'])
    expect(alternarNaArvore({ classe: ['escaraboide.II', 'placa'] }, 'classe', 'escaraboide.I', paiDe).classe).toEqual(['escaraboide.II', 'placa', 'escaraboide.I'])
    expect(alternarNaArvore({ classe: ['escaraboide.II', 'placa', 'moeda'] }, 'classe', 'selo', paiDe).classe).toEqual(['moeda', 'selo'])
  })

  it('tocar de novo desmarca', () => {
    expect(alternarNaArvore({ sitio: ['levante-sul'] }, 'sitio', 'levante-sul', pai).sitio ?? []).toEqual([])
  })
})
