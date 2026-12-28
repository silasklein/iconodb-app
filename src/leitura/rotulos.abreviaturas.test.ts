import { describe, expect, it } from 'vitest'
import { livroComVolume, marcaDoLivro, marcasDasObras, pecaNoLivro, volumeNoLivro } from './rotulos'
import { partesDaFonte } from '../item/rotulos'

describe('as abreviaturas dos livros (pedidos do usuário, 27/12/2026)', () => {
  it.each([
    ['HERRMANN', '1994', '1994, nº 24', 'ÄAPI I, nº 24', 'ÄAPI', 'I, nº 24'],
    ['HERRMANN', '2007', '2007, nº 3', 'ÄAPI 2007, nº 3', 'ÄAPI', '2007, nº 3'],
    ['HERRMANN', '2016', '2016, nº 120', 'ÄAPI IV, nº 120', 'ÄAPI', 'IV, nº 120'],
    ['MESHORER', '1999', '1999, nº 40', 'SC 40', 'SC', '40'],
    ['MESHORER', '1999', '1999, IC3', 'SC IC3', 'SC', 'IC3'],
    ['MESHORER', '1999', '1999, p. 57, fig. b', 'SC, p. 57, fig. b', 'SC', 'p. 57, fig. b'],
    ['FREVEL', '2014', '2014, cap. 9, fig. 28', 'RRY, cap. 9, fig. 28', 'RRY', 'cap. 9, fig. 28'],
    ['KEEL', '1972', '1972, fig. 9', 'AOBP, fig. 9', 'AOBP', 'fig. 9'],
    ['KEEL', '2007', '2007, fig. 9', 'Keel 2007, fig. 9', 'Keel', '2007, fig. 9'],
    ['ERLICH', '2009', '2009, fig. 9', 'AHP, fig. 9', 'AHP', 'fig. 9'],
    ['LEITH', '1997', '1997, WD 7', 'WD 7', 'Leith 1997', 'WD 7'],
    ['LEITH', '1997', '1997, GR-A', 'Leith 1997, GR-A', 'Leith', '1997, GR-A'],
    ['LEITH', '2000', '2000, pl. 3', 'Leith 2000, pr. 3', 'Leith', '2000, pr. 3'],
    ['NUNN', '', 'Gl. 12', 'Nunn Gl. 12', 'Nunn', 'Gl. 12'],
    ['YAV', 'I', 'I Fig. 1.1', 'YAV I fig. 1.1', 'YAV', 'I fig. 1.1'],
    ['YAV', 'II', 'Pl. 3', 'YAV II pr. 3', 'YAV', 'II pr. 3'],
  ])('%s %s: %s', (sigla, volume, apelido, inteiro, livro, resto) => {
    expect(pecaNoLivro(sigla, volume, apelido)).toBe(inteiro)
    expect(partesDaFonte(inteiro, sigla)).toEqual({ sigla: livro, resto })
  })
  it('o livro com o volume, a marca na ficha e o seletor dos volumes', () => {
    expect([livroComVolume('HERRMANN', '2006'), livroComVolume('MESHORER', '1999'), livroComVolume('FREVEL', '2014'), livroComVolume('IPIAO', 'IV'), livroComVolume('GGG', '')]).toEqual(['ÄAPI III', 'SC', 'RRY', 'IPIAO IV', 'GGG'])
    expect([marcaDoLivro('HERRMANN'), marcaDoLivro('MESHORER'), marcaDoLivro('FREVEL')]).toEqual(['ÄAPI', 'SC', 'RRY'])
    expect([volumeNoLivro('HERRMANN', '1994'), volumeNoLivro('HERRMANN', '2007'), volumeNoLivro('KEEL', '1972'), volumeNoLivro('KEEL', '2007'), volumeNoLivro('MAQII', '')]).toEqual(['I', '2007', 'AOBP', '2007', 'II'])
    expect([livroComVolume('KEEL', '1972'), livroComVolume('KEEL', '2007'), livroComVolume('ERLICH', '2009'), livroComVolume('LEITH', '1997')]).toEqual(['AOBP', 'Keel 2007', 'AHP', 'Leith 1997'])
    expect([...marcasDasObras([{ publicacao: 'KEEL', origem: 'AOBP, fig. 9' }, { publicacao: 'IPIAO', origem: 'IPIAO I: 3' }])]).toEqual([['KEEL', 'AOBP']])
    expect([...marcasDasObras([{ publicacao: 'KEEL', origem: 'Keel 2007, fig. 9' }])]).toEqual([])
  })
})
