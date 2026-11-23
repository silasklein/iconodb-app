/**
 * A trilha do passo e os títulos que começam no meio dele (Tarefa 23 da Nunn; telas 1 e 6, decisão 110 q1 e q6). Linhas
 * inventadas (repositório público).
 */
import { describe, expect, it } from 'vitest'
import { cabecalhosQueComecam, nivelDeUmGrupo, prefixoComum, trilhaDoPasso, type GrupoDaTrilha } from './trilha'

const pt: Record<string, string> = { 'III. Sitzende Muster': 'III. Sentadas-modelo', 'C. Musterkatalog': 'C. Catálogo-modelo' }
const titulo = (de: string) => (pt[de] ? { texto: pt[de]! } : { texto: de, lang: 'de' as const })
const g = (id: string, rotulo: string, profundidade: number, numero: string | null = null): GrupoDaTrilha => ({ id, rotulo, profundidade, numero })

describe('prefixoComum', () => {
  it('os títulos que todos os caminhos têm, do começo; os nulos não contam', () => {
    expect(prefixoComum([['A', 'II', '1'], ['A', 'II', '2'], null])).toEqual(['A', 'II'])
    expect(prefixoComum([['A', 'I'], ['B']])).toEqual([])
    expect(prefixoComum([null, undefined])).toEqual([])
    expect(prefixoComum([['A', 'II', '1']])).toEqual(['A', 'II', '1'])
  })
})

describe('cabecalhosQueComecam', () => {
  it('os títulos novos de um trecho em relação ao anterior, do primeiro que muda ao último', () => {
    expect(cabecalhosQueComecam(['A', 'II', '1'], ['A', 'II', '2'])).toEqual(['2'])
    expect(cabecalhosQueComecam(['A', 'II', '1'], ['A', 'III', '1'])).toEqual(['III', '1'])
    expect(cabecalhosQueComecam(['A', 'II'], ['A', 'II', '1'])).toEqual(['1'])
  })
  it('o mesmo caminho, um mais raso, ou sem um dos dois: nenhum', () => {
    expect(cabecalhosQueComecam(['A', 'II'], ['A', 'II'])).toEqual([])
    expect(cabecalhosQueComecam(['A', 'II', '1'], ['A', 'II'])).toEqual([])
    expect(cabecalhosQueComecam(null, ['A'])).toEqual([])
    expect(cabecalhosQueComecam(['A'], null)).toEqual([])
  })
})

describe('nivelDeUmGrupo', () => {
  it('quantos títulos do caminho o número da subcoleção cobre: «A.I.1» três, «B» um, a faixa «1.2–1.3» dois', () => {
    expect(nivelDeUmGrupo('A.I.1')).toBe(3)
    expect(nivelDeUmGrupo('B')).toBe(1)
    expect(nivelDeUmGrupo('1.2–1.3')).toBe(2)
    expect(nivelDeUmGrupo('AI')).toBe(1)
    expect(nivelDeUmGrupo(null)).toBe(1)
  })
})

describe('trilhaDoPasso', () => {
  it('sem grupo (a parte da introdução do IPIAO, tela 6): cada título do caminho, em português ou no alemão', () => {
    expect(trilhaDoPasso(['Allgemeine Einleitung', 'III. Sitzende Muster'], [], titulo)).toEqual([
      { rotulo: 'Allgemeine Einleitung', lang: 'de' },
      { rotulo: 'III. Sentadas-modelo' },
    ])
  })
  it('a seção da Nunn (tela 1): o capítulo e a subcoleção no lugar dos títulos deles, com o link; o título mais fundo com a rota', () => {
    const trilha = trilhaDoPasso(['2. Kapitel', 'B. Mustertypen', 'III. Sitzende Muster'], [g('GR-1', '2. Terracotas', 1), g('GR-1-02', 'B. Tipos', 2, 'B')], titulo, (j) =>
      j === 2 ? '/ler/X/trecho/t1' : null,
    )
    expect(trilha).toEqual([
      { rotulo: '2. Terracotas', grupo: 'GR-1' },
      { rotulo: 'B. Tipos', grupo: 'GR-1-02' },
      { rotulo: 'III. Sentadas-modelo', rota: '/ler/X/trecho/t1' },
    ])
  })
  it('a entrada do catálogo G (tela 1b): o bloco «A.I.1» cobre os seus três títulos, e fica o «C. Catálogo» antes dele', () => {
    const trilha = trilhaDoPasso(
      ['3. Kapitel', 'C. Musterkatalog', 'A. Die Musterstempel', 'I. Skarabäen', '1. Die erste Gruppe'],
      [g('GR-2', '3. Glíptica', 1), g('GR-2-03', 'A. I. 1. O primeiro grupo', 5, 'A.I.1')],
      titulo,
    )
    expect(trilha.map((p) => p.rotulo)).toEqual(['3. Glíptica', 'C. Catálogo-modelo', 'A. I. 1. O primeiro grupo'])
  })
  it('o grupo mais fundo que o caminho (o passo do IPIAO com dois grupos) vem no fim; o título que ele cobre não se repete', () => {
    expect(trilhaDoPasso([], [g('GR-I-01', '1. Animais', 2), g('GR-I-01-01', '1.1 Leões', 3, '1.1')], titulo)).toEqual([
      { rotulo: '1. Animais', grupo: 'GR-I-01' },
      { rotulo: '1.1 Leões', grupo: 'GR-I-01-01' },
    ])
    expect(trilhaDoPasso(['Chalko', '1. Tiere', '1.3 Zeichen'], [g('GR-I-01', '1. Animais', 2), g('GR-I-01-02', '1.2–1.3 Sinais', 3, '1.2–1.3')], titulo).map((p) => p.rotulo)).toEqual([
      'Chalko',
      '1. Animais',
      '1.2–1.3 Sinais',
    ])
  })
})
