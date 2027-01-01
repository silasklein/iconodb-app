// @vitest-environment node
/**
 * Tarefa 25b da Nunn (decisão 106; d3 da Parada 2): as Abbildungen do livro em capítulos não são peças. Nas Coleções, as contagens
 * e as grades de peças não as contam nem listam; o grupo (capítulo ou seção) as traz à parte, em `abbildungen`, com o rótulo
 * impresso e o título da legenda. O `TESTEN` faz as vezes da Nunn: a Abb. 1 (`TESTEN-A001`, sem objeto, como no pacote real) fica
 * na seção `A` do capítulo 2, com as figuras T 1 e T 2 na seção `B`. Tudo inventado (repositório público).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { abrirBanco, executar, usarMotor } from './cliente'
import { grupo, grupos, item, numerosDosObjetosNasArvores, objetosDosSitios, sitio, sitios } from './consultas'
import { resumoDosCapitulos } from './leitura'

const ABB_1 = { itemId: 'TESTEN-A001', rotulo: 'TESTEN fig. 1', titulo: 'Molde-modelo de uma terracota' }

describe('as Abbildungen fora das peças (Tarefa 25b da Nunn)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    await abrirBanco()
  })
  afterAll(() => usarMotor(null))

  it('o capítulo: a grade e a contagem só com as peças; a Abb. à parte, com o rótulo e o título da legenda', async () => {
    const g = (await grupo('GR-TESTEN-01'))!
    expect(g.itens.map((o) => o.itemId)).toEqual(['TESTEN-T001', 'TESTEN-T002'])
    expect(g.objetos).toBe(2)
    expect(g.abbildungen).toEqual([ABB_1])
    // as seções do capítulo: a A só tem a Abb.
    expect(g.subcolecoes.map((s) => [s.numero, s.objetos])).toEqual([
      ['A', 0],
      ['B', 2],
    ])
  })

  it('a capa do capítulo é a de uma peça antes da Abb. (revisão do branch, M5)', async () => {
    expect((await grupo('GR-TESTEN-01'))!.capa?.miniatura).toBe('imagens/TESTEN/TESTEN-T001/thumb-1.webp')
    expect((await grupos('TESTEN')).find((x) => x.id === 'GR-TESTEN-01')!.capa?.miniatura).toBe('imagens/TESTEN/TESTEN-T001/thumb-1.webp')
    // a seção só com a Abb. mostra a figura como capa (pedido do usuário de 18/12/2026), sem contá-la como peça
    const capa = (await grupo('GR-TESTEN-01-01'))!.capa
    expect(capa === null || capa.miniatura.includes('TESTEN-A001')).toBe(true)
  })

  it('a seção: sem peça, a Abb. à parte', async () => {
    const a = (await grupo('GR-TESTEN-01-01'))!
    expect(a.itens).toEqual([])
    expect(a.objetos).toBe(0)
    expect(a.abbildungen).toEqual([ABB_1])
    expect((await grupo('GR-TESTEN-01-02'))!.abbildungen).toEqual([])
  })

  it('a aba das Coleções e o resumo dos capítulos não contam a Abb.', async () => {
    const doLivro = await grupos('TESTEN')
    expect(doLivro.find((x) => x.id === 'GR-TESTEN-01')!.objetos).toBe(2)
    const r = await resumoDosCapitulos('TESTEN')
    expect(r.get('GR-TESTEN-01')).toMatchObject({ figuras: 2, catalogo: 0 })
    expect(r.get('GR-TESTEN-01-01')).toMatchObject({ figuras: 0, catalogo: 0 })
    expect(r.get('GR-TESTEN-02')).toMatchObject({ figuras: 1, catalogo: 3 })
  })

  it('os outros livros não mudam: o grupo do catálogo não traz Abbildungen', async () => {
    const g = (await grupo('GR-TESTE-I-01'))!
    expect(g.objetos).toBe(3)
    expect(g.abbildungen ?? []).toEqual([])
  })

  it('a Abb. continua com a página dela, pelo id do item (sem número de objeto)', async () => {
    const d = (await item('TESTEN-A001'))!
    expect(d.numero).toBe('TESTEN-A001')
    expect(d.itens.map((i) => [i.tipo, i.origem])).toEqual([['intro_figure', 'TESTEN fig. 1']])
  })
})

describe('o título da legenda é o texto mostrado, sem as marcas dos termos (conferência com o pacote real)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    // a tradução guardada leva as marcas dos termos do glossário («{{GL-…|templo}}»); o texto mostrado é o de `unit_pt_render`
    await executar("UPDATE pub_TESTEN.passage SET translation_pt = 'Abb. 1: {{GL-900001|Molde}}-modelo de uma terracota' WHERE id = 'PA-TESTEN-A001-cap-1'")
  })
  afterAll(() => usarMotor(null))

  it('o capítulo: «Molde-modelo de uma terracota», sem «{{»', async () => {
    expect((await grupo('GR-TESTEN-01'))!.abbildungen).toEqual([ABB_1])
  })
})

describe('a capa do capítulo: o desenho de linha antes da fotografia (regra do usuário, 31/12/2026)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    await executar("UPDATE pub_TESTEN.image SET display_mode = CASE item_id WHEN 'TESTEN-T001' THEN 'tons' ELSE 'traco' END")
  })
  afterAll(() => usarMotor(null))

  it('a primeira peça só tem fotografia: a capa é o desenho da segunda', async () => {
    expect((await grupo('GR-TESTEN-01'))!.capa).toMatchObject({ miniatura: 'imagens/TESTEN/TESTEN-T002/thumb-1.webp', peca: true })
  })
})

describe('a Abb. nunca é objeto de um sítio, nem com um achado (revisão do branch, M4)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    // um pacote futuro que desse um achado à Abb.: ela continua fora dos objetos do sítio, da contagem e das árvores
    await executar(`INSERT INTO pub_TESTEN.assertion (subject_type, subject_id, field, value, site_id, certainty, reason, publication, locator, is_primary)
                    VALUES ('item', 'TESTEN-A001', 'findspot', 'Tell Musterhügel', 10, 'certain', 'do_texto', 'TESTEN', 'TESTEN-A001#3', 1)`)
  })
  afterAll(() => usarMotor(null))

  it('a página do sítio, a lista, os objetos dos sítios e as árvores', async () => {
    expect((await sitio('TESTEN-10'))!.objetos.map((o) => o.numero)).toEqual(['PE00004'])
    expect((await sitios()).find((x) => x.id === 'TESTEN-10')!.objetos).toBe(1)
    expect([...(await objetosDosSitios(['TESTEN-10'])).get('TESTEN-10')!].map((o) => o.numero)).toEqual(['PE00004'])
    expect([...(await numerosDosObjetosNasArvores([['TESTEN-10']]))[0]!]).toEqual(['PE00004'])
  })
})
