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
  it('«Tf. 9,1-2»: o começo e o fim da faixa, cada um à sua peça', () => {
    expect(vistos('hält ein Kind (Tf. 9,1-2); vgl.')).toEqual([
      ['Tf. 9,1', '/item/PE00001'],
      ['2', '/item/PE00002'],
    ])
    expect(vistos('(Tf. 9,1–2)')).toEqual([
      ['Tf. 9,1', '/item/PE00001'],
      ['2', '/item/PE00002'],
    ])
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
})

describe('as medidas da entrada', () => {
  it('a escala da prancha que o processamento junta às medidas sai à parte', () => {
    expect(escalaDasMedidas('1,7 x 1,3 x 0,9 (prancha 2:1)')).toEqual({ medida: '1,7 x 1,3 x 0,9', escala: '(prancha 2:1)' })
    expect(escalaDasMedidas('Maße?')).toEqual({ medida: 'Maße?', escala: null })
  })
  it('em português, o «x» entre os números vira «×»', () => {
    expect(medidaEmPortugues('1,5 x 1,1 X 0,7')).toBe('1,5 × 1,1 × 0,7')
    expect(medidaEmPortugues('erh. H. 14,5')).toBe('erh. H. 14,5')
  })
})
