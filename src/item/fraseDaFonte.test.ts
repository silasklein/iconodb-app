import { fraseDaHipotese, frasesDoTexto } from './fraseDaFonte'

/** «O que a fonte diz» (22/12/2026). Textos inventados (TESTE). */
const partir = (t: string) => {
  const cp = [...t]
  return frasesDoTexto(cp).map((f) => cp.slice(f.inicio, f.fim).join(''))
}

describe('as frases do texto', () => {
  it('abreviações, iniciais, ordinais e parênteses não acabam a frase', () => {
    expect(partir('Ein Muster, vgl. Teste 1999: Abb. 3. Das andere (Probe 2001. Tafel 4) ist aus dem 5. Jh. bekannt. Lokal.')).toEqual([
      'Ein Muster, vgl. Teste 1999: Abb. 3.',
      'Das andere (Probe 2001. Tafel 4) ist aus dem 5. Jh. bekannt.',
      'Lokal.',
    ])
    expect(partir('Nach O. Probe eine weibliche? Figur. Ende')).toEqual(['Nach O. Probe eine weibliche? Figur.', 'Ende'])
  })
  it('texto vazio não tem frase', () => {
    expect(partir('')).toEqual([])
  })
})

describe('a frase da hipótese', () => {
  const original = 'Eine Figur steht. Vielleicht ist sie eine Probe-Göttin. Ein Zweig.'
  const pt = 'Uma figura está de pé. Talvez seja uma deusa-de-teste. Um ramo.'
  const inicioPt = [...'Uma figura está de pé. Talvez seja uma '].length
  const termos = [{ glId: 'GL-900001', inicio: inicioPt, fim: inicioPt + 14 }]
  const na = (t: string) => ({ citacaoInicio: original.indexOf(t), citacaoFim: original.indexOf(t) + t.length })

  it('com a âncora no texto em português: a frase dela, com os termos nas posições da frase', () => {
    const f = fraseDaHipotese({ original, lingua: 'de', pt, termos }, { citacaoInicio: null, citacaoFim: null, ancora: { inicio: inicioPt, fim: inicioPt + 14 } })
    expect(f).toEqual({ texto: 'Talvez seja uma deusa-de-teste.', lingua: 'pt-BR', termos: [{ glId: 'GL-900001', inicio: 16, fim: 30 }] })
  })
  it('sem âncora, com o mesmo número de frases: a de mesma posição na tradução', () => {
    expect(fraseDaHipotese({ original, lingua: 'de', pt, termos }, { ...na('Probe-Göttin'), ancora: null })?.texto).toBe('Talvez seja uma deusa-de-teste.')
  })
  it('sem âncora e com números diferentes de frases: a do original, na língua dele (nunca um palpite)', () => {
    expect(fraseDaHipotese({ original, lingua: 'de', pt: 'Uma figura está de pé; talvez uma deusa-de-teste. Um ramo.', termos }, { ...na('Probe-Göttin'), ancora: null })).toEqual({
      texto: 'Vielleicht ist sie eine Probe-Göttin.',
      lingua: 'de',
      termos: [],
    })
  })
  it('sem tradução, a do original; o recorte que passa de uma frase traz as duas', () => {
    expect(fraseDaHipotese({ original, lingua: 'de', pt: null, termos: [] }, { ...na('Probe-Göttin. Ein Zweig'), ancora: null })?.texto).toBe('Vielleicht ist sie eine Probe-Göttin. Ein Zweig.')
  })
  it('sem âncora nem posição da citação: nada', () => {
    expect(fraseDaHipotese({ original, lingua: 'de', pt, termos }, { citacaoInicio: null, citacaoFim: null, ancora: null })).toBeNull()
  })
  it('as posições são de code points (os sinais de fora do BMP contam um)', () => {
    const o = '𓅓 Probe. Zweite 𓅓 Figur.'
    const inicio = [...'𓅓 Probe. Zweite 𓅓 '].length
    expect(fraseDaHipotese({ original: o, lingua: 'de', pt: null, termos: [] }, { citacaoInicio: inicio, citacaoFim: inicio + 5, ancora: null })?.texto).toBe('Zweite 𓅓 Figur.')
  })
})
