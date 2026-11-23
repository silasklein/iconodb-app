/**
 * Tarefa 24b da Nunn (tela 4): as linhas do texto de um sítio do Anhang. Textos inventados (repositório público), na forma do
 * livro: o cabeçalho «Nome - grade», o bloco impresso (bibliografia, outros nomes), as partes «a - Lage:» e a linha «Funde:».
 */
import type { TrechoDoParagrafo } from '../banco/tipos'
import { linhasDoSitio, trechoDaLinha } from './apendice'

const DE = [
  'Tell Musterhügel - B5',
  'E. Musterfrau, Grabungen im Musterland, 1990.',
  'a - Lage: Auf einem Hügel am Musterfluss.',
  'b - Chronologie: Mustereisenzeit bis Musterperserzeit.¹',
  'Funde: Glyptik Nr. 12, 13a; Terrakotten Tf. 9,1.',
].join('\n')
const PT = [
  'Tell Musterhügel - B5',
  'E. Musterfrau, Grabungen im Musterland, 1990.',
  'a - Localização: Numa colina junto ao rio-modelo.',
  'b - Cronologia: da Idade do Ferro-modelo ao período persa-modelo.¹',
  'Achados: glíptica Nr. 12, 13a; terracotas Tf. 9,1.',
].join('\n')

const resumo = (texto: string, outro: string | null) => linhasDoSitio(texto, outro).map((l) => [l.tipo, l.etiqueta, l.texto])

describe('linhasDoSitio', () => {
  it('o português: o cabeçalho, a bibliografia como impressa, as partes com a etiqueta e «Achados»', () => {
    expect(resumo(PT, DE)).toEqual([
      ['cabecalho', null, 'Tell Musterhügel - B5'],
      ['impresso', null, 'E. Musterfrau, Grabungen im Musterland, 1990.'],
      ['parte', 'a · Localização', 'Numa colina junto ao rio-modelo.'],
      ['parte', 'b · Cronologia', 'da Idade do Ferro-modelo ao período persa-modelo.¹'],
      ['parte', 'Achados', 'glíptica Nr. 12, 13a; terracotas Tf. 9,1.'],
    ])
  })

  it('o alemão: as etiquetas como impressas («a · Lage», «Funde»)', () => {
    expect(resumo(DE, PT).map(([tipo, etiqueta]) => [tipo, etiqueta])).toEqual([
      ['cabecalho', null],
      ['impresso', null],
      ['parte', 'a · Lage'],
      ['parte', 'b · Chronologie'],
      ['parte', 'Funde'],
    ])
  })

  it('cada linha diz onde começa no texto inteiro (UTF-16), sem a etiqueta', () => {
    for (const texto of [DE, PT])
      for (const l of linhasDoSitio(texto, null)) expect(texto.slice(l.inicio, l.inicio + l.texto.length)).toBe(l.texto)
  })

  it('o bloco impresso: o que o tradutor deixou igual antes da primeira parte, e a linha «= …»; o resto é texto', () => {
    const de = ['Muster - B5 (Gräber)', 'phönizisch Mstr', '= neumusterisch Muster', 'A. Autor, Musterbuch, 1980.', 'Muster liegt am Meer.'].join('\n')
    const pt = ['Muster - B5 (Gräber)', 'fenício Mstr', '= neomusteriano Muster', 'A. Autor, Musterbuch, 1980.', 'Muster fica junto ao mar.'].join('\n')
    expect(resumo(pt, de).map(([tipo]) => tipo)).toEqual(['cabecalho', 'texto', 'impresso', 'impresso', 'texto'])
  })

  it('sem tradução: a bibliografia logo abaixo do cabeçalho é impressa, e a prosa que vem depois é texto', () => {
    const de = ['Muster - C4', 'A. Autor, Musterbuch, 1980.', 'Muster liegt am Meer.', 'a - Lage: Am Meer.'].join('\n')
    expect(resumo(de, null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'impresso', 'texto', 'parte'])
  })

  it('sem tradução: a linha de outros nomes logo abaixo do cabeçalho é texto, e a bibliografia na linha seguinte é impressa', () => {
    const de = ['Muster - B5', 'musterisch Mstr, griechisch Mustros', 'M.V. Musterfrau/C.-L. Mustermann, Musterbuch, MB 3, 1971, 5-9.', 'a - Lage: Am Meer.'].join('\n')
    expect(resumo(de, null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'texto', 'impresso', 'parte'])
    const nome = ['Muster - B5', 'Antiker Name: Mustra', 'J. C. Muster, Musterstadt, Musterort 1990, 12.'].join('\n')
    expect(resumo(nome, null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'texto', 'impresso'])
  })

  it('sem tradução e sem bibliografia: a prosa logo abaixo do cabeçalho é texto (com algarismos, mas sem iniciais)', () => {
    const de = ['Muster - C2', '3,5 km nördlich von Muster. Er wird als Mustra identifiziert (S. 1990).', 'Funde: Glyptik Nr. 12.'].join('\n')
    expect(resumo(de, null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'texto', 'parte'])
    // iniciais sem ano não bastam, e uma abreviatura de palavra («Arab.») não é inicial
    expect(resumo('Muster - C2\nA. B. liegt am Meer.\nArab. Tell Muster, 1990.', null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'texto', 'texto'])
  })

  it('as linhas dos achados com outro rótulo também levam a etiqueta, como impressa', () => {
    const de = [
      'Muster - B5',
      'A. Autor, Musterbuch, 1980.',
      'Weitere Funde: Terrakotten Typ 1a.',
      'Ohne genaue Fundortangabe publizierte Funde: Glyptik Nr. 12.',
      'Weitere, ohne genaue Fundortangabe publizierte Funde: Glyptik Nr. 13a.',
    ].join('\n')
    expect(resumo(de, null).slice(2)).toEqual([
      ['parte', 'Weitere Funde', 'Terrakotten Typ 1a.'],
      ['parte', 'Ohne genaue Fundortangabe publizierte Funde', 'Glyptik Nr. 12.'],
      ['parte', 'Weitere, ohne genaue Fundortangabe publizierte Funde', 'Glyptik Nr. 13a.'],
    ])
    const pt = ['Muster - B5', 'Bib.', 'Achados publicados sem indicação precisa do local: glíptica Nr. 12.', 'Outros achados: terracotas.'].join('\n')
    expect(resumo(pt, null).slice(2).map(([tipo, etiqueta]) => [tipo, etiqueta])).toEqual([
      ['parte', 'Achados publicados sem indicação precisa do local'],
      ['parte', 'Outros achados'],
    ])
    // «Fundort» não é «Funde», e uma frase com «.» antes do «:» não é rótulo
    const prosa = ['Muster - B5', 'Bib.', 'Fundort unbekannt: Muster.', 'Die Funde sind verloren. Siehe: Muster.'].join('\n')
    expect(resumo(prosa, null).slice(2).map(([tipo]) => tipo)).toEqual(['texto', 'texto'])
  })

  it('uma linha com «-» e «:» no meio da frase não é parte', () => {
    expect(resumo('Muster - C4\nA. Autor, Musterbuch, 1980.\nDie Schicht A - jünger: so der Ausgräber.', null).map(([tipo]) => tipo)).toEqual(['cabecalho', 'impresso', 'texto'])
  })
})

describe('trechoDaLinha', () => {
  const base: TrechoDoParagrafo = {
    id: 'PA-X-ANH.muster-txt-1',
    texto: 'Kopf\na - Lage: Am 𝔐usterfluss bei Muster.',
    caminho: ['Anhang', 'Muster'],
    ordinal: 1,
    pagina: 208,
    portugues: 'Kopf\na - Localização: No rio 𝔐usterfluss perto de Muster.',
    // «Muster» do fim, em code points (o 𝔐 conta 1)
    termos: [{ glId: 'GL-000001', inicio: 50, fim: 56 }],
    estado: 'machine',
    desatualizada: false,
    ingles: null,
    // «Muster» do fim, em UTF-16 (o 𝔐 conta 2)
    correcoes: [{ inicio: 35, fim: 41, lido: 'Mnster', regra: 'OCR' }],
    correcoesDoIngles: [],
    paginaDoIngles: null,
  }

  it('o português da linha, com os termos deslocados em code points', () => {
    const linha = linhasDoSitio(base.portugues!, base.texto)[1]!
    const t = trechoDaLinha(base, 'pt', linha, 1)
    expect(t.id).toBe('PA-X-ANH.muster-txt-1#1')
    expect(t.portugues).toBe('No rio 𝔐usterfluss perto de Muster.')
    expect(t.termos).toEqual([{ glId: 'GL-000001', inicio: 28, fim: 34 }])
    expect([...t.portugues!].slice(28, 34).join('')).toBe('Muster')
  })

  it('o alemão da linha, com as correções deslocadas em UTF-16; o que fica fora da linha sai', () => {
    const linha = linhasDoSitio(base.texto, base.portugues)[1]!
    const t = trechoDaLinha(base, 'de', linha, 1)
    expect(t.texto).toBe('Am 𝔐usterfluss bei Muster.')
    expect(t.correcoes).toEqual([{ inicio: 20, fim: 26, lido: 'Mnster', regra: 'OCR' }])
    expect(t.texto.slice(20, 26)).toBe('Muster')
    const cabecalho = trechoDaLinha(base, 'de', linhasDoSitio(base.texto, null)[0]!, 0)
    expect(cabecalho.correcoes).toEqual([])
  })
})
