import { numeroComoImpresso, rotuloDaSubcolecao, tituloDoGrupo } from './tituloDoGrupo'

// Decisão 81 (a1 = B): o grupo de cima com subcoleções leva o número do livro antes do título.
const G1 = { titulo: 'Animais de teste e figuras de prova', tituloDe: '1. Testtiere und Probefiguren' }

describe('tituloDoGrupo', () => {
  it('com subcoleções e número: «1. <título>»; a contagem (Grupo) ou a lista (GrupoDetalhe)', () => {
    expect(tituloDoGrupo({ ...G1, numero: '1', paiId: null, subcolecoes: 2 })).toEqual({ texto: '1. Animais de teste e figuras de prova' })
    expect(tituloDoGrupo({ ...G1, numero: '1', subcolecoes: [{}, {}] }).texto).toBe('1. Animais de teste e figuras de prova')
  })

  it('sem subcoleções: só o título, mesmo com número', () => {
    expect(tituloDoGrupo({ ...G1, numero: '1', subcolecoes: 0 }).texto).toBe('Animais de teste e figuras de prova')
    expect(tituloDoGrupo({ ...G1, numero: '1', subcolecoes: [] }).texto).toBe('Animais de teste e figuras de prova')
  })

  it('com subcoleções e numero NULL (ou sem o campo, pacote 5–8): só o título', () => {
    expect(tituloDoGrupo({ ...G1, numero: null, subcolecoes: 2 }).texto).toBe('Animais de teste e figuras de prova')
    expect(tituloDoGrupo({ ...G1, subcolecoes: 2 }).texto).toBe('Animais de teste e figuras de prova')
    expect(tituloDoGrupo(G1).texto).toBe('Animais de teste e figuras de prova')
  })

  it('numa subcoleção (paiId) não põe número: ela o mostra à parte', () => {
    expect(tituloDoGrupo({ titulo: 'Animais de prova', tituloDe: 'Probetiere', numero: '1.1', paiId: 'GR-TESTE-I-01', subcolecoes: 0 }).texto).toBe('Animais de prova')
  })

  it('o número com ponto no fim não dobra o ponto', () => {
    expect(tituloDoGrupo({ ...G1, numero: '2.', subcolecoes: 1 }).texto).toBe('2. Animais de teste e figuras de prova')
  })

  it('em alemão: o título do livro, marcado `de`; não repete o número que ele já traz', () => {
    expect(tituloDoGrupo({ ...G1, numero: '1', subcolecoes: 2 }, 'de')).toEqual({ texto: '1. Testtiere und Probefiguren', lang: 'de' })
    expect(tituloDoGrupo({ titulo: 'x', tituloDe: 'Testtiere', numero: '1', subcolecoes: 2 }, 'de')).toEqual({ texto: '1. Testtiere', lang: 'de' })
  })

  it('o capítulo que o livro numera por escrito não leva o número antes (Passo 4: era «1. Capítulo 1: …»)', () => {
    const c = { titulo: 'Capítulo 1: Um ensaio', tituloDe: 'Chapter One: A Test', numero: '1', subcolecoes: 3 }
    expect(tituloDoGrupo(c).texto).toBe('Capítulo 1: Um ensaio')
    expect(tituloDoGrupo(c, 'de', 'en')).toEqual({ texto: 'Chapter One: A Test', lang: 'en' })
    expect(tituloDoGrupo({ ...c, titulo: 'Capítulos de ensaio' }).texto).toBe('1. Capítulos de ensaio')
  })
})

describe('rotuloDaSubcolecao (Tarefa 6, revisão da Tarefa 25, 4: o mesmo rótulo no «No livro» e no caminho do §)', () => {
  it('o número simples leva o ponto; o composto ou a faixa, não', () => {
    expect(rotuloDaSubcolecao('1', 'Selos de prova')).toBe('1. Selos de prova')
    expect(rotuloDaSubcolecao('IV', 'Selos de prova')).toBe('IV. Selos de prova')
    expect(rotuloDaSubcolecao('2.', 'Selos de prova')).toBe('2. Selos de prova')
    expect(rotuloDaSubcolecao('1.2', 'Figuras de prova')).toBe('1.2 Figuras de prova')
    expect(rotuloDaSubcolecao('1.2–1.3', 'Figuras de prova')).toBe('1.2–1.3 Figuras de prova')
  })

  it('o número da Nunn (Tarefa 23 da Nunn): a letra e o composto de letra, romano e arábico, como o livro imprime', () => {
    expect(rotuloDaSubcolecao('B', 'Os tipos-modelo')).toBe('B. Os tipos-modelo')
    expect(rotuloDaSubcolecao('A.I.1', 'O primeiro grupo')).toBe('A. I. 1. O primeiro grupo')
    expect(rotuloDaSubcolecao('AI', 'As tigelas')).toBe('AI As tigelas')
    // o artigo «A» do português não é o número «A»; o alemão impresso já numerado fica como está
    expect(rotuloDaSubcolecao('A', 'A fabricação-modelo')).toBe('A. A fabricação-modelo')
    expect(rotuloDaSubcolecao('A', 'A. Die Musterherstellung')).toBe('A. Die Musterherstellung')
    expect(numeroComoImpresso('A.I.1')).toBe('A. I. 1')
    expect(numeroComoImpresso('1.2–1.3')).toBe('1.2–1.3')
  })

  it('o título que já começa pelo número não o repete; sem número, só o título', () => {
    expect(rotuloDaSubcolecao('1', '1. Testsiegel')).toBe('1. Testsiegel')
    expect(rotuloDaSubcolecao('1.2', '1.2 Prüfgestalten')).toBe('1.2 Prüfgestalten')
    expect(rotuloDaSubcolecao(null, 'Selos de prova')).toBe('Selos de prova')
    // a seção que o livro não numera vem com o número vazio (Passo 4: «Figuras antropomorfas», não «5. Figuras antropomorfas»)
    expect(rotuloDaSubcolecao('', 'Selos de prova')).toBe('Selos de prova')
    expect(rotuloDaSubcolecao('', 'Selos de prova')).toBe('Selos de prova')
  })
})
