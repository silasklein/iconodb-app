/**
 * Tarefa 24a da Nunn (telas 2 e 3): a data «do capítulo» e as medidas com a escala da prancha na ficha do livro em capítulos.
 */
import type { Datacao } from '../banco/tipos'
import { dataDoCapitulo, medidasDoCapitulo, medidasDosLivros, mesmaMedida, temUnidade, textoDosSeculos } from './ficha'

const datacao = (anoDe: number | null, anoAte: number | null, motivo: string | null = 'do_capitulo'): Datacao => ({
  itemId: 'TESTEN-T001',
  esquema: 'TESTEN',
  periodoDe: null,
  periodoAte: null,
  qualificador: null,
  anoDe,
  anoAte,
  aproximada: false,
  certeza: 'doubtful',
  motivo,
  cssl: [],
})

describe('dataDoCapitulo', () => {
  it('o período do número e os séculos: −600 a −300 → «Período persa (séc. 6–4 aEC)»', () => {
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(-600, -300)] })).toBe('Período persa (séc. 6–4 aEC)')
  })
  it('um século só; e o fim fora da centena redonda', () => {
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(-550, -450)] })).toBe('Período persa (séc. 6–5 aEC)')
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(-580, -520)] })).toBe('Período persa (séc. 6 aEC)')
  })
  it('sem anos antes da era comum, só o período; a datação que não é do capítulo, null', () => {
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(null, null)] })).toBe('Período persa')
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(-600, -300, null)] })).toBeNull()
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [] })).toBeNull()
  })
})

describe('textoDosSeculos (revisão da Tarefa 24a, M2)', () => {
  it('as duas bordas em centenas redondas nunca invertem o intervalo', () => {
    expect(textoDosSeculos(-300, -200)).toBe('séc. 3 aEC')
    expect(textoDosSeculos(-300, -300)).toBe('séc. 3 aEC')
    expect(textoDosSeculos(-400, -400)).toBe('séc. 4 aEC')
    expect(textoDosSeculos(-400, -200)).toBe('séc. 4–3 aEC')
  })
  it('através da era, as duas bordas com a era de cada uma; na era comum, em ordem', () => {
    expect(textoDosSeculos(-100, 100)).toBe('séc. 1 aEC–1 dC')
    expect(textoDosSeculos(-150, 250)).toBe('séc. 2 aEC–3 dC')
    expect(textoDosSeculos(100, 300)).toBe('séc. 1–3 dC')
  })
  it('na data do capítulo, o intervalo através da era fica inteiro', () => {
    expect(dataDoCapitulo({ numero: 'PE00002', datacoes: [datacao(-100, 100)] })).toBe('Período persa (séc. 1 aEC–1 dC)')
  })
})

describe('medidasDoCapitulo', () => {
  it('a escala à parte; só números em português, com «cm» no catálogo G', () => {
    expect(medidasDoCapitulo('1,5 x 1,1 x 0,8 (prancha 2:1)', true)).toEqual({ medida: '1,5 × 1,1 × 0,8 cm', escala: '(prancha 2:1)' })
    expect(medidasDoCapitulo('14,5 (prancha 1:2)', false)).toEqual({ medida: '14,5', escala: '(prancha 1:2)' })
  })
  it('o resto como impresso, sem ponto final', () => {
    expect(medidasDoCapitulo('Maße?', true)).toEqual({ medida: 'Maße?', escala: null })
    expect(medidasDoCapitulo('Pres. A. 14,5 (prancha pouco acima de 2:1)', false)).toEqual({ medida: 'Pres. A. 14,5', escala: '(prancha pouco acima de 2:1)' })
    expect(medidasDoCapitulo('erh. H. 14,5', false)).toEqual({ medida: 'erh. H. 14,5', escala: null })
  })
})

describe('as medidas do objeto que está em vários livros em capítulos', () => {
  const campo = (unidade: string, literal: string, texto: string | null = null, categoria = 6) => ({ unidade, itemId: unidade, literal, texto, categoria })
  it('cada livro com a sua, na ordem; o português, quando há', () => {
    const m = medidasDosLivros([campo('A', '16x10x8 mm', '16 x 10 x 8 mm'), campo('B', '15x10x8 mm', '15 x 10 x 8 mm'), campo('B', 'Knochen', 'osso', 11)], true)
    expect(m.map((x) => x.original)).toEqual(['16 x 10 x 8 mm', '15 x 10 x 8 mm'])
    expect(medidasDosLivros([campo('A', '16x10x8 mm', '16 x 10 x 8 mm')], false)[0]!.original).toBe('16x10x8 mm')
  })
  it('«x» e «×» não fazem duas medidas', () => {
    const [a, b] = medidasDosLivros([campo('A', '24,1 x 19,5 x 9,2 mm'), campo('B', '24,1 × 19,5 × 9,2 mm')], true)
    expect(a!.texto).toBe(b!.texto)
    expect(a!.original).not.toBe(b!.original)
  })
})

describe('a mesma medida em dois livros (31/12/2026)', () => {
  it.each([
    ['A. 25.', 'A. 25 cm'],
    ['altura: 13 cm; largura: 4 cm', 'A. 13; L. 4.'],
    ['12,7 cm de altura', 'A. 12,7 cm'],
    ['A. 19,9 cm', 'A. 199 mm'],
    ['16 x 10 x 8.', '16 × 10 × 8 mm'],
    ['1,6 × 1 × 0,8 cm', '16 x 10 x 8 mm'],
  ])('«%s» = «%s»', (a, b) => {
    expect(mesmaMedida(a, b)).toBe(true)
    expect(mesmaMedida(b, a)).toBe(true)
  })
  it.each([
    ['A. 25.', 'A. 25,5 cm'],
    ['A. 25 cm', 'A. 25 mm'],
    ['A. 34,7; Ø da base 14,2; da borda superior 16,2.', 'A. 34,7 cm'],
    ['A. 25 cm', 'L. 25 cm'],
  ])('«%s» ≠ «%s»', (a, b) => {
    expect(mesmaMedida(a, b)).toBe(false)
  })
  it('a que tem a unidade é a que se lê', () => {
    expect(temUnidade('A. 25.')).toBe(false)
    expect(temUnidade('A. 25 cm')).toBe(true)
  })
})
