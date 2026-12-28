import { caminhoDaForma, caminhoPorExtenso, classeDaForma, formaDoTipoEmPortugues, formasDoObjeto, ordemDoTipo, type Forma } from './formas'

const F = (codigo: string, pai: string, rotulo: string, completo = rotulo, resto = 0): [string, Forma] => [codigo, { codigo, pai, rotulo, completo, resto }]
const arvore = new Map([F('escaraboide', 'selo-estampar', 'Escaraboide'), F('escaraboide.II', 'escaraboide', 'Tipo II', 'Escaraboide, tipo II'), F('selo-estampar.sem', 'selo-estampar', 'Forma não indicada', 'Selo de estampar sem forma indicada', 2)])
const formas = { arvore, doObjeto: new Map() }

describe('os subtipos dos objetos', () => {
  it('o caminho vai da forma mais precisa à primeira debaixo da classe', () => {
    expect(caminhoDaForma(arvore, 'escaraboide.II')).toEqual(['escaraboide.II', 'escaraboide'])
    expect(caminhoPorExtenso(arvore, 'escaraboide.II')).toEqual(['Escaraboide', 'Tipo II'])
    expect(classeDaForma(arvore, 'escaraboide.II')).toBe('selo-estampar')
    expect([caminhoDaForma(arvore, 'nada'), classeDaForma(arvore, 'nada')]).toEqual([[], null])
  })

  it('o objeto sem forma fica em «Forma não indicada»; a classe trocada pela pessoa deixa a forma do livro de fora', () => {
    expect(formasDoObjeto(formas, undefined, 'selo-estampar')).toEqual(['selo-estampar.sem'])
    expect(formasDoObjeto(formas, 'escaraboide.II', 'selo-estampar')).toEqual(['escaraboide.II', 'escaraboide'])
    expect(formasDoObjeto(formas, 'escaraboide.II', 'estatueta')).toEqual([])
    expect(formasDoObjeto({ arvore: new Map(), doObjeto: new Map() }, undefined, 'selo-estampar')).toEqual([])
  })

  it('o tipo escrito numa ficha SKC diz a forma', () => {
    expect(['Escaravelho de esteatita', 'Conoide.', 'Impressão em bula', 'Alça de jarro com impressão', 'Selo'].map(formaDoTipoEmPortugues)).toEqual(['escaravelho', 'conoide', 'impressao.bula', 'impressao.alca', undefined])
  })

  it('os tipos numerados ficam na ordem dos números', () => {
    expect(['Tipo II', 'Tipo V', 'Oval'].map(ordemDoTipo)).toEqual([1, 4, -1])
  })
})
