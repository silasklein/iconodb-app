/**
 * Os links do texto da seção do livro em capítulos (Tarefa 23 da Nunn; tela 1): as menções do próprio livro pelos apelidos
 * («Tf. 9,1–2», «Nr. 12», «AI/Nr. 907»), a Abb. e a remissão a outro livro. Linhas inventadas (repositório público).
 */
import { describe, expect, it } from 'vitest'
import type { ReferenciaDaSecao } from '../banco/tipos'
import { escalaDasMedidas, linksDaSecao, medidaEmPortugues } from './linksDaSecao'

const r = (itemId: string, objeto: string, serie: string, numero: number, apelidos: string[], sufixo = ''): ReferenciaDaSecao => ({
  itemId,
  objeto,
  serie,
  numero,
  sufixo,
  apelidos,
})
const REFS = [
  r('N-T001', 'PE00001', 'T', 1, ['Tf. 9,1']),
  r('N-T002', 'PE00002', 'T', 2, ['Tf. 9,2']),
  r('N-G0012', 'PE00003', 'G', 12, ['Tf. 44,12', 'Gl. 12']),
  r('N-G0013a', 'PE00004', 'G', 13, ['Gl. 13a'], 'a'),
  r('N-K007', 'PE00005', 'K', 7, ['Tf. 89,7', 'AI/Nr. 907']),
  r('N-A001', 'PE00006', '', 1, []),
]
const vistos = (texto: string, refs = REFS, remissoes: { bruto: string; rota: string | null }[] = []) =>
  linksDaSecao(texto, refs, remissoes).map((l) => [texto.slice(l.inicio, l.fim), l.destino])

describe('linksDaSecao', () => {
  it('«Tf. 9,1-2»: a faixa é um link só, que abre a folha com as peças dela (23/12/2026)', () => {
    expect(vistos('hält ein Kind (Tf. 9,1-2); vgl.')).toEqual([['Tf. 9,1-2', '/item/PE00001']])
    expect(vistos('(Tf. 9,1–2)')).toEqual([['Tf. 9,1–2', '/item/PE00001']])
  })
  it('«Tf.» de uma peça que a seção não cita, ou de outra prancha, fica texto', () => {
    expect(vistos('vgl. Autor 1990, Tf. 12,3 und Tf. 9,3')).toEqual([])
  })
  it('«Nr. 12» e a lista «Nr. 12, 13a»: os selos do catálogo (G) pelo número e a letra; «AI/Nr. 907» pelo apelido', () => {
    expect(vistos('Glyptik Nr. 12, 13a; Keramik AI/Nr. 907.')).toEqual([
      ['Nr. 12', '/item/PE00003'],
      ['13a', '/item/PE00004'],
      ['AI/Nr. 907', '/item/PE00005'],
    ])
    expect(vistos('siehe Nr. 13')).toEqual([])
  })
  it('a Abb. só liga a figura de introdução (série vazia), nunca a peça de mesmo número', () => {
    expect(vistos('in einer Hohlform (Abb. 1).')).toEqual([['Abb. 1', '/item/PE00006']])
    expect(vistos('in einer Hohlform (Abb. 1).', REFS.filter((x) => x.serie !== ''))).toEqual([])
  })
  it('a remissão a outro livro (`passage_ref`) com rota: a citação como impressa vira o link; sem rota, texto', () => {
    expect(vistos('vgl. Autorin 2021, 6.', REFS, [{ bruto: 'Autorin 2021, 6', rota: '/paragrafo/G/2' }])).toEqual([['Autorin 2021, 6', '/paragrafo/G/2']])
    expect(vistos('vgl. Autorin 2021, 6.', REFS, [{ bruto: 'Autorin 2021, 6', rota: null }])).toEqual([])
  })
  it('o § que abre o parágrafo é o número dele, e não um link', () => {
    const rem = [{ bruto: '§ 87', rota: '/ler/TESTE/trecho/PA-1' }]
    expect(vistos('§ 87 Teste (cf. § 87).', [], rem)).toEqual([['§ 87', '/ler/TESTE/trecho/PA-1']])
    expect(linksDaSecao('§ 87 Teste.', [], rem)).toEqual([])
  })
  it('a remissão às seções do próprio livro («§3.1»): cada vez que aparece, e nunca no começo de outra («§3.1.2»)', () => {
    const rem = [
      { bruto: '§3.1', rota: '/a' },
      { bruto: '§3.1.2', rota: '/b' },
      { bruto: '§3.1-3', rota: '/c' },
    ]
    expect(vistos('cf. §3.1.2 e §3.1; §3.1-3, §3.15 e §3.1.', [], rem)).toEqual([
      ['§3.1.2', '/b'],
      ['§3.1', '/a'],
      ['§3.1-3', '/c'],
      ['§3.1', '/a'],
    ])
  })
})

describe('as medidas da entrada', () => {
  it('a escala da prancha que o processamento junta às medidas sai à parte', () => {
    expect(escalaDasMedidas('1,9 x 1,4 x 0,6 (prancha 2:1)')).toEqual({ medida: '1,9 x 1,4 x 0,6', escala: '(prancha 2:1)' })
    expect(escalaDasMedidas('Maße?')).toEqual({ medida: 'Maße?', escala: null })
  })
  it('em português, o «x» entre os números vira «×»', () => {
    expect(medidaEmPortugues('1,5 x 1,1 X 0,7')).toBe('1,5 × 1,1 × 0,7')
    expect(medidaEmPortugues('erh. H. 14,5')).toBe('erh. H. 14,5')
  })
})

describe('a série de cada livro (passo 2 do plano geral, 23/12/2026)', () => {
  const pecas = (lista: string[], serie = '') => lista.map((a) => r(`X-${a}`, `OB-${a}`, serie, Number(/(\d+)[a-z]?$/.exec(a)![1]), [a], /\d([a-z])$/.exec(a)?.[1] ?? ''))
  const links = (texto: string, lista: string[]) => linksDaSecao(texto, pecas(lista)).map((l) => [texto.slice(l.inicio, l.fim), l.intervalo?.pecas.map((p) => p.rotulo) ?? l.destino])

  it('«figs. 3.25–3.27» e «3.25–27»: o intervalo no capítulo dele', () => {
    const KATZ = ['fig. 3.25', 'fig. 3.26', 'fig. 3.27', 'fig. 4.4']
    expect(links('Os santuários (figs. 3.25–3.27, 4.4).', KATZ)).toEqual([['figs. 3.25–3.27', ['fig. 3.25', 'fig. 3.26', 'fig. 3.27']], ['4.4', '/item/OB-fig.%204.4']])
    expect(links('ver figs. 3.25–27', KATZ)).toEqual([['figs. 3.25–27', ['fig. 3.25', 'fig. 3.26', 'fig. 3.27']]])
    // as publicações do usuário: o ano do artigo vem antes, no apelido
    expect(links('o selo (Fig. 11.3) e os outros', ['2026a, fig. 11.3'])).toEqual([['Fig. 11.3', '/item/OB-2026a%2C%20fig.%2011.3']])
  })
  it('«nºs 95 a 98» e a lista «nºs 95, 96 e talvez 98»; a figura de outra obra fica texto', () => {
    const MAQ = ['95', '96', '97', '98']
    expect(links('como os nºs 95 a 98.', MAQ)).toEqual([['nºs 95 a 98', ['nº 95', 'nº 96', 'nº 97', 'nº 98']]])
    expect(links('os nºs 95, 96 e talvez 98', MAQ)).toEqual([['nºs 95', '/item/OB-95'], ['96', '/item/OB-96'], ['98', '/item/OB-98']])
    expect(links('Muster 1980, p. 12, n° 95 e Muster 1907, fig. 96', MAQ)).toEqual([])
  })
  it('«CAT36, 38–40»: a chave vale para a lista', () => {
    expect(links('Suportes (CAT36, 38–40).', ['CAT36', 'CAT38', 'CAT39', 'CAT40'])).toEqual([['CAT36', '/item/OB-CAT36'], ['38–40', ['CAT38', 'CAT39', 'CAT40']]])
  })
  it('só as peças que o trecho cita; a linha do sítio do Anhang («PA-X#3») é do trecho dela', () => {
    const refs = [{ ...REFS[2]!, trechos: ['PA-X'] }]
    expect(linksDaSecao('vgl. Nr. 12', refs, [], { trechoId: 'PA-Y' })).toEqual([])
    expect(linksDaSecao('vgl. Nr. 12', refs, [], { trechoId: 'PA-X#3' })).toHaveLength(1)
  })
})

it('na lista de números do próprio catálogo, a remissão liga só o número entre ⟦ ⟧, e só naquela lista', () => {
  const remissoes = [
    { bruto: 'app. 2: nos. 57', rota: '/ler/A' },
    { bruto: 'app. 2: nos. 57, ⟦72⟧', rota: '/ler/B' },
    { bruto: 'app. 2: nos. 57, 72, ⟦73⟧', rota: '/ler/C' },
  ]
  expect(vistos('em 72 casos (app. 2: nos. 57, 72, 73, 79), e mais 73', [], remissoes)).toEqual([
    ['app. 2: nos. 57', '/ler/A'],
    ['72', '/ler/B'],
    ['73', '/ler/C'],
  ])
  expect(vistos('(app. 2: nos. 57, 721)', [], remissoes)).toEqual([['app. 2: nos. 57', '/ler/A']])
})
