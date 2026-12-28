// @vitest-environment node
/**
 * Segunda passada da CSSL (Tarefa 6): as hipóteses das descrições da CSSL, gravadas no `cssl.sqlite` com os nomes e as colunas
 * das tabelas do livro (`hypothesis`, `element`, `hypothesis_term`, `hypothesis_author`, `hypothesis_anchor_pt`), entram em
 * «Hipóteses por nível» do objeto, no verbete, na hipótese pelo id, na contagem e na busca. Sobre uma cópia do pacote sintético
 * com as tabelas e uma peça só da CSSL; o pacote sem elas não muda.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { AUTOR, ITEM, pacoteComHipotesesDaCssl } from '../../tests/suporte/csslComHipoteses'
import { candidatoAMotivo } from '../item/rotulos'
import { ESQUEMA_DA_CSSL } from './arquivos'
import { abrirBanco, executar, usarMotor } from './cliente'
import { contagens, hipotese, item, resumosDosItens, textoDaHipotese, verbete, verbetes } from './consultas'

describe('as hipóteses da CSSL', () => {
  let pacote: { raiz: string; limpar: () => void }
  let antes = 0
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
    antes = (await contagens()).hipoteses
    usarMotor(null)
    pacote = pacoteComHipotesesDaCssl()
    usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
    await abrirBanco()
  })
  afterAll(() => {
    usarMotor(null)
    pacote.limpar()
  })

  it('o objeto ligado (TESTEN-G0013, PE00005): a hipótese da CSSL entra em «Hipóteses por nível», com a fonte e o autor', async () => {
    const d = (await item('PE00005'))!
    const h = d.hipotesesPorNivel.iconographic.find((x) => x.id === 'HY-990001')
    expect(h).toMatchObject({ publicacao: 'CSSL', locator: 'CSSL Teste-CSSL 1', citacao: 'leão-de-teste', modalidade: 'asserted' })
    expect(h!.termos.map((t) => t.glId)).toEqual(['GL-900001'])
    expect(h!.autores).toEqual([{ nome: AUTOR, papel: 'author' }])
    expect(h!.alvo.numero).toBe('PE00005')
  })

  it('a peça só da CSSL: as hipóteses dela, por nível, a do elemento com o rótulo', async () => {
    const d = (await item('SD00001'))!
    expect(d.hipotesesPorNivel.iconographic.map((x) => x.id)).toEqual(['HY-990002'])
    expect(d.hipotesesPorNivel.iconographic[0]!.alvo).toMatchObject({ tipo: 'element', rotulo: 'deus', numero: 'SD00001', itemId: ITEM })
    expect(d.hipotesesPorNivel.pre_iconographic.map((x) => x.id)).toEqual(['HY-990003'])
  })

  it('o verbete: as hipóteses e os objetos da CSSL', async () => {
    const v = (await verbete('GL-900001'))!
    expect(v.hipoteses.map((h) => h.id)).toEqual(expect.arrayContaining(['HY-990001', 'HY-990002', 'HY-990003']))
    expect(v.objetos.map((o) => o.numero)).toEqual(expect.arrayContaining(['PE00005', 'SD00001']))
  })

  it('a hipótese pelo id e a contagem', async () => {
    expect(await hipotese('HY-990002')).toMatchObject({ id: 'HY-990002', publicacao: 'CSSL', modalidade: 'probable' })
    expect((await contagens()).hipoteses).toBe(antes + 3)
  })


  it('o registro ligado a dois objetos: a hipótese da CSSL é do objeto nos dois, e o verbete lista os dois', async () => {
    const d = (await item('F200002'))!
    expect(d.hipotesesPorNivel.iconographic.map((h) => h.id)).toContain('HY-990001')
    expect(d.outrasHipoteses.map((h) => h.id)).not.toContain('HY-990001')
    expect((await verbete('GL-900001'))!.objetos.map((o) => o.numero)).toEqual(expect.arrayContaining(['PE00005', 'F200002', 'SD00001']))
  })

  it('o motivo no cartão vem com a certeza da fonte (22/12/2026)', async () => {
    const [r] = await resumosDosItens([ITEM], 'dada')
    expect(r!.motivos).toEqual([{ texto: 'leão-de-teste', certeza: 'probable' }])
  })

  it('no verbete, a peça vale pela hipótese mais certa: SD00001 tem uma provável e uma afirmada', async () => {
    const v = (await verbete('GL-900001'))!
    expect(v.objetos.find((o) => o.numero === 'SD00001')!.certezaDoTermo).toBeUndefined()
    // CA00002: só a provável do livro (HY-900003)
    expect(v.objetos.find((o) => o.numero === 'CA00002')!.certezaDoTermo).toBe('probable')
  })

  it('o texto que sustenta a hipótese: a descrição do registro (CSSL) ou o trecho do livro', async () => {
    expect(await textoDaHipotese((await hipotese('HY-990002'))!)).toEqual({ original: 'Standing god, probably Horus, before him a lion.', lingua: 'en', pt: null, termos: [] })
    const doLivro = (await textoDaHipotese((await hipotese('HY-900003'))!))!
    expect(doLivro.lingua).toBe('de')
    expect(doLivro.pt).toBeTruthy()
    expect(await textoDaHipotese({ id: 'HY-000000', passagemId: null, publicacao: 'TESTE' })).toBeNull()
  })

  it('a lista do Glossário conta os objetos do verbete como a página dele, com os da CSSL (B-1, 04/12/2026)', async () => {
    const naLista = (await verbetes()).find((v) => v.id === 'GL-900001')!
    expect(naLista.objetos).toBe((await verbete('GL-900001'))!.objetos.filter((o) => o.certezaDoTermo !== 'questioned').length)
  })
})

describe('a cena no resumo da peça da CSSL (28/12/2026)', () => {
  let pacote: { raiz: string; limpar: () => void }
  beforeAll(async () => {
    pacote = pacoteComHipotesesDaCssl()
    usarMotor(await bancoDeTeste({ raiz: pacote.raiz, escrita: true }))
    await abrirBanco()
    // o 2º termo da mesma hipótese («leão-de-teste; amuleto de prova») passa a nomear uma cena
    await executar("UPDATE main.glossary_entry SET facet = 'cenas' WHERE id = 'GL-900010'")
    await executar(`INSERT INTO ${ESQUEMA_DA_CSSL}.hypothesis_term VALUES ('HY-990002', 'GL-900010', 2)`)
  })
  afterAll(() => {
    usarMotor(null)
    pacote.limpar()
  })

  it('o cartão mostra a cena antes da figura; a hipótese diz qual termo é a cena', async () => {
    const [r] = await resumosDosItens([ITEM], 'dada')
    expect(r!.motivos).toEqual([{ texto: 'amuleto de prova', certeza: 'probable' }, { texto: 'leão-de-teste', certeza: 'probable' }])
    const h = (await item('SD00001'))!.hipotesesPorNivel.iconographic[0]!
    expect(h.termos.map((t) => [t.glId, t.cena ?? false])).toEqual([['GL-900001', false], ['GL-900010', true]])
    expect(candidatoAMotivo(h)).toEqual({ texto: 'amuleto de prova', certeza: 'probable', cena: true })
  })
})
