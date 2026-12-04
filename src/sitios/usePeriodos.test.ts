import { describe, expect, it } from 'vitest'
import type { Classe } from '../banco/classes'
import { nasClasses, nomesDasClasses } from './usePeriodos'

const objetos: { numero: string; tipo: string | null }[] = [
  { numero: 'BT00537', tipo: null },
  { numero: 'F200353', tipo: null },
  { numero: 'G1', tipo: null },
]
const mapa = new Map<string, Classe>([
  ['BT00537', 'selo-estampar'],
  ['G1', 'estatueta'],
])

describe('nasClasses', () => {
  it('sem classe marcada, devolve todos', () => {
    expect(nasClasses(objetos, [], mapa)).toHaveLength(3)
  })
  it('enquanto as classes carregam, devolve todos', () => {
    expect(nasClasses(objetos, ['sem'], null)).toHaveLength(3)
  })
  it('«sem classe» devolve só os objetos sem classe, não os selos do mesmo sítio', () => {
    expect(nasClasses(objetos, ['sem'], mapa).map((o) => o.numero)).toEqual(['F200353'])
  })
  it('uma classe devolve só os seus objetos', () => {
    expect(nasClasses(objetos, ['estatueta'], mapa).map((o) => o.numero)).toEqual(['G1'])
  })
  it('nomeia as classes marcadas', () => {
    expect(nomesDasClasses(['sem'])).not.toBe('')
  })
})
