import { comObjetoNoTipo, FIGURAS_MARCADAS, fonteDoTrecho, LIVROS_DE_AUTOR, lugarNoOutroLivro, livroComVolume, marcaDoLivro, numeroNaTela, outraObraDoAutor, pecaNoLivro, rotuloDoLivro, semQuebraNoNumero } from './rotulos'

/** Os nomes dos livros de um autor (o Keel, e os dos períodos persa e helenístico; 26/12/2026) e das publicações do usuário. */
describe('a marca do livro na ficha', () => {
  it('as setas da leitura não passam de uma obra do autor para outra; nos volumes de um livro só, passam', () => {
    expect(outraObraDoAutor('LEITH', '1997', '2000')).toBe(true)
    expect(outraObraDoAutor('LEITH', '2000', '2000')).toBe(false)
    expect(outraObraDoAutor('IPIAO', 'I', 'II')).toBe(false)
  })
  it('é a sigla; nas publicações do usuário, «SKC»; nos livros de um autor, o nome dele', () => {
    expect(['GGG', 'IPIAO', 'KLEIN', 'KEEL', 'UEHLINGER'].map(marcaDoLivro)).toEqual(['GGG', 'IPIAO', 'SKC', 'Keel', 'Uehlinger'])
  })
  it('nenhum livro de autor aparece pela sigla em maiúsculas', () => {
    for (const s of LIVROS_DE_AUTOR.filter((x) => x !== 'IDD')) expect(marcaDoLivro(s)).not.toBe(s)
    expect(numeroNaTela('UEHLINGER-1284')).toBe('Uehlinger-1284')
  })
  it('o IDD é um dicionário de muitos autores: a sigla é o nome dele, e não leva o ano', () => {
    expect([marcaDoLivro('IDD'), livroComVolume('IDD', '2017'), pecaNoLivro('IDD', '2017', '2017, Anat 1')]).toEqual(['IDD', 'IDD', 'IDD, Anat 1'])
  })
  it('o Keel de 2007 é «Keel 2007», na marca, na leitura e nas peças', () => {
    expect([marcaDoLivro('KEELII'), livroComVolume('KEELII', '2007'), pecaNoLivro('KEELII', '2007', '2007, fig. 28')]).toEqual(['Keel 2007', 'Keel 2007', 'Keel 2007, fig. 28'])
  })
  it('as figuras citadas deles vêm marcadas do pacote', () => {
    for (const s of LIVROS_DE_AUTOR) expect(FIGURAS_MARCADAS.has(s)).toBe(true)
  })
})

describe('o rótulo no fim da linha', () => {
  it('não separa o «nº» e a «fig.» do número', () => {
    expect(semQuebraNoNumero('Uehlinger 1999, nº 2')).toBe('Uehlinger 1999, nº\u00a02')
    expect(semQuebraNoNumero('SKC 2021b, fig. 2a · SKC 2025b, fig. 27a')).toBe('SKC 2021b, fig.\u00a02a · SKC 2025b, fig.\u00a027a')
    expect(semQuebraNoNumero('GGG 175c')).toBe('GGG 175c')
  })
})

describe('a linha «Tipo» com o objeto', () => {
  it('é a dos estudos de outros autores; o título dessas peças é só o tipo', () => {
    expect(['UEHLINGER', 'LEITH', 'KEEL', 'IPIAO', null].map(comObjetoNoTipo)).toEqual([true, true, false, false, false])
  })
})

describe('a peça de outro livro que o texto lê', () => {
  it('ao lado do trecho, a página dele; as outras peças ficam como estão', () => {
    expect(fonteDoTrecho('LEITH-1997-Q01', 'Leith 1997, p. 211, 215 (Crowfoot 15.42)', 215)).toBe('Leith 1997, p. 215')
    expect(fonteDoTrecho('LEITH-1997-Q08', 'Leith 1997, WD 22', 24)).toBe('Leith 1997, WD 22')
    expect(fonteDoTrecho('LEITH-1997-Q01', 'Leith 1997, p. 211 (Stern, fig. 317)', null)).toBe('Leith 1997, p. 211 (Stern, fig. 317)')
    expect(fonteDoTrecho('GGG-0360a', 'GGG: 360a', 445)).toBe('GGG: 360a')
  })
})

it('o lugar no livro que só cita a peça: o volume do id ou o que se passa, a página e a nota', () => {
  expect(lugarNoOutroLivro('PA-BECK-2002-18.1-txt-4', 409)).toBe('Beck 2002, p. 409')
  expect(lugarNoOutroLivro('PA-BECK-2002-18.1-nota-8', 409)).toBe('Beck 2002, p. 409, n. 8')
  expect(lugarNoOutroLivro('PA-BENSHLOMO-2010-3.1.1.1-txt-4', 37)).toBe('Ben-Shlomo 2010, p. 37')
  expect([rotuloDoLivro('PAZ'), livroComVolume('PAZ', '2007')]).toEqual(['Paz', 'Paz 2007'])
  expect(['NEGBI', 'MOOREY', 'BRIFFA', 'DARBY', 'KLETTER', 'HULSTER'].map(rotuloDoLivro)).toEqual(['Negbi', 'Moorey', 'Briffa', 'Darby', 'Kletter', 'de Hulster'])
  // nas Coleções e nas marcas, só o nome, como «Beck» e «Leith»; nas referências, com o ano (pedido do usuário, 31/12/2026, 16:14)
  expect([rotuloDoLivro('BENSHLOMO'), rotuloDoLivro('FIGUERAS'), livroComVolume('BENSHLOMO', '2010'), livroComVolume('FIGUERAS', '2013'), livroComVolume('PRESS', '2012')]).toEqual(['Ben-Shlomo', 'Figueras', 'Ben-Shlomo 2010', 'Figueras 2013', 'Ashkelon 4'])
  expect(lugarNoOutroLivro('PA-YAV-II-K18.3.6-txt-2', 235)).toBe('YAV II, p. 235')
  expect(lugarNoOutroLivro('PA-IPIAO-III.S.18-ovw-1', 18, 'III')).toBe('IPIAO III, p. 18')
  expect(lugarNoOutroLivro('PA-GGG-§27-nota-20', null)).toBe('GGG, n. 20')
})
