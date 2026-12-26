import type { LinkNoTexto } from '../item/trechos'
import { comecoDaIntroducao, comObras, ehListaDeLiteratura, linksDasObras } from './listaDeLiteratura'

it('a lista é o trecho com «-lit-» no id', () => {
  expect(ehListaDeLiteratura('PA-TESTE-I.S.11-lit-1')).toBe(true)
  expect(ehListaDeLiteratura('PA-TESTE-I.S.11-txt-1')).toBe(false)
})

it('o resumo é o primeiro trecho que não é a lista; só com a lista, ela', () => {
  const lista = { id: 'PA-TESTE-I.S.11-lit-1' }
  const texto = { id: 'PA-TESTE-I.S.11-ovw-1' }
  expect(comecoDaIntroducao([lista, texto])).toBe(texto)
  expect(comecoDaIntroducao([lista])).toBe(lista)
  expect(comecoDaIntroducao([])).toBeUndefined()
})

describe('os links das obras', () => {
  const obras = [
    { bruto: 'Fulano ²1965', bibId: 'BIB-000001' },
    { bruto: '1965a', bibId: 'BIB-000002' },
    { bruto: 'Beltrano 1990: 295-548', bibId: 'BIB-000003' },
  ]
  it('ligam o autor e o ano, sem as páginas, no original e no português', () => {
    for (const texto of ['Literatur: Fulano ²1965; 1965a; vgl. Beltrano 1990: 295-548.', 'Literatura: Fulano ²1965; 1965a; cf. Beltrano 1990: 295-548.']) {
      expect(linksDasObras(texto, obras).map((l) => [texto.slice(l.inicio, l.fim), l.destino])).toEqual([
        ['Fulano ²1965', '/obra/BIB-000001'],
        ['1965a', '/obra/BIB-000002'],
        ['Beltrano 1990', '/obra/BIB-000003'],
      ])
    }
  })
  it('nas publicações do usuário, os dois autores ligam nas duas línguas: «e» e «and»', () => {
    const texto = { pt: '(Fulano e Beltrano 1998, 21; Fulano, Beltrano e Sicrano 2001)', en: '(Fulano and Beltrano 1998, 21; Fulano, Beltrano, and Sicrano 2001)' }
    for (const de of [['Fulano e Beltrano 1998, 21', 'Fulano, Beltrano e Sicrano 2001'], ['Fulano and Beltrano 1998, 21', 'Fulano, Beltrano, and Sicrano 2001']])
      for (const t of de[0]!.includes(' and ') ? [texto.pt, texto.en] : [texto.pt]) expect(linksDasObras(t, de.map((bruto, i) => ({ bruto, bibId: `BIB-${i}` })))).toHaveLength(2)
    expect(linksDasObras(texto.en, [{ bruto: 'Fulano e Beltrano 1998, 21', bibId: 'BIB-1' }])).toHaveLength(1)
    expect(linksDasObras(texto.en, [{ bruto: 'Fulano, Beltrano e Sicrano 2001', bibId: 'BIB-1' }])).toHaveLength(1)
    expect(linksDasObras('see Fulano and de Beltrano 1998', [{ bruto: 'Fulano e de Beltrano 1998', bibId: 'BIB-1' }])).toHaveLength(1)
  })
  it('os dois-pontos do título ficam no link; os do lugar na obra, não', () => {
    const texto = 'cf. A. Fulano, Um título: Com subtítulo, Lugar 1987; B. Beltrano, Outro, vol. 3: 12.'
    expect(linksDasObras(texto, [{ bruto: 'A. Fulano, Um título: Com subtítulo', bibId: 'BIB-1' }, { bruto: 'B. Beltrano, Outro, vol. 3: 12', bibId: 'BIB-2' }]).map((l) => texto.slice(l.inicio, l.fim))).toEqual(['A. Fulano, Um título: Com subtítulo', 'B. Beltrano, Outro, vol. 3'])
  })
  it('a obra repetida liga as duas vezes; a que não está no texto não liga nada', () => {
    const texto = 'Literatura: Fulano 1965; Beltrano 1990; Fulano 1965.'
    const f = { bruto: 'Fulano 1965', bibId: 'BIB-000001' }
    expect(linksDasObras(texto, [f, { bruto: 'Sicrano 1970', bibId: 'BIB-000009' }, f]).map((l) => l.inicio)).toEqual([12, 40])
  })
})

it('onde a obra citada e a figura se cruzam, fica o link da obra; os outros da seção continuam, na ordem do texto', () => {
  const l = (inicio: number, fim: number, titulo: string) => ({ inicio, fim, to: `/${titulo}` }) as unknown as LinkNoTexto
  const obra = l(10, 30, 'obra')
  expect(comObras([l(0, 5, 'a'), l(24, 30, 'cruza'), l(40, 44, 'b')], [obra]).map((x) => x.inicio)).toEqual([0, 10, 40])
})
