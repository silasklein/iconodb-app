/** Os intervalos de peças (passo 2 do plano geral, 23/12/2026): as contas dos números e as duas pontas num link só. */
import { describe, expect, it } from 'vitest'
import { ateEmOrdem, comTracoCurto, dentroDe, fimPorExtenso, juntarPontas, numeroELetra, semCruzar, semRepetir } from './intervalos'

describe('os números de um intervalo', () => {
  it('o traço curto no lugar do hífen, também do inseparável', () => {
    expect(comTracoCurto('437-441')).toBe('437–441')
    expect(comTracoCurto('CAT36 ‑ 38')).toBe('CAT36–38')
  })
  it('o número e a letra; a ordem do livro', () => {
    expect(numeroELetra('12a')).toEqual([12, 'a'])
    expect(numeroELetra('12.3')).toBeNull()
    expect(ateEmOrdem([12, 'a'], [12, 'b'])).toBe(true)
    expect(ateEmOrdem([13, ''], [12, 'b'])).toBe(false)
  })
  it('a ponta sem letra vale para todas as letras dela', () => {
    expect(['97a', '97b', '98a', '99'].filter((x) => dentroDe(numeroELetra(x)!, [97, ''], [98, '']))).toEqual(['97a', '97b', '98a'])
    expect(['13a', '13b', '14a', '14b'].filter((x) => dentroDe(numeroELetra(x)!, [13, 'b'], [14, 'a']))).toEqual(['13b', '14a'])
  })
  it('o fim abreviado: «287–88», «1378–80»; o fim inteiro fica', () => {
    expect(fimPorExtenso(287, '88')).toBe(288)
    expect(fimPorExtenso(1378, '80')).toBe(1380)
    expect(fimPorExtenso(97, '101')).toBe(101)
  })
  it('sem repetir o objeto', () => {
    expect(semRepetir([{ objeto: 'CA00001', rotulo: '1a' }, { objeto: 'CA00001', rotulo: '1b' }])).toEqual([{ objeto: 'CA00001', rotulo: '1a' }])
  })
})

describe('juntarPontas (a CSSL, com as posições do banco)', () => {
  const texto = 'Muster 2008: Nr. 275–276, 280.'
  const link = (trecho: string, objeto: string, rotulo: string) => ({ inicio: texto.indexOf(trecho), fim: texto.indexOf(trecho) + trecho.length, destino: `/item/${objeto}`, rotulo })
  it('duas peças com só o traço no meio viram um link, que procura as do meio; a da lista fica à parte', () => {
    const [a, b, ...resto] = juntarPontas(texto, [link('275', 'CA00275', 'Abrir CA00275, TESTE II: 275'), link('276', 'CA00276', 'Abrir CA00276, TESTE II: 276'), link('280', 'CA00280', 'Abrir CA00280, TESTE II: 280')])
    expect(texto.slice(a!.inicio, a!.fim)).toBe('275–276')
    expect(a!.intervalo).toEqual({ titulo: 'TESTE II: 275–276', soAsPontas: true, pecas: [{ objeto: 'CA00275', rotulo: '275' }, { objeto: 'CA00276', rotulo: '276' }] })
    expect(texto.slice(b!.inicio, b!.fim)).toBe('280')
    expect(resto).toEqual([])
  })
})

it('semCruzar: um link novo não cobre outro nem um termo', () => {
  const l = (inicio: number, fim: number) => ({ inicio, fim, destino: '/item/X', rotulo: '' })
  expect(semCruzar([l(5, 8)], [l(0, 3), l(7, 9), l(12, 14)], [{ inicio: 12, fim: 20 }])).toEqual([l(0, 3), l(5, 8)])
})
