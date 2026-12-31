import { describe, expect, it } from 'vitest'
import { editioPrincepsPrimeiro } from './base'

describe('a primeira edição da peça antes dos outros livros (31/12/2026)', () => {
  const l = (publication: string, id: string) => ({ publication, id })
  it('Yavneh vem primeiro; os outros ficam na ordem deles', () => {
    expect(editioPrincepsPrimeiro([l('IPIAO', 'a'), l('MAQII', 'b'), l('YAV', 'c'), l('GGG', 'd')]).map((x) => x.id)).toEqual(['c', 'a', 'b', 'd'])
  })
  it('sem Yavneh, nada muda', () => {
    expect(editioPrincepsPrimeiro([l('IPIAO', 'a'), l('GGG', 'b')]).map((x) => x.id)).toEqual(['a', 'b'])
  })
})
