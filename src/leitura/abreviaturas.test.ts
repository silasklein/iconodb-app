import { describe, expect, it } from 'vitest'
import { abreviar, abreviarComLinks, abreviarReferencia } from './abreviaturas'

describe('as abreviaturas da casa (decisão de 28/12/2026)', () => {
  // os mesmos casos de `tests/test_abreviaturas_pt.py`, no pipeline
  it.each([
    ['o selo da Abb. 205c está', 'o selo da fig. 205c está'],
    ['(Abb. 3–5; Taf. 12)', '(figs. 3–5; pr. 12)'],
    ['Nos Tipos 32 e 33a-e (Tf. 9,1)', 'Nos Tipos 32 e 33a-e (pr. 9,1)'],
    ['AI/Nr. 907', 'AI/nº 907'],
    ['Gezer No. 590; Lachish No. 5, 375–388', 'Gezer nº 590; Lachish nºs 5, 375–388'],
    ['sob o Nr. 81-2009.', 'sob o nº 81-2009.'],
    ['Kat.-Nr. 12', 'Kat.-Nr. 12'],
    ['Ainda no 1º mil. e no 3º', 'Ainda no 1º mil. e no 3º'],
    ['Layard 1849-53: Pl.9', 'Layard 1849-53: pr. 9'],
    ['Fig. 12 mostra a cena. Fig. 13 não; cf. Fig. 14', 'Fig. 12 mostra a cena. Fig. 13 não; cf. fig. 14'],
    ['384f, Abb. 88-90 e S. 393f', '384f, figs. 88-90 e p. 393f'],
    ['Área 4000, Quadrado S.1', 'Área 4000, Quadrado S.1'],
    ['(“compare with Jericho Reg. No. 567”)', '(“compare with Jericho Reg. No. 567”)'],
    ['figs. 3 e 4; pr. 5; nº 6; p. 7', 'figs. 3 e 4; pr. 5; nº 6; p. 7'],
    ['ANEP No 3 e a No 3ª', 'ANEP nº 3 e a No 3ª'],
    ['pl. XIII.2, Pl. VB e pl. I. Três', 'pr. XIII.2, pr. VB e pr. I. Três'],
    ['Hornung 1976: Nr. MV 12; no. XIX.17D; Museu, no. de inventário 3', 'Hornung 1976: nº MV 12; nº XIX.17D; Museu, nº de inventário 3'],
    ['(Nos 276–278); 74-77 Nos 25-28; Crater No 42.', '(nºs 276–278); 74-77 nºs 25-28; Crater nº 42.'],
    ['Cresce viva. Nos 100 anos; mais no 1º, nos 3 jarros', 'Cresce viva. Nos 100 anos; mais no 1º, nos 3 jarros'],
    ['mas a Abb. mostra [sem Abb.]', 'mas a fig. mostra [sem fig.]'],
  ])('%s', (antes, depois) => {
    expect(abreviar(antes)).toBe(depois)
    expect(abreviar(depois)).toBe(depois)
  })

  it('a referência solta começa por minúscula', () => {
    expect(abreviarReferencia('Taf. 9,1')).toBe('pr. 9,1')
    expect(abreviarReferencia('72 Abb.90a')).toBe('72 fig. 90a')
  })

  it('os links vão com o texto', () => {
    const texto = 'Autora 1977: 381 Nr. 424, Tell el-Teste No. 12'
    const i = texto.indexOf('Tell')
    const r = abreviarComLinks(texto, [{ inicio: i, fim: texto.length, destino: '/item/1', rotulo: 'x' }])
    expect(r.texto).toBe('Autora 1977: 381 nº 424, Tell el-Teste nº 12')
    expect(r.texto.slice(r.links[0]!.inicio, r.links[0]!.fim)).toBe('Tell el-Teste nº 12')
  })
})
