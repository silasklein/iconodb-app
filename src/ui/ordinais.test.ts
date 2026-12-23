import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ler = (p: string) => readFileSync(join(import.meta.dirname, p), 'utf8')

// A Geist Sans desenha «ª» e «º» iguais a «a» e «o» (plano 4, 23/12/2026).
describe('«ª» e «º»', () => {
  it('a família dos ordinais cobre só os dois sinais, nos três pesos do texto', () => {
    const css = ler('ordinais.css')
    expect([...css.matchAll(/font-weight: (\d+)/g)].map((m) => m[1])).toEqual(['400', '500', '600'])
    expect(new Set([...css.matchAll(/unicode-range: ([^;]+);/g)].map((m) => m[1]))).toEqual(new Set(['U+00AA, U+00BA']))
  })

  it('vem antes da Geist na fonte do texto', () => {
    const pilha = ler('tokens.css').match(/--fonte-texto: ([^;]+);/)![1]!
    expect(pilha.indexOf('Ordinais')).toBeGreaterThan(-1)
    expect(pilha.indexOf('Ordinais')).toBeLessThan(pilha.indexOf('Geist'))
  })
})
