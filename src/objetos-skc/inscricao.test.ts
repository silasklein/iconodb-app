import { chave, lerNomes, linguaDaInscricao, linguaDoWss, linguasDoFiltro, paraHebraico, proporElemento, rotuloDoPapel, sbl, type ElementoDoGlossario } from './inscricao'

describe('a escrita (a mesma do pipeline)', () => {
  it('SBL: álef e áin pelos atalhos, j → y, minúsculas', () => {
    expect(sbl("L'LŠM`")).toBe('lʾlšmʿ')
    expect(sbl('lgmrjhw')).toBe('lgmryhw')
  })
  it('o hebraico, com a letra final pela sequência de consoantes', () => {
    expect(paraHebraico('lḥgy bn šbnyhw')).toBe('לחגי בן שבניהו')
    expect(paraHebraico('lntn<yhw>')).toBe('לנתנ<יהו>')
    expect(paraHebraico('m(…)')).toBe('מ(…)')
    expect(paraHebraico('lʾlšmʿ oder ʾr')).toBeNull()
  })
  it('a chave de comparação: só consoantes, ś = š', () => {
    expect(chave('‹l›mʿśyhw')).toBe('lmʿšyhw')
  })
})

describe('a língua', () => {
  it('pelo número de Avigad e Sass, senão a escolhida', () => {
    expect(linguaDoWss('859')).toBe('amonita')
    expect(linguaDoWss('12a')).toBeNull()
    expect(linguaDaInscricao('hebraico', '1110')).toEqual({ lingua: 'aramaico ou amonita', fonte: 'Avigad e Sass 1997, nº 1110' })
    expect(linguaDaInscricao('hebraico', '')).toEqual({ lingua: 'hebraico', fonte: 'você' })
    expect(linguaDaInscricao('', '')).toBeNull()
  })
})

describe('os nomes', () => {
  it('a leitura aceita o que vier e deixa de fora o que não está no formato', () => {
    expect(
      lerNomes({
        nomes: [
          { papel: 'dono', genero: 'm', nome: 'GL-008010', leitura: 'ḥgy', titulos: ['GL-008300', 3] },
          { papel: 'genitor', leitura: '' },
          'x',
        ],
      }),
    ).toEqual([{ papel: 'dono', genero: 'm', nome: 'GL-008010', leitura: 'ḥgy', elemento: null, divindade: null, elementoRotulo: null, titulos: ['GL-008300'] }])
    expect(lerNomes({})).toEqual([])
  })
  it('o rótulo do papel pelo gênero', () => {
    expect(rotuloDoPapel('genitor', 'f')).toBe('Mãe')
    expect(rotuloDoPapel('indeterminado', null)).toBe('Nome')
  })
})

describe('o elemento proposto (a regra do Onomasticon)', () => {
  const JHWH = { id: 'GL-004703', pt: 'JHWH' }
  const EL = { id: 'GL-001980', pt: 'El' }
  const els: ElementoDoGlossario[] = [
    { id: 'E1', forma: 'yhw', posicao: 'sufixo', divindade: JHWH },
    { id: 'E2', forma: 'yh', posicao: 'sufixo', divindade: JHWH },
    { id: 'E3', forma: 'ʾl', posicao: 'prefixo', divindade: EL },
    { id: 'E4', forma: 'ʾb', posicao: 'prefixo', divindade: null },
    { id: 'E5', forma: 'yhw', posicao: 'prefixo', divindade: JHWH },
  ]
  it('JHWH antes de El; o sufixo; a forma mais longa', () => {
    expect(proporElemento('šbnyhw', els)?.id).toBe('E1')
    expect(proporElemento('ʾlyhw', els)?.id).toBe('E1')
    expect(proporElemento('ʾlšmʿ', els)?.id).toBe('E3')
    expect(proporElemento('ʾbgl', els)?.id).toBe('E4')
    expect(proporElemento('ḥgy', els)).toBeNull()
    expect(proporElemento('yhw', els)).toBeNull()
  })
})

describe('do hebraico para a transliteração (04/12: «To me it’s easier writing in Hebrew»)', () => {
  it('as consoantes do SBL; ש é š, salvo com o ponto de sin; os pontos das vogais saem; as letras finais', async () => {
    const { deHebraico } = await import('./inscricao')
    expect(deHebraico('לגמריהו בן שפן')).toBe('lgmryhw bn špn')
    expect(deHebraico('לְעֲשָׂהאֵל')).toBe('lʿśhʾl')
    expect(deHebraico('שׁלם')).toBe('šlm')
    expect(deHebraico('לנתן<יהו>')).toBe('lntn<yhw>')
  })
  it('sabe se um texto é hebraico', async () => {
    const { temHebraico } = await import('./inscricao')
    expect(temHebraico('גמריהו')).toBe(true)
    expect(temHebraico('gmryhw')).toBe(false)
  })
})

describe('linguasDoFiltro', () => {
  it('«X ou Y» e «X-Y» valem pelas duas; o que não é língua fica de fora', () => {
    expect(linguasDoFiltro('hebraico ou aramaico')).toEqual(['hebraico', 'aramaico'])
    expect(linguasDoFiltro('hebraico-fenicio')).toEqual(['hebraico', 'fenicio'])
    expect(linguasDoFiltro('filisteu?')).toEqual(['filisteu'])
    expect(linguasDoFiltro('indeterminada')).toEqual(['indefinida'])
    expect([linguasDoFiltro('pseudoescrita'), linguasDoFiltro('duvidoso ou falso'), linguasDoFiltro(undefined)]).toEqual([[], [], []])
  })
})
