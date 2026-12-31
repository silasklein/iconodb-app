// @vitest-environment node
/**
 * Nunn, Tarefa 22: o pacote do schema 12 e o livro em capítulos, sobre o pacote sintético (tests/fixtures/pacote).
 *
 * O `TESTEN` é o modelo da Nunn (obra sem volumes): o capítulo 2 («2. Kapitel Die Musterterrakotten»: o texto antes da 1ª
 * seção `K2`, a seção `K2.A` com a Abb. 1, as seções `K2.B.III.1`–`K2.B.III.3` e as notas 1–3 do capítulo), o capítulo 3
 * (o texto `K3`, a seção `K3.A` e a nota 1, que recomeça; o catálogo G com 12, 13 e o 13a sem figura; o bloco de lista
 * `K3.D.AI` e a figura K 7), e o Anhang de dois sítios (`ANH.musterhugel`, com a nota do Anhang, e
 * `ANH.hirbet-musterquelle`). As figuras T 1 e T 2 (Tf. 9,1 e 9,2), a remissão ao § 2 do TESTEG, uma correção de leitura.
 * Tudo inventado (repositório público).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { armazemComPacote, bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_11 } from '../../tests/suporte/fonteDeTeste'
import { SCHEMA_ESPERADO, SCHEMAS_ACEITOS, validarManifesto } from '../pacote/manifesto'
import { abrirBanco, executar, publicacoesAbertas, usarMotor } from './cliente'
import { item, livrosEmCapitulos, paragrafo, trechosDaFonte } from './consultas'
import { semORotulo } from '../leitura/rotulos'
import { citaAForma, fraseDaCitacao, fraseQueCitaAPeca, semChamadas } from './paragrafos'
import { obrasDeLeitura, ordemDaLeitura, passoDaLeitura, passoDoGrupo, passoDoItem, rotaDaEntrada, rotaDoTrecho, secaoDaObra, secoesQueCitam, tituloDaPosicao } from './leitura'
import { tituloDaSecao } from '../leitura/ordemDosCapitulos'

const manifesto = (schema: number) => ({ schema, gerado_em: '2026-11-22T00:00:00Z', publicacoes: [{ sigla: 'TESTE' }], arquivos: {} })
const CAP2 = '2. Kapitel Die Musterterrakotten'
const C_2B = [CAP2, 'B. Die Mustertypen', 'III. Sitzende Musterfiguren']

describe('o manifesto do schema 12', () => {
  it('é aceito, e é o esperado; os de antes continuam aceitos', () => {
    expect(SCHEMA_ESPERADO).toBe(13)   // o 13 (as categorias 9–11 da ficha, 05/12/2026) é o esperado agora
    expect(validarManifesto(manifesto(12)).schema).toBe(12)
    for (const v of [5, 6, 7, 8, 9, 10, 11, 13]) expect(SCHEMAS_ACEITOS).toContain(v)
    expect(() => validarManifesto(manifesto(15))).toThrow(/outra versão/)
  })
})

describe('o catálogo em que cada entrada é uma seção (26/12/2026)', () => {
  it.each([
    ['1997-B.1.WD7', ['B. Mustergruppe', '1. Musterreihe', 'WD 7. Musterfigur'], 39, 'WD\u00a07'],
    ['1997-G.GRA', ['G. Mustergruppe', 'Gold Ring A. Muster'], 179, 'GR-A'],
    ['1997-D.WDI.3.22B', ['D. Mustergruppe', 'WD I.3.22B. Muster'], 124, 'WD\u00a0I.3.22B'],
    ['1997-D.WD27.1', ['D. Mustergruppe', 'WD 27. Muster', 'Excursus: Muster'], 122, 'WD\u00a027 · p. 122'],
    ['1997-A.21', ['Introduction', 'Musterbilder'], 28, 'p. 28'],
    ['1997-B.2.0', ['B. Mustergruppe', '2. Musterreihe', 'Introductory Remarks'], 71, 'p. 71'],
    ['1997-0.1', ['Foreword'], null, 'Foreword'],
    ['1999-2.1', ['2.1 Muster'], 140, '§ 2.1'],
    ['2009-C2', ['II. Muster'], 9, 'Cap. II'],
    ['2009-C2.s9', ['II. Muster', 'Musterreihe', 'Musterort'], 14, 'Cap. II · p. 14'],
    // o livro que não numera as seções (Meshorer e Qedar 1999): pela página; no catálogo, a moeda
    ['1999-S6.5.1', ['Muster', 'Musterreihe'], 43, 'p. 43'],
    ['1999-CAT', ['Muster'], 83, 'p. 83'],
    ['1999-CAT.040', ['Muster', '40. Muster'], 90, 'nº 40'],
    ['1999-CAT.IC3', ['Muster', 'IC3. Muster'], 125, 'IC3'],
    ['2009-EP', ['[Epigraph]'], null, '[Epigraph]'],
  ] as const)('%s → %s', (localizador, caminho, pagina, titulo) => {
    expect(tituloDaSecao(localizador, caminho, 'en', pagina)).toBe(titulo)
  })
  it('o título embaixo do número não o repete', () => {
    expect(semORotulo('WD 7. Musterfigur', 'WD\u00a07')).toBe('Musterfigur')
    expect(semORotulo('WD 17, WD 36. Musterfigur', 'WD\u00a017')).toBe('WD 17, WD 36. Musterfigur')
    expect(semORotulo('2.1 Muster', '§ 2.1')).toBe('2.1 Muster')
  })
  it('a frase que cita a peça é a do lugar marcado, e não a primeira em que o número aparece', () => {
    const t = 'WD 52 é de um escaraboide. A outra (pl XXIII.1,2) tem um grifo.'
    expect(fraseDaCitacao(t, [{ antes: 'A outra (pl XXIII.1,', trecho: '2' }])).toBe('A outra (pl XXIII.1,2) tem um grifo.')
    expect(fraseDaCitacao(t, [{ antes: 'nada ', trecho: '2' }])).toBeNull()
  })
})

describe('o título do passo do livro em capítulos (decisão 110, q1 A e q8)', () => {
  it.each([
    ['K2.B.III.2', [CAP2], 'Kap. 2 · B. III. 2'],
    ['K2', [CAP2], 'Kap. 2'],
    ['K4.Typ16a', ['4. Kapitel X'], 'Kap. 4 · Typ 16a'],
    ['K6.D.AI', ['6. Kapitel X'], 'Kap. 6 · D. AI'],
    ['ANH.musterhugel', ['Anhang', 'Tell Musterhügel'], 'Anhang · Tell Musterhügel'],
    ['ANH', ['Anhang'], 'Anhang'],
    ['E.A', ['Einleitung', 'A. Vorbemerkung'], 'Einleitung · A'],
  ])('%s → %s', (localizador, caminho, titulo) => {
    expect(tituloDaSecao(localizador, caminho)).toBe(titulo)
  })
})

describe('a frase que cita a peça (revisão da Tarefa 22, m2)', () => {
  it.each([
    ['(Tf. 9,1-2)', 'Tf. 9,2', true],
    ['(Tf. 9,1–3)', 'Tf. 9,2', true],
    ['(Tf. 9,1-2)', 'Tf. 9,3', false],
    ['(Tf. 9,2)', 'Tf. 9,2', true],
    ['(Tf. 9,21)', 'Tf. 9,2', false],
    ['(Tf. 9,2a)', 'Tf. 9,2', false],
    ['(Tf. 9,2a)', 'Tf. 9,2a', true],
    ['(Tf. 19,2)', 'Tf. 9,2', false],
    ['Nr. 12 und', 'Nr. 12', true],
    ['Nr. 120 und', 'Nr. 12', false],
    ['Keramik AI/Nr. 907.', 'AI/Nr. 907', true],
  ])('%s com «%s»: %s', (frase, forma, cita) => {
    expect(citaAForma(frase, forma)).toBe(cita)
  })

  it('acha a frase da faixa, não a primeira do trecho', () => {
    expect(fraseQueCitaAPeca('Erste Musterzeile. Die Musterfigur (Tf. 9,1-3) sitzt.', null, ['Tf. 9,2'])).toEqual({ frase: 'Die Musterfigur (Tf. 9,1-3) sitzt.', lingua: 'original' })
    expect(fraseQueCitaAPeca('Erste Musterzeile. Zweite.', 'Primeira linha-modelo. Segunda.', ['Tf. 9,2'])).toEqual({ frase: 'Primeira linha-modelo.', lingua: 'pt' })
    // sem o número da peça, a linha do quadro (ou a frase) que uma hipótese sobre ela cita
    expect(fraseQueCitaAPeca('', 'Íbex\tLaquis¹\nAsno\tGezer²\nLeão\tArad', ['Tf. 9,2'], 13)).toEqual({ frase: 'Asno\tGezer²', lingua: 'pt' })
    expect(semChamadas('Asno¹⁵⁰ de 3 cm², Keel ⁵2001.¹²')).toBe('Asno de 3 cm², Keel ⁵2001.')
  })
})

describe('o livro em capítulos no pacote sintético', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))

  it('a ordem dos livros: o catálogo, o livro em parágrafos, o livro em capítulos e a tradução', async () => {
    expect((await publicacoesAbertas()).map((p) => p.sigla)).toEqual(['TESTE', 'TESTEG', 'TESTEN', 'TESTEGEN'])
    expect([...(await livrosEmCapitulos())]).toEqual(['TESTEN'])
  })

  it('TrechoDaFonte.caminho: o heading_path sem a sigla; null na descrição do catálogo', async () => {
    const trechos = await trechosDaFonte(['PA-TESTEN-K2.B.III.2-txt-1', 'PA-TESTE-I.S.10-ovw-1', 'PA-TESTEG-§2-txt-1', 'PA-TESTE-0001-cat-1'])
    const caminho = new Map(trechos!.map((t) => [t.id, t.caminho]))
    expect(caminho.get('PA-TESTEN-K2.B.III.2-txt-1')).toEqual([...C_2B, '2. Musterfiguren mit Kind'])
    expect(caminho.get('PA-TESTE-I.S.10-ovw-1')).toEqual(['Chalkolithikum (Teststufe)', '1. Testtiere und Probefiguren', '1.1 Probetiere'])
    expect(caminho.get('PA-TESTEG-§2-txt-1')).toEqual(['I. Testzeit und Probebilder', '1. Probesiegel der Teststufe'])
    expect(caminho.get('PA-TESTE-0001-cat-1')).toBeNull()
    expect((await paragrafo('TESTEG', 1))!.trechos[0]!.caminho).toEqual(['I. Testzeit und Probebilder'])
  })

  it('ItemDaFonte.semFigura: o selo de catálogo sem imagem; os apelidos do item', async () => {
    const sem = (await item('TESTEN-G0013a'))!
    expect(sem.itens[0]).toMatchObject({ id: 'TESTEN-G0013a', tipo: 'catalog', semFigura: true, apelidos: ['Gl. 13a'] })
    expect(sem.imagens).toEqual([])
    expect((await item('TESTEN-G0012'))!.itens[0]).toMatchObject({ semFigura: false, apelidos: ['Tf. 44,12', 'Gl. 12'] })
    expect((await item('TESTEN-T001'))!.itens[0]).toMatchObject({ tipo: 'figura', semFigura: false, apelidos: ['Tf. 9,1'] })
    expect((await item('TESTE-0001'))!.itens[0]).toMatchObject({ semFigura: false, apelidos: [] })
  })

  it('a ordem de leitura: as seções e o Anhang como passos de texto, as entradas G e K como passos de entrada', async () => {
    const passos = (await ordemDaLeitura('TESTEN'))!
    expect(passos.map((p) => (p.tipo === 'texto' ? p.localizador : p.chave))).toEqual([
      'K2', 'K2.A', 'K2.B.III.1', 'K2.B.III.2', 'K2.B.III.3', 'K3', 'K3.A', 'G12', 'G13', 'G13a', 'K3.D.AI', 'K7',
      'ANH.musterhugel', 'ANH.hirbet-musterquelle',
    ])
    const secao = passos[3]!
    expect(secao).toMatchObject({ tipo: 'texto', chave: 'PA-TESTEN-K2.B.III.2-txt-1', pagina: 47, rotulo: 'secao', posicao: { n: 2, total: 3 } })
    // a nota do capítulo fica no passo da seção que a chama; a legenda da Abb., no da seção dela
    expect(secao.tipo === 'texto' && secao.trechos).toEqual(['PA-TESTEN-K2.B.III.2-txt-1', 'PA-TESTEN-K2.B.III.2-txt-2', 'PA-TESTEN-K2-nota-1', 'PA-TESTEN-K2-nota-2'])
    expect(passos[1]!.tipo === 'texto' && passos[1]!.trechos).toEqual(['PA-TESTEN-K2.A-txt-1', 'PA-TESTEN-A001-cap-1'])
    expect(passos.at(-1)).toMatchObject({ rotulo: 'apendice', posicao: { n: 2, total: 2 } })
    expect(passos.find((p) => p.chave === 'G13a')).toMatchObject({ tipo: 'entrada', itemId: 'TESTEN-G0013a', grupo: 'GR-TESTEN-02-03', posicao: { n: 3, total: 3 } })
  })

  it('obrasDeLeitura e as entradas da leitura: o livro, o item e o grupo', async () => {
    expect((await obrasDeLeitura()).find((o) => o.sigla === 'TESTEN')).toEqual({
      sigla: 'TESTEN',
      volumes: [{ volume: '', rotulo: 'TESTEN', primeiro: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-txt-1') }],
    })
    expect(await passoDoItem('TESTEN-G0012')).toBe(rotaDaEntrada('TESTEN', 'G12'))
    expect(await passoDoItem('TESTEN-T001')).toBeNull()   // a figura T não é entrada: está nas seções
    expect(await passoDoGrupo('GR-TESTEN-01-02')).toBe(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1'))
    expect(await passoDoGrupo('GR-TESTEN-02-03')).toBe(rotaDaEntrada('TESTEN', 'G12'))
    expect(await tituloDaPosicao('TESTEN', rotaDaEntrada('TESTEN', 'G13a'))).toBe('TESTEN Gl. 13a')
    expect(await tituloDaPosicao('TESTEN', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-nota-2'))).toBe('Kap. 2 · B. III. 2')
  })

  it('secaoDaObra: a seção com o título, os trechos, as notas do capítulo, as menções, a remissão e os vizinhos', async () => {
    const s = (await secaoDaObra('TESTEN', 'K2.B.III.2'))!
    expect(s).toMatchObject({
      sigla: 'TESTEN',
      localizador: 'K2.B.III.2',
      ano: 2000,
      titulo: 'Kap. 2 · B. III. 2',
      tituloDaSecao: '2. Musterfiguren mit Kind',
      rotulo: 'secao',
      caminho: [...C_2B, '2. Musterfiguren mit Kind'],
      paginas: { primeira: 47, ultima: 48 },
      posicao: { n: 2, total: 3, de: 'III. Sitzende Musterfiguren' },
      rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'),
    })
    expect(s.grupos.map((g) => g.id)).toEqual(['GR-TESTEN-01', 'GR-TESTEN-01-02'])
    expect(s.trechos.map((t) => [t.id, t.pagina])).toEqual([['PA-TESTEN-K2.B.III.2-txt-1', 47], ['PA-TESTEN-K2.B.III.2-txt-2', 48]])
    expect(s.trechos[0]!.portugues).toMatch(/^O segundo grupo das figuras-modelo/)
    expect(s.trechos[0]!.caminho).toEqual([...C_2B, '2. Musterfiguren mit Kind'])
    const t0 = s.trechos[0]!
    expect(t0.correcoes).toEqual([{ inicio: t0.texto.indexOf('Musterfiguren'), fim: t0.texto.indexOf('Musterfiguren') + 13, lido: 'Musterfignren', regra: 'OCR' }])
    expect(s.notas.map((t) => [t.id, t.ordinal])).toEqual([['PA-TESTEN-K2-nota-1', 1], ['PA-TESTEN-K2-nota-2', 2]])
    expect(s.legendas).toEqual([])
    expect(s.referencias.map((r) => [r.itemId, r.serie, r.numero, r.apelidos])).toEqual([
      ['TESTEN-G0012', 'G', 12, ['Tf. 44,12', 'Gl. 12']],
      ['TESTEN-T001', 'T', 1, ['Tf. 9,1']],
      ['TESTEN-T002', 'T', 2, ['Tf. 9,2']],
    ])
    expect(s.figuras.map((f) => f.itemId).sort()).toEqual(['TESTEN-G0012', 'TESTEN-T001', 'TESTEN-T002'])
    expect(s.remissoes).toEqual([
      { trechoId: 'PA-TESTEN-K2.B.III.2-txt-1', bruto: 'Autorin 2021, 6', sigla: 'TESTEG', pagina: 6, trechoAlvo: 'PA-TESTEG-§2-txt-1', rota: '/paragrafo/TESTEG/2' },
    ])
    // o vizinho do mesmo capítulo, sem o «Kap. 2 ·» (Tarefa 23 da Nunn, tela 1)
    expect(s.anterior).toMatchObject({ rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1'), rotulo: 'B. III. 1', tipo: 'secao' })
    expect(s.anterior!.frase).toMatch(/^As figuras-modelo sentadas/)
    expect(s.seguinte).toMatchObject({ rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.3-txt-1'), rotulo: 'B. III. 3' })
  })

  it('secaoDaObra: as hipóteses dos trechos e das notas da seção (`passage_id`; segunda passada da Nunn, n8), na ordem do texto', async () => {
    const s = (await secaoDaObra('TESTEN', 'K2.B.III.2'))!
    expect(s.hipoteses.map((h) => [h.id, h.passagemId, h.citacao, h.alvo.numero, h.locator])).toEqual([
      ['HY-900301', 'PA-TESTEN-K2.B.III.2-txt-1', 'vgl. Musterglyptik', 'PE00004', 'TESTEN, Kap. 2 · B. III. 2'],
      ['HY-900302', 'PA-TESTEN-K2.B.III.2-txt-2', 'Die Musterfiguren mit Kind fehlen im Hinterland', 'PE00002', 'TESTEN, Kap. 2 · B. III. 2'],
      ['HY-900303', 'PA-TESTEN-K2.B.III.2-txt-2', 'fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste', 'PE00001', 'TESTEN, Kap. 2 · B. III. 2'],
      ['HY-900304', 'PA-TESTEN-K2-nota-1', 'Die Farbe der Musterfigur ist heute verblasst', 'PE00001', 'TESTEN, Kap. 2 · B. III. 2'],
    ])
    // a citação cai no texto do trecho (code points; o texto do TESTEN fica no BMP)
    for (const h of s.hipoteses) {
      const t = [...s.trechos, ...s.notas].find((x) => x.id === h.passagemId)!
      expect(t.texto.slice(h.citacaoInicio!, h.citacaoFim!)).toBe(h.citacao)
    }
    // as peças das 4 são citadas na seção: nenhuma à parte
    expect(s.alvos).toEqual([])
    // as outras seções, sem hipótese
    expect((await secaoDaObra('TESTEN', 'K2.B.III.1'))!.hipoteses).toEqual([])
    expect((await secaoDaObra('TESTEN', 'ANH.musterhugel'))!.hipoteses).toEqual([])
  })

  it('secaoDaObra: o texto do capítulo antes da 1ª seção, a seção com a legenda, o sítio do Anhang; null fora', async () => {
    expect(await secaoDaObra('TESTEN', 'K2')).toMatchObject({ titulo: 'Kap. 2', tituloDaSecao: null, caminho: [CAP2], posicao: { n: 1, total: 1, de: null } })
    const a = (await secaoDaObra('TESTEN', 'K2.A'))!
    expect(a.legendas.map((t) => t.id)).toEqual(['PA-TESTEN-A001-cap-1'])
    expect(a.referencias.map((r) => r.itemId)).toEqual(['TESTEN-A001'])
    const anh = (await secaoDaObra('TESTEN', 'ANH.musterhugel'))!
    expect(anh).toMatchObject({ titulo: 'Anhang · Tell Musterhügel', tituloDaSecao: 'Tell Musterhügel', rotulo: 'apendice', posicao: { n: 1, total: 2, de: 'Anhang' } })
    expect(anh.notas.map((t) => t.id)).toEqual(['PA-TESTEN-ANH-nota-1'])
    expect(anh.referencias.map((r) => r.itemId)).toEqual(['TESTEN-G0012', 'TESTEN-G0013a', 'TESTEN-T001'])
    expect((await secaoDaObra('TESTEN', 'K3'))!.seguinte).toMatchObject({ rotulo: 'A' })
    expect(await secaoDaObra('TESTEN', 'K9')).toBeNull()
    expect(await secaoDaObra('TESTEG', '§2')).toBeNull()
    expect(await secaoDaObra('NADA', 'K2')).toBeNull()
  })

  it('passoDaLeitura no livro em capítulos: a seção (pela nota também) e a entrada G com os rótulos da Nunn', async () => {
    const p = (await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2-nota-1' }))!
    expect(p).toMatchObject({ sigla: 'TESTEN', volume: '', obra: 'TESTEN', ano: 2000, tipo: 'texto', rotuloDoTipo: 'secao', titulo: 'Kap. 2 · B. III. 2', pagina: 47, alvo: 'PA-TESTEN-K2-nota-1' })
    expect(p.secao!.localizador).toBe('K2.B.III.2')
    expect(p.linhas.map((l) => l.id)).toEqual(['PA-TESTEN-K2.B.III.2-txt-1', 'PA-TESTEN-K2.B.III.2-txt-2'])
    expect(p.inicio).toBe(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1'))
    expect(p.anterior).toMatchObject({ rotulo: 'B. III. 1', tipo: 'secao' })
    const e = (await passoDaLeitura('TESTEN', { entrada: 'G13a' }))!
    expect(e).toMatchObject({ tipo: 'entrada', titulo: 'TESTEN Gl. 13a', pagina: 118, posicao: { n: 3, total: 3, de: 'subcolecao' }, secao: null })
    expect(e.linhas.map((l) => l.rotulo)).toEqual(['Descrição', 'Local do achado', 'Tipo e material', 'Medidas'])
    expect(e.entrada).toMatchObject({ itemId: 'TESTEN-G0013a', miniatura: null })
    expect(e.anterior).toMatchObject({ rotulo: 'TESTEN Gl. 13', tipo: 'entrada' })
    expect(e.seguinte).toMatchObject({ rotulo: 'Kap. 3 · D. AI', tipo: 'secao' })
    // a leitura do catálogo (o TESTE) segue como antes, e as linhas do texto levam o caminho de títulos (q6)
    const t = (await passoDaLeitura('TESTE', { trecho: 'PA-TESTE-I.S.10-ovw-1' }))!
    expect(t.titulo).toBe('TESTE I, p. 10')
    expect(t.secao).toBeNull()
    expect(t.linhas[0]!.caminho).toEqual(['Chalkolithikum (Teststufe)', '1. Testtiere und Probefiguren', '1.1 Probetiere'])
  })

  it('secoesQueCitam: as seções e o Anhang que citam a peça, na ordem do livro, com a frase e a rota (Discutida em)', async () => {
    const t1 = await secoesQueCitam('TESTEN-T001')
    expect(t1.map((x) => [x.localizador, x.titulo, x.trechoId])).toEqual([
      ['K2.B.III.2', 'Kap. 2 · B. III. 2', 'PA-TESTEN-K2.B.III.2-txt-1'],
      ['ANH.musterhugel', 'Anhang · Tell Musterhügel', 'PA-TESTEN-ANH.musterhugel-txt-1'],
    ])
    expect(t1[0]).toMatchObject({ sigla: 'TESTEN', lingua: 'pt', rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'), caminho: [...C_2B, '2. Musterfiguren mit Kind'] })
    expect(t1[0]!.frase).toMatch(/^O segundo grupo .*\(Tf\. 9,1-2\)/)
    expect(t1[1]!.frase).toMatch(/Tf\. 9,1/)
    // a nota cita a figura: a seção da nota (a que a chama)
    expect((await secoesQueCitam('TESTEN-T002'))[0]!.frase).toMatch(/\(Tf\. 9,1-2\)/)   // a faixa contém a 2
    expect((await secoesQueCitam('TESTEN-T002')).map((x) => [x.localizador, x.trechoId])).toEqual([
      ['K2.B.III.2', 'PA-TESTEN-K2.B.III.2-txt-1'],
      ['K2.B.III.3', 'PA-TESTEN-K2-nota-3'],
    ])
    // a descrição do catálogo que cita a figura não é seção; o livro em parágrafos tem o seu «Discutida em»
    expect((await secoesQueCitam('TESTEN-G0013a')).map((x) => x.localizador)).toEqual(['K3.A', 'ANH.musterhugel'])
    expect(await secoesQueCitam('TESTEG-0001a')).toEqual([])
  })
})

describe('as remissões sem destino no pacote não viram link (revisão da Tarefa 22, m1)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    const pid = 'PA-TESTEN-K2.B.III.3-txt-1'
    for (const [raw, volume, alvo] of [
      ['Autorin 2021, 99', 'TESTEG', 'PA-TESTEG-§9-txt-1'],
      ['Nada 1999, 1', 'NADA', 'PA-NADA-§1-txt-1'],
      ['Autorin 2021, 5', 'TESTEG', 'PA-TESTE-I.S.3-txt-1'],
      ['TESTE I, 10', 'TESTE', 'PA-TESTE-I.S.10-ovw-1'],
    ])
      await executar(`INSERT INTO pub_TESTEN.passage_ref (passage_id, raw, target_volume, target_page, target_passage, status) VALUES ('${pid}', '${raw}', '${volume}', 1, '${alvo}', 'resolved')`)
  })
  afterAll(() => usarMotor(null))

  it('o § que o pacote não tem, o livro fechado e o trecho de outro livro dão null; o passo de outro livro de leitura, a rota', async () => {
    expect((await secaoDaObra('TESTEN', 'K2.B.III.3'))!.remissoes.map((r) => [r.bruto, r.rota])).toEqual([
      ['Autorin 2021, 99', null],
      ['Nada 1999, 1', null],
      ['Autorin 2021, 5', null],
      ['TESTE I, 10', rotaDoTrecho('TESTE', 'PA-TESTE-I.S.10-ovw-1')],
    ])
  })
})

describe('o pacote 11 de antes (tests/fixtures/pacote-11) continua a abrir: sem caminho de títulos e sem livro em capítulos', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ armazem: await armazemComPacote(RAIZ_DO_PACOTE_11) }))
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))

  it('o caminho é null, nenhum livro em capítulos, e o item sem a coluna nova', async () => {
    expect((await trechosDaFonte(['PA-TESTE-I.S.10-ovw-1']))![0]!.caminho).toBeNull()
    expect((await livrosEmCapitulos()).size).toBe(0)
    expect(await secoesQueCitam('TESTE-0001')).toEqual([])
    expect((await item('TESTE-0001'))!.itens[0]).toMatchObject({ semFigura: false, apelidos: [] })
    expect((await passoDaLeitura('TESTE', { trecho: 'PA-TESTE-I.S.10-ovw-1' }))!.linhas[0]!.caminho).toBeNull()
  })
})

describe('a hipótese da seção sobre uma peça que a seção não cita (revisão final da segunda passada da Nunn, M1)', () => {
  // na Nunn, a hipótese da seção do tipo-pai fala de uma figura de subtipo (regra s2), que a seção não cita; no pacote
  // sintético, a HY-900304 passa a falar da figura K 7 (Tf. 89,7 = PE00003), que a seção K2.B.III.2 não cita
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    await executar("UPDATE pub_TESTEN.hypothesis SET target_id = 'TESTEN-K007' WHERE id = 'HY-900304'")
  })
  afterAll(() => usarMotor(null))

  it('secaoDaObra: a peça vem em `alvos`, com o rótulo como o livro a imprime; `figuras` continua só com as citadas', async () => {
    const s = (await secaoDaObra('TESTEN', 'K2.B.III.2'))!
    expect(s.hipoteses.find((h) => h.id === 'HY-900304')!.alvo).toMatchObject({ itemId: 'TESTEN-K007', numero: 'PE00003' })
    expect(s.alvos.map((f) => [f.itemId, f.numero, f.origem])).toEqual([['TESTEN-K007', 'PE00003', 'TESTEN pr. 89,7']])
    expect(s.figuras.map((f) => f.itemId)).not.toContain('TESTEN-K007')
  })
})
