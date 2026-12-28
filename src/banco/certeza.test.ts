import { maisCerta, motivosPrincipais } from './certeza'

/** A regra do motivo (plano 1, 22/12/2026). Termos inventados. */
const c = (texto: string | null, certeza: 'asserted' | 'probable' | 'possible' | 'questioned' | null) => ({ texto, certeza })

describe('os motivos que resumem a peça', () => {
  it('o que a fonte afirma vem antes do que só é possível, e é um só', () => {
    expect(motivosPrincipais([c('leão de teste', 'possible'), c('árvore de teste', 'asserted'), c('ramo de teste', 'asserted')])).toEqual([c('árvore de teste', 'asserted')])
  })
  it('sem nenhum afirmado: até dois da maior certeza, na ordem do texto, sem repetir', () => {
    expect(motivosPrincipais([c('a', 'possible'), c('a', 'possible'), c('b', 'possible'), c('d', 'possible')])).toEqual([c('a', 'possible'), c('b', 'possible')])
    expect(motivosPrincipais([c('a', 'possible'), c('b', 'probable')])).toEqual([c('b', 'probable')])
  })
  it('a questionada pela fonte nunca é o motivo da peça', () => {
    expect(motivosPrincipais([c('deusa de teste', 'questioned'), c('escrita de teste', 'probable')])).toEqual([c('escrita de teste', 'probable')])
    expect(motivosPrincipais([c('deusa de teste', 'questioned')])).toEqual([])
  })
  it('a cena que a fonte nomeia vem antes da figura dela, entre as da mesma certeza (28/12/2026)', () => {
    const cena = (texto: string, certeza: 'asserted' | 'probable' | 'possible') => ({ texto, certeza, cena: true })
    expect(motivosPrincipais([c('herói de teste', 'asserted'), cena('combate de teste', 'asserted'), cena('cortejo de teste', 'asserted')])).toEqual([c('combate de teste', 'asserted')])
    expect(motivosPrincipais([c('herói de teste', 'asserted'), cena('combate de teste', 'possible')])).toEqual([c('herói de teste', 'asserted')])
    expect(motivosPrincipais([c('a', 'possible'), c('b', 'possible'), cena('combate de teste', 'possible')])).toEqual([c('combate de teste', 'possible'), c('a', 'possible')])
  })
  it('sem termo ou sem certeza, fica de fora', () => {
    expect(motivosPrincipais([c(null, 'asserted'), c('x', null)])).toEqual([])
  })
  it('entre duas certezas vale a mais certa', () => {
    expect(maisCerta(undefined, 'questioned')).toBe('questioned')
    expect(maisCerta('questioned', 'possible')).toBe('possible')
    expect(maisCerta('asserted', 'probable')).toBe('asserted')
  })
})
