/** As marcas das hipóteses no texto português (plano 5, 23/12/2026). */
import { ancorasNoTexto, marcaEFrase } from './marcas'
import type { AncoraDaHipotese, Hipotese } from './tipos'

const hipotese = (id: string, ancora: Partial<AncoraDaHipotese>, termos: string[] = ['GL-1']): Hipotese =>
  ({ id, nivel: 'iconographic', modalidade: 'probable', termos: termos.map((glId) => ({ glId })), ancora: { unidade: 'PA-1', metodo: 'frase', glId: null, inicio: 10, fim: 30, ...ancora } }) as never

const TERMOS = [
  { glId: 'GL-1', inicio: 2, fim: 6 },
  { glId: 'GL-1', inicio: 14, fim: 18 },
  { glId: 'GL-2', inicio: 20, fim: 25 },
]

describe('ancorasNoTexto', () => {
  it('a marca é o verbete que o pacote escolheu dentro da frase; a frase inteira fica guardada', () => {
    const [a] = ancorasNoTexto([hipotese('HY-1', { glId: 'GL-1' })], 'PA-1', TERMOS)
    expect(a).toMatchObject({ hipoteseId: 'HY-1', glId: 'GL-1', inicio: 14, fim: 18, frase: { inicio: 10, fim: 30 } })
    expect(marcaEFrase(a!)).toBe(false)
  })

  it('sem verbete marcado na frase, a marca é a frase toda, com o verbete da hipótese', () => {
    const [a] = ancorasNoTexto([hipotese('HY-1', {}, ['GL-9'])], 'PA-1', TERMOS)
    expect(a).toMatchObject({ glId: 'GL-9', inicio: 10, fim: 30 })
    expect(marcaEFrase(a!)).toBe(true)
    // o verbete escolhido que o texto já não marca: também a frase
    expect(marcaEFrase(ancorasNoTexto([hipotese('HY-1', { glId: 'GL-7' })], 'PA-1', TERMOS)[0]!)).toBe(true)
  })

  it('o pacote de antes (`termo`) já traz só a palavra; de outra unidade ou sem lugar, nada; na ordem do texto', () => {
    const lista = ancorasNoTexto(
      [hipotese('HY-3', { glId: 'GL-2' }), hipotese('HY-1', { metodo: 'termo', glId: 'GL-1', inicio: 2, fim: 6 }), hipotese('HY-2', { unidade: 'PA-2' }), hipotese('HY-4', { metodo: 'termo_ausente', inicio: null, fim: null })],
      'PA-1',
      TERMOS,
    )
    expect(lista.map((a) => [a.hipoteseId, a.inicio, a.frase])).toEqual([
      ['HY-1', 2, undefined],
      ['HY-3', 20, { inicio: 10, fim: 30 }],
    ])
  })
})
