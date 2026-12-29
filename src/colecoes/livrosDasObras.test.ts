/** Um quadro por livro nas Coleções (pedido do usuário, 23/12/2026, 22:03): os volumes escolhem-se na página dele. */
import type { FichaDaObra } from '../banco/fichasDasObras'
import { volumeNoLivro } from '../leitura/rotulos'
import { livrosDasObras, type ObraNaTela } from './obrasNaTela'

const obra = (sigla: string, volume: string, ano: string | null, autores: string[], extra: Partial<ObraNaTela> = {}): ObraNaTela => {
  const chave = volume ? `${sigla}-${volume}` : sigla
  return {
    chave,
    sigla,
    volume,
    rotulo: `${sigla} ${volume}`.trim(),
    grupos: [],
    ficha: { autores, livro: { pecas: 383, periodos: new Map([['F2', 200]]) } } as never as FichaDaObra,
    capa: `${chave}.webp`,
    apoio: autores.join(),
    ano,
    pecas: 220,
    periodos: new Map(),
    ...extra,
  }
}

it('os volumes de um livro ficam num quadro: o nome sem o volume, a capa do primeiro, os autores de todos, os anos do primeiro ao último', () => {
  const livros = livrosDasObras([
    obra('IPIAO', 'I', '2005', ['Schroer, Silvia', 'Keel, Othmar']),
    obra('IPIAO', 'II', '2008', ['Schroer, Silvia']),
    obra('IPIAO', 'IV', '2018', ['Schroer, Silvia']),
    obra('GGG', '', '2010', ['Keel, Othmar', 'Uehlinger, Christoph']),
    obra('MAQ', '', '2002', ['Muller, Béatrice']),
    obra('MAQII', '', '2016', ['Muller, Béatrice']),
  ])
  expect(livros.map((l) => [l.chave, l.rotulo, l.capa, l.apoio, l.ano])).toEqual([
    ['IPIAO', 'IPIAO', 'IPIAO-I.webp', 'Schroer, Keel', '2005–2018'],
    ['GGG', 'GGG', 'GGG.webp', 'Keel, Othmar,Uehlinger, Christoph', '2010'],
    ['MAQ', 'MAQ', 'MAQ.webp', 'Muller', '2002–2016'],
  ])
  // a peça que está em dois volumes conta uma vez: a conta é a do livro, não a soma dos volumes
  expect(livros[2]!.pecas).toBe(383)
  expect(livros[2]!.periodos.get('F2')).toBe(200)
})

it('sem capa no primeiro volume, a do seguinte; um volume só fica como está («TESTE I»)', () => {
  expect(livrosDasObras([obra('YAV', 'I', '2010', [], { capa: null }), obra('YAV', 'II', '2010', [])])[0]).toMatchObject({ rotulo: 'YAV', capa: 'YAV-II.webp', ano: '2010' })
  expect(livrosDasObras([obra('TESTE', 'I', '2000', [])])[0]).toMatchObject({ chave: 'TESTE-I', rotulo: 'TESTE I' })
})

it('o livro que só tem o ano como volume (Keel) aparece só com o nome, com um livro ou com vários', () => {
  const keel = (ano: string) => obra('KEEL', ano, ano, ['Keel, Othmar'], { rotulo: `Keel ${ano}` })
  expect(livrosDasObras([keel('1972')])[0]).toMatchObject({ chave: 'KEEL-1972', rotulo: 'Keel', ano: '1972' })
  expect(livrosDasObras([keel('1972'), keel('1992')])[0]).toMatchObject({ chave: 'KEEL', rotulo: 'Keel', ano: '1972–1992' })
})

it('no seletor, a MAQ e o MAQ II são os volumes I e II', () => {
  expect([volumeNoLivro('MAQ', ''), volumeNoLivro('MAQII', ''), volumeNoLivro('IPIAO', 'III'), volumeNoLivro('GGG', '')]).toEqual(['I', 'II', 'III', ''])
})

it('os dois livros de Keel, cada um no seu banco, ficam no quadro «Keel»: AOBP (1972) e 2007', () => {
  const livros = livrosDasObras([obra('KEEL', '1972', '1972', ['Keel, Othmar'], { rotulo: 'AOBP' }), obra('KEELII', '2007', '2007', ['Keel, Othmar'], { rotulo: 'Keel 2007' })])
  expect(livros.map((l) => [l.chave, l.rotulo, l.ano, l.apoio])).toEqual([['KEEL', 'Keel', '1972–2007', 'Keel']])
  expect([volumeNoLivro('KEEL', '1972'), volumeNoLivro('KEELII', '2007')]).toEqual(['AOBP', '2007'])
})
