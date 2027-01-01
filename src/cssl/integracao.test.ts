/**
 * As regras puras da CSSL integrada à página (auditoria e plano de 29/11/2026, fase 1): comparar valores, juntar as vozes de
 * texto igual, quebrar a bibliografia do registro em linhas com os links e a obra, o rótulo do botão dos originais e as vistas.
 */
import type { RegistroCssl } from './consultas'
import { acervoSemCitacoes, cabeEm, dataCabeEm, frases, frasesRepetidas, linhasDaBibliografia, recortar, mesmoTexto, nomeDaVista, normalizar, rotuloDoOriginal, textoMostrado, tipoDaCssl, vistaDaImagemCssl, vozesDaCssl } from './integracao'

function registro(campos: Partial<RegistroCssl> & Pick<RegistroCssl, 'uuid' | 'identificador'>): RegistroCssl {
  return {
    doi: null,
    sitio: 'Teste',
    objeto: null,
    contexto: null,
    datacao: null,
    acervo: null,
    bibliografia: null,
    iconografia: null,
    lingua: 'de',
    pt: {},
    links: {},
    ligacoes: [],
    imagens: [],
    obras: [],
    ...campos,
  }
}

describe('comparar valores do livro e da CSSL', () => {
  it('espaços, ponto final e maiúsculas não contam; o resto conta', () => {
    expect(normalizar('  Museu  de Teste; Inv. T-1. ')).toBe('museu de teste; inv. t-1')
    expect(mesmoTexto('BM IIB Antigo (1ª metade do séc. 17 aEC).', 'BM IIB Antigo (1ª metade do séc. 17 aEC)')).toBe(true)
    expect(mesmoTexto('BM IIB Antigo', 'BM II')).toBe(false)
    expect(mesmoTexto(null, 'x')).toBe(false)
  })

  it('o texto mostrado é o português quando há e a página está em português; senão o original', () => {
    const r = registro({ uuid: 'u', identificador: 'X 1', datacao: '19th Dyn.', pt: { datacao: { texto: '19ª dinastia', termos: [], desatualizada: false } } })
    expect(textoMostrado(r, 'datacao', 'pt')).toBe('19ª dinastia')
    expect(textoMostrado(r, 'datacao', 'de')).toBe('19th Dyn.')
    expect(textoMostrado(r, 'acervo', 'pt')).toBeNull()
  })
})

describe('as vozes da CSSL', () => {
  it('dois registros com o mesmo texto são uma voz; texto diferente, outra; sem descrição, nenhuma', () => {
    const a = registro({ uuid: 'a', identificador: 'Prova 7', iconografia: 'Ein Mann.' })
    const b = registro({ uuid: 'b', identificador: 'Prova 8', iconografia: 'Ein Mann.' })
    const c = registro({ uuid: 'c', identificador: 'Prova 9', iconografia: 'Eine Frau.' })
    const d = registro({ uuid: 'd', identificador: 'Prova 10' })
    const vozes = vozesDaCssl([a, b, c, d])
    expect(vozes.map((v) => v.registros.map((r) => r.identificador))).toEqual([['Prova 7', 'Prova 8'], ['Prova 9']])
  })
})

describe('a bibliografia do registro em linhas', () => {
  const bib = 'Autor 1960: 412, 417; Autora 2008: 194–195, No. 23; Autor 1995: § 52, 574 (vgl. A; B).'
  const r = registro({
    uuid: 'r',
    identificador: 'Teste-CSSL 7',
    bibliografia: bib,
    links: {
      bibliografia: {
        original: [
          { inicio: 0, fim: 10, destino: '/obra/BIB-1', rotulo: 'Obra Autor 1960' },
          { inicio: bib.indexOf('No. 23') + 4, fim: bib.indexOf('No. 23') + 6, destino: '/item/CA00001', rotulo: 'TESTE II: 23' },
        ],
        pt: [],
      },
    },
    obras: [
      { bibId: 'BIB-1', curta: 'Autor 1960', nota: '412, 417', chicago: 'Autor, F. 1960. Livro de teste I.', chicagoHtml: null },
      { bibId: 'BIB-2', curta: 'Autora 2008', nota: '194–195, No. 23', chicago: 'Autora, F. 2008. Livro de teste II.', chicagoHtml: null },
      { bibId: 'BIB-3', curta: 'Autor 1995', nota: '§ 52', chicago: null, chicagoHtml: null },
    ],
    ligacoes: [{ itemId: 'TESTE-0023', objeto: 'CA00001', obras: ['IPIAO'], notas: ['Autora 2008: 194–195, No. 23', 'Autor e Autora 1998: § 11, Fig. 2'], estado: 'confirmada', motivo: null }],
  })

  it('cada citação vira linha (o «;» dentro dos parênteses não quebra), com a obra e os links deslocados', () => {
    const linhas = linhasDaBibliografia([r])
    expect(linhas.map((l) => l.texto)).toEqual([
      'Autor 1960: 412, 417',
      'Autora 2008: 194–195, nº 23',
      'Autor 1995: § 52, 574 (vgl. A; B)',
      'Autor e Autora 1998: § 11, fig. 2',
    ])
    expect(linhas[0]).toMatchObject({ obraId: 'BIB-1', chicago: 'Autor, F. 1960. Livro de teste I.', links: [{ inicio: 0, fim: 10, destino: '/obra/BIB-1' }] })
    // a obra pela citação curta, sem link; o número do IPIAO continua link, na posição dentro da linha
    const n = linhas[1]!.texto.indexOf('23')
    expect(linhas[1]).toMatchObject({ obraId: 'BIB-2', links: [{ inicio: n, fim: n + 2, destino: '/item/CA00001' }] })
    expect(linhas[1]!.texto.slice(n, n + 2)).toBe('23')
    expect(linhas[2]!.obraId).toBe('BIB-3')
  })

  it('a nota que ligou a peça marca a linha; a nota que não está na bibliografia vira linha própria (nada se perde)', () => {
    const linhas = linhasDaBibliografia([r])
    expect(linhas.filter((l) => l.ligou).map((l) => l.texto)).toEqual(['Autora 2008: 194–195, nº 23', 'Autor e Autora 1998: § 11, fig. 2'])
    expect(linhas[3]).toMatchObject({ obraId: null, links: [] })
  })

  it('a mesma citação em dois registros é uma linha, com os dois identificadores', () => {
    const outro = { ...r, uuid: 's', identificador: 'Teste-CSSL 8', ligacoes: [] }
    const linhas = linhasDaBibliografia([r, outro])
    expect(linhas[0]!.identificadores).toEqual(['Teste-CSSL 7', 'Teste-CSSL 8'])
    expect(linhas).toHaveLength(4)
  })
})

describe('o rótulo do botão dos originais e as vistas', () => {
  it('sem CSSL, o original alemão; com campos da CSSL, as línguas que aparecem', () => {
    expect(rotuloDoOriginal([])).toBe('Mostrar o original alemão')
    expect(rotuloDoOriginal([registro({ uuid: 'a', identificador: 'A 1', iconografia: 'x', lingua: 'de' })])).toBe('Mostrar o original alemão')
    expect(rotuloDoOriginal([registro({ uuid: 'a', identificador: 'A 1', iconografia: 'x', lingua: 'de', objeto: 'Scarab.' })])).toBe(
      'Mostrar os originais (alemão e inglês)',
    )
  })

  it('a vista em português; a imagem do livro não é da CSSL', () => {
    expect(nomeDaVista('drawingBase')).toBe('desenho da base')
    expect(nomeDaVista('photoSide')).toBe('foto lateral')
    expect(nomeDaVista('plate')).toBe('prancha com escala')
    expect(nomeDaVista('drawingTop')).toBe('drawingTop')
    expect(vistaDaImagemCssl({ id: 'CSSL-u-1', identificador: 'Teste-CSSL 4', vista: 'photoBase' })).toEqual({ identificador: 'Teste-CSSL 4', vista: 'photoBase' })
    expect(vistaDaImagemCssl({ id: 'IMG-TESTE-0023-1' })).toBeNull()
  })
})

describe('mesclar valores (pedidos do usuário, 29/11)', () => {
  it('cabe: toda palavra de conteúdo de um está no outro (sem acento, sem maiúsculas, sem pontuação)', () => {
    expect(cabeEm('Período persa (séc. 6–4 aEC)', 'Período persa (final do séc. 6–final do séc. 4 aEC).')).toBe(true)
    expect(cabeEm('Escaravelho. Jaspe', 'Escaravelho, tipo -/II+I/d5 (Tufnell/Keel). Material: jaspe; cor: verde-escura.')).toBe(true)
    expect(cabeEm('Musterstadt, Testmuseum, 10.316.', 'Musterstadt; Testmuseum, nº de inv. IA 10.316.')).toBe(true)
    // período diferente ou detalhe que o outro não tem: não cabe
    expect(cabeEm('Bronze Médio IIB Antigo (1ª metade do séc. 17 aEC)', 'Bronze Médio II (meados do séc. 19–final do séc. 18 aEC)')).toBe(false)
    expect(cabeEm('Escaravelho. Esteatita cozida com vestígios de vidrado verde.', 'Escaravelho, tipo X. Material: esteatita (queimada).')).toBe(false)
    expect(cabeEm('', 'x')).toBe(false)
  })

  it('«cozida» = «queimada» e as cidades do acervo valem como a mesma palavra (pedido do usuário, 29/11)', () => {
    expect(cabeEm('Escaravelho. Esteatita cozida.', 'Escaravelho, tipo X. Material: esteatita (queimada).')).toBe(true)
    expect(cabeEm('London, Testmuseum, 1234.', 'Londres, Testmuseum, nº 1234.')).toBe(true)
    expect(cabeEm('Amman, Testmuseum J. 99.', 'Amã, Testmuseum, J. 99.')).toBe(true)
    expect(cabeEm('Wien, Testmuseum 7.', 'Viena, Testmuseum, 7.')).toBe(true)
    // a cidade diferente continua diferente
    expect(cabeEm('Berlin, Testmuseum 7.', 'Viena, Testmuseum, 7.')).toBe(false)
  })
})

describe('mesclar datas: a marca diz de quem é cada uma (26/12/2026)', () => {
  it('a data de um século não cabe na que vai de um século a outro; a mesma data, dita com mais palavras, cabe', () => {
    expect(dataCabeEm('séc. 4 aEC', 'Período persa (final do séc. 6–final do séc. 4 aEC).')).toBe(false)
    expect(dataCabeEm('Período persa (séc. 6–4 aEC)', 'Período persa (final do séc. 6–final do séc. 4 aEC).')).toBe(true)
    expect(dataCabeEm('Período persa', 'Período persa (final do séc. 6–final do séc. 4 aEC).')).toBe(true)
    expect(dataCabeEm('séc. 4 aEC', 'Período persa tardio (início do séc. 4–final do séc. 4 aEC)')).toBe(true)
    expect(dataCabeEm('séc. 5 aEC', 'séc. 4 aEC')).toBe(false)
  })
})

describe('o acervo sem as citações do campo 7', () => {
  it('tira as citações (que estão na Bibliografia) e limpa a pontuação; só citação: nada; sem citação achada: igual', () => {
    const t = 'Musterstadt, Testmuseum, 10.316. Autor et al. 1965: 633 fig.296,14; Autora 1989: No 41; Autor/Autora ⁵2001: Abb.2.'
    expect(acervoSemCitacoes(t, ['Autor et al. 1965: 633 fig.296,14', 'Autora 1989: No 41', 'Autor/Autora ⁵2001: Abb.2'])).toEqual({
      texto: 'Musterstadt, Testmuseum, 10.316.',
      prefixo: true,
    })
    expect(acervoSemCitacoes('Musterfrau u. a., 1975, Nr. 16 (Musterstadt)', ['Musterfrau u. a., 1975, Nr. 16 (Musterstadt)'])).toBeNull()
    // só a bibliografia da ficha: nenhum acervo, também quando a citação achada não cobre o texto inteiro
    expect(acervoSemCitacoes('Bibl. AUTOR 1998, p. 37 et fig. 10 p. 55.', ['AUTOR 1998, p. 37'])).toBeNull()
    expect(acervoSemCitacoes('Musterstadt, Testmuseum, IM 60.\nBibl. AUTOR 1998, p. 37 (foto p. b.). É pena que o objeto seja pouco publicado.', ['AUTOR 1998, p. 37'])).toEqual({
      texto: 'Musterstadt, Testmuseum, IM 60.',
      prefixo: true,
    })
    expect(acervoSemCitacoes('École Bibl. Musterstadt, 1.245', [])).toEqual({ texto: 'École Bibl. Musterstadt, 1.245', prefixo: true })
    expect(acervoSemCitacoes('Musterstadt, Testmuseum.', ['Autor 1999: 1'])).toEqual({ texto: 'Musterstadt, Testmuseum.', prefixo: true })
  })
})

describe('a mesclagem por frase (pedido do usuário, 29/11)', () => {
  const livro = 'Tell Probe Teste (160.120), no vale de prova, 10 km ao norte do mar de teste. Túmulo J 9.'
  const cssl = 'Tomb J 9 (Bronze Médio III, séc. 17 aEC), objeto nº 40. ① Grupo de túmulos nº 4. Itens achados no mesmo contexto: Teste No. 406–422.'

  it('«Tomb» e «Túmulo» valem como a mesma palavra; as frases se separam sem quebrar «séc. 17», «No. 406» nem «T. es»', () => {
    expect(cabeEm('Túmulo J 9.', 'Tomb J 9 (Bronze Médio III, séc. 17 aEC), objeto nº 40.')).toBe(true)
    expect(frases(cssl).map((f) => cssl.slice(f.inicio, f.fim))).toEqual([
      'Tomb J 9 (Bronze Médio III, séc. 17 aEC), objeto nº 40.',
      '① Grupo de túmulos nº 4.',
      'Itens achados no mesmo contexto: Teste No. 406–422.',
    ])
    expect(frases('Jericó, T. es-Teste (1.2). Túmulo J 9.')).toHaveLength(2)
  })

  it('a frase do livro que já está numa frase da CSSL sai do livro; o resto do livro fica; frase de uma palavra não conta', () => {
    const fora = frasesRepetidas(livro, cssl)
    expect(fora.map((f) => livro.slice(f.inicio, f.fim))).toEqual(['Túmulo J 9.'])
    expect(recortar(livro, fora).texto).toBe('Tell Probe Teste (160.120), no vale de prova, 10 km ao norte do mar de teste.')
    expect(frasesRepetidas('Escaravelho. Pedra de teste.', 'Escaravelho, tipo X.')).toEqual([])
  })

  it('recortar leva os verbetes (code points) e os links (UTF-16) para as posições novas e tira os que caíam no trecho tirado', () => {
    const t = 'Um 𝔸 leão. Tomb J 9. Deusa de teste.'
    const fora = [{ inicio: t.indexOf('Tomb'), fim: t.indexOf('Tomb') + 'Tomb J 9. '.length }]
    const termos = [
      { glId: 'GL-1', inicio: [...t].indexOf('l'), fim: [...t].indexOf('l') + 4 },
      { glId: 'GL-2', inicio: [...t.slice(0, t.indexOf('Tomb'))].length, fim: [...t.slice(0, t.indexOf('Tomb'))].length + 4 },
      { glId: 'GL-3', inicio: [...t.slice(0, t.indexOf('Deusa'))].length, fim: [...t.slice(0, t.indexOf('Deusa'))].length + 5 },
    ]
    const links = [{ inicio: t.indexOf('Deusa'), fim: t.indexOf('Deusa') + 5, destino: '/x', rotulo: 'x' }]
    const r = recortar(t, fora, termos, links)
    expect(r.texto).toBe('Um 𝔸 leão. Deusa de teste.')
    expect(r.termos.map((x) => [x.glId, [...r.texto].slice(x.inicio, x.fim).join('')])).toEqual([
      ['GL-1', 'leão'],
      ['GL-3', 'Deusa'],
    ])
    expect(r.texto.slice(r.links[0]!.inicio, r.links[0]!.fim)).toBe('Deusa')
  })
})

it('o que a peça é, para o título de quem só está na CSSL e nos artigos do usuário (SKC 3): só a forma, em português quando há', () => {
  const r = (c: Partial<RegistroCssl>) => registro({ uuid: 'u', identificador: 'Teste 1', ...c })
  expect(tipoDaCssl([r({ objeto: 'Scaraboid, type I (Rowe).', pt: { objeto: { texto: 'Escaraboide, tipo I (Rowe).', termos: [] } as never } })])).toBe('Escaraboide')
  expect(tipoDaCssl([r({ objeto: 'Seal impression.' })])).toBe('Seal impression')
  expect(tipoDaCssl([])).toBeNull()
})
