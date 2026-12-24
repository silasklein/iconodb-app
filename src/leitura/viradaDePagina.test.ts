import { describe, expect, it } from 'vitest'
import { continuaNoSeguinte, paragrafosDaLeitura } from './viradaDePagina'

/** Textos inventados. */
const t = (texto: string, pagina: number | null = 10, portugues: string | null = 'tradução') => ({ texto, pagina, portugues })
const CHEIA = 'Les maquettes d’essai de la série inventée sont toutes percées d’une porte et'

describe('o parágrafo cortado pela virada da página', () => {
  it('a frase aberta continua no trecho que começa em minúscula, com ou sem mudança de página, e as chamadas de nota não contam', () => {
    expect(continuaNoSeguinte(t(CHEIA), t('d’une fenêtre inventée.', 11))).toBe(true)
    expect(continuaNoSeguinte(t(CHEIA), t('d’une fenêtre inventée.'))).toBe(true)
    expect(continuaNoSeguinte(t(`${CHEIA}¹²`), t('«d’une» fenêtre inventée.', 11))).toBe(true)
    expect(continuaNoSeguinte(t(`${CHEIA} (cf. fig. 3)`), t('d’une fenêtre inventée.', 11))).toBe(true)
  })

  it('a palavra que pede a seguinte continua numa maiúscula ou num travessão da outra página; na mesma página, não', () => {
    expect(continuaNoSeguinte(t(CHEIA, 10), t('Testville, d’une fenêtre.', 11))).toBe(true)
    expect(continuaNoSeguinte(t(CHEIA, 10), t('Testville, d’une fenêtre.', 10))).toBe(false)
    expect(continuaNoSeguinte(t('Les maquettes d’essai de la série inventée sont percées d’une porte', 10), t('Testville est loin.', 11))).toBe(false)
  })

  it('a frase fechada, o título curto, o item, a abreviatura, o quadro e o aviso ficam na própria linha', () => {
    expect(continuaNoSeguinte(t('Les maquettes d’essai de la série inventée sont toutes percées d’une porte.'), t('d’une fenêtre.', 11))).toBe(false)
    expect(continuaNoSeguinte(t('Les maquettes d’essai de la série inventée sont dites « à porte ».¹'), t('d’une fenêtre.', 11))).toBe(false)
    expect(continuaNoSeguinte(t('Les maquettes d’essai'), t('d’une fenêtre inventée.', 11))).toBe(false)
    for (const item of ['a) d’une fenêtre', '(ii) d’une fenêtre', '- d’une fenêtre', 'b. d’une fenêtre (ex.)', 'ouv. : rangée d’ouvertures', 'x | y | z\na | b | c', '[equação: imagem no original, p. 11]'])
      expect(continuaNoSeguinte(t(CHEIA), t(item, 11))).toBe(false)
  })

  it('«d. h.», «a. C.» não são itens', () => {
    for (const x of ['d. h. die erfundene Reihe', 'a. C. 1200 inventado']) expect(continuaNoSeguinte(t(CHEIA), t(x, 11))).toBe(true)
  })

  it('depois de dois-pontos, só o texto comprido continua', () => {
    const lista = 'Les maquettes d’essai de la série inventée se partagent en deux groupes :'
    expect(continuaNoSeguinte(t(lista), t('elles sont toutes percées d’une porte et d’une fenêtre.', 11))).toBe(true)
    expect(continuaNoSeguinte(t(lista), t('nos. 1-2, 31-32', 11))).toBe(false)
  })

  it('o trecho sem tradução ao lado de um traduzido não se junta', () => {
    expect(continuaNoSeguinte(t(CHEIA), t('d’une fenêtre inventée.', 11, null))).toBe(false)
  })

  it('os grupos: três pedaços seguidos fazem um parágrafo só, na ordem', () => {
    const ts = [t('Primeiro.'), t(CHEIA), t(`d’une fenêtre, ${CHEIA.toLowerCase()}`, 11), t('d’un toit.', 12), t('Dernier.', 12)]
    expect(paragrafosDaLeitura(ts).map((g) => g.length)).toEqual([1, 3, 1])
    expect(paragrafosDaLeitura(ts).flat()).toEqual(ts)
  })
})
