import type { ReferenciaBibliografica, Remissao } from '../banco/tipos'
import { acharLinks, numeroDoCatalogo } from './links'

function ref(parcial: Partial<ReferenciaBibliografica>): ReferenciaBibliografica {
  return {
    id: 1,
    sigla: 'TESTE',
    itemId: 'T-1',
    categoria: 7,
    bruto: 'Autor 1999: 12 Nr. 3',
    curta: 'Autor 1999',
    paginas: '12 Nr. 3',
    obraId: 'BIB-1',
    resolvida: true,
    resolvidaPor: 'auto',
    chicago: null,
    chicagoHtml: null,
    hipoteseId: null,
    passagemId: null,
    ...parcial,
  }
}
const rem = (numero: string | null, origem: string | null, itemId = 'T-2'): Remissao => ({ itemId, numero, origem })
const base = { fonte: 'TESTE I: 1', itemId: 'T-1' }
const recorte = (texto: string, l: { inicio: number; fim: number }) => texto.slice(l.inicio, l.fim)

describe('numeroDoCatalogo', () => {
  it('decisão 39: é o número depois dos dois pontos da origem ("TESTE I: 2")', () => {
    expect(numeroDoCatalogo('TESTE I: 2')).toBe('2')
    expect(numeroDoCatalogo('TESTE I: 58a')).toBe('58a')
    expect(numeroDoCatalogo('TESTE I: Abb. 1')).toBeNull()
  })

  it('o rótulo impresso do livro em capítulos (Tarefa 24a da Nunn): «TESTEN Gl. 12» → «12»; a figura não é número', () => {
    expect(numeroDoCatalogo('TESTEN Gl. 12')).toBe('12')
    expect(numeroDoCatalogo('Nunn Gl. 13a')).toBe('13a')
    expect(numeroDoCatalogo('TESTEN Tf. 9,1')).toBeNull()
    expect(numeroDoCatalogo('TESTEN Abb. 1')).toBeNull()
    // a origem da obra de catálogo fica como era (revisão, M1)
    expect(numeroDoCatalogo('TESTE I: Abb. 1')).toBeNull()
    expect(numeroDoCatalogo('TESTE I: 2')).toBe('2')
  })

  it('a forma antiga ("TESTE I, 2") continua aceita', () => {
    expect(numeroDoCatalogo('TESTE I, 2')).toBe('2')
    expect(numeroDoCatalogo('TESTE I, 58a')).toBe('58a')
    expect(numeroDoCatalogo('TESTE I, Abb. 1')).toBeNull()
    expect(numeroDoCatalogo(null)).toBeNull()
  })
})

describe('acharLinks', () => {
  it('a citação pelo texto inteiro (bruto) leva à obra', () => {
    const texto = 'Como em Autor 1999: 12 Nr. 3, o leão.'
    const [l, ...resto] = acharLinks(texto, [], { ...base, bibliografia: [ref({})], remissoes: [] })
    expect(resto).toEqual([])
    expect(recorte(texto, l!)).toBe('Autor 1999: 12 Nr. 3')
    expect(l).toMatchObject({ destino: '/obra/BIB-1' })
  })

  it('sem o bruto, procura a forma curta', () => {
    const texto = 'Como em Autor 1999 e passim.'
    const [l] = acharLinks(texto, [], { ...base, bibliografia: [ref({})], remissoes: [] })
    expect(recorte(texto, l!)).toBe('Autor 1999')
  })

  it('duas referências com a mesma forma curta pegam a primeira e a segunda ocorrência', () => {
    const texto = 'Autor 1999 diz; Autor 1999 repete.'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [ref({ id: 1, bruto: 'x', obraId: 'BIB-1' }), ref({ id: 2, bruto: 'y', obraId: 'BIB-2' })],
      remissoes: [],
    })
    expect(links.map((l) => [l.inicio, l.destino])).toEqual([
      [0, '/obra/BIB-1'],
      [16, '/obra/BIB-2'],
    ])
  })

  it('referência não resolvida, sem obra ou de outro item não vira link', () => {
    const texto = 'Autor 1999 e Outro 2000 e Mais 2001.'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [ref({ resolvida: false }), ref({ bruto: 'Outro 2000', curta: null, obraId: null }), ref({ bruto: 'Mais 2001', itemId: 'T-9' })],
      remissoes: [],
    })
    expect(links).toEqual([])
  })

  it('nunca se sobrepõe a termos e âncoras (trechos ocupados, em UTF-16): usa a ocorrência seguinte', () => {
    const texto = 'Autor 1999 aqui; Autor 1999 ali.'
    const links = acharLinks(texto, [{ inicio: 3, fim: 8 }], { ...base, bibliografia: [ref({})], remissoes: [] })
    expect(links.map((l) => l.inicio)).toEqual([17])
  })

  it('a remissão acha o número do catálogo entre parênteses ou depois de "cf." e leva ao outro item', () => {
    const texto = 'Uma gravação de teste (cf. 2). Outra (12; 5).'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [],
      remissoes: [rem('CA00002', 'TESTE I: 2'), rem('CA00005', 'TESTE I: 5', 'T-5'), rem('CA00012', 'TESTE I: 12', 'T-12')],
    })
    expect(links.map((l) => [recorte(texto, l), l.destino])).toEqual([
      ['2', '/item/CA00002'],
      ['12', '/item/CA00012'],
      ['5', '/item/CA00005'],
    ])
    expect(links[0]!.rotulo).toBe('Abrir CA00002, TESTE I: 2')
  })

  it('o número de uma citação ("Autor 1999: 12 Nr. 3"), um ano ou um decimal não é remissão', () => {
    // (o ano igual a um número citado só fica texto dentro da citação: na frase, o número que o livro marca vale; 04/12/2026)
    const texto = 'Mede 4,2 cm (Autor 1999: 12 Nr. 3).'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [],
      remissoes: [rem('CA00003', 'TESTE I: 3'), rem('CA00012', 'TESTE I: 12'), rem('CA00004', 'TESTE I: 4'), rem('CA00099', 'TESTE I: 1999')],
    })
    expect(links).toEqual([])
  })

  it('a lista "(51.52)" liga os dois números', () => {
    const texto = 'outros objetos (51.52).'
    const links = acharLinks(texto, [], { ...base, bibliografia: [], remissoes: [rem('CA00051', 'TESTE I: 51'), rem('CA00052', 'TESTE I: 52')] })
    expect(links.map((l) => recorte(texto, l))).toEqual(['51', '52'])
  })

  it('o livro em capítulos (Tarefa 24a da Nunn): a remissão «TESTEN Gl. 13» liga o número na leitura «TESTEN Gl. 12»', () => {
    const texto = 'Wie das folgende Stück (vgl. 13).'
    const links = acharLinks(texto, [], { fonte: 'TESTEN Gl. 12', itemId: 'TESTEN-G0012', bibliografia: [], remissoes: [rem('PE00005', 'TESTEN Gl. 13'), rem('CA00013', 'TESTE I: 13')] })
    expect(links.map((l) => [recorte(texto, l), l.destino])).toEqual([['13', '/item/PE00005']])
  })

  it('na leitura de uma Abb. da obra de catálogo («TESTE I: Abb. 1»), a remissão ao mesmo volume continua a ligar (revisão, M1)', () => {
    const texto = 'outros objetos (cf. 2).'
    const links = acharLinks(texto, [], { fonte: 'TESTE I: Abb. 1', itemId: 'TESTE-A1', bibliografia: [], remissoes: [rem('CA00002', 'TESTE I: 2')] })
    expect(links.map((l) => [recorte(texto, l), l.destino])).toEqual([['2', '/item/CA00002']])
  })

  it('a numeração é única na obra: a leitura do volume IV liga as remissões aos volumes I e II (pedido do usuário, 04/12/2026)', () => {
    const fonte = { fonte: 'TESTE IV: 1378', itemId: 'TESTE-1378', bibliografia: [] }
    const remissoes = [rem('CA00571', 'TESTE II: 571'), rem('CA00578', 'TESTE II: 578'), rem('CA00625', 'TESTE II: 625'), rem('CA01376', 'TESTE IV: 1376')]
    const texto = 'um inimigo à maneira tradicional (578). Ele caminha (sobre a postura dos corpos, cf. 571.625). O tronco do homem (1376).'
    expect(acharLinks(texto, [], { ...fonte, remissoes }).map((l) => [recorte(texto, l), l.destino])).toEqual([
      ['578', '/item/CA00578'],
      ['571', '/item/CA00571'],
      ['625', '/item/CA00625'],
      ['1376', '/item/CA01376'],
    ])
    const t2 = 'caminha, de maneira tradicional (125), sobre um inimigo'
    expect(acharLinks(t2, [], { ...fonte, remissoes: [rem('CA00125', 'TESTE I: 125')] }).map((l) => recorte(t2, l))).toEqual(['125'])
    const t3 = 'a subjugação dos inimigos (141-142.638).'
    const r3 = [rem('CA00141', 'TESTE I: 141'), rem('CA00142', 'TESTE I: 142'), rem('CA00638', 'TESTE II: 638')]
    expect(acharLinks(t3, [], { ...fonte, remissoes: r3 }).map((l) => [recorte(t3, l), l.destino])).toEqual([
      // o intervalo é um link só, que abre a folha com as peças dele (passo 2 do plano geral, 23/12/2026)
      ['141-142', '/item/CA00141'],
      ['638', '/item/CA00638'],
    ])
  })

  it('o hífen inseparável da tradução e o «cf.» com palavras antes do número (pedido do usuário, 04/12/2026)', () => {
    const fonte = { fonte: 'TESTE III: 565', itemId: 'TESTE-0565', bibliografia: [] }
    const t1 = 'um inimigo que jaz no chão (125.128.343\u2011344). Aqui o homem'
    const r1 = ['125', '128', '343', '344'].map((n) => rem(`CA00${n}`, `TESTE I: ${n}`))
    expect(acharLinks(t1, [], { ...fonte, remissoes: r1 }).map((l) => recorte(t1, l))).toEqual(['125', '128', '343\u2011344'])
    const t2 = 'não são abertas (cf. os grifos em 356). Atrás da esfinge'
    expect(acharLinks(t2, [], { ...fonte, remissoes: [rem('CA00356', 'TESTE II: 356')] }).map((l) => recorte(t2, l))).toEqual(['356'])
    const t3 = 'as asas (cf. dos grifos em 1378-1380). Acima'
    const r3 = [rem('CA01378', 'TESTE IV: 1378'), rem('CA01380', 'TESTE IV: 1380')]
    expect(acharLinks(t3, [], { ...fonte, remissoes: r3 }).map((l) => recorte(t3, l))).toEqual(['1378-1380'])
    const t5 = 'Os traços do rosto são femininos (575\u2011576). Na cabeça'
    const r5 = [rem('CA00575', 'TESTE III: 575'), rem('CA00576', 'TESTE III: 576')]
    expect(acharLinks(t5, [], { ...fonte, remissoes: r5 }).map((l) => recorte(t5, l))).toEqual(['575\u2011576'])
    // o número que o livro marca como remissão também na frase: «como em 218», «(275.316.330 e muitas outras)»
    const t6 = 'devem ser lidos, como em 218, como se fossem; reforçam a eficácia (275.316.330 e muitas outras).'
    const r6 = ['218', '275', '316', '330'].map((n) => rem(`CA00${n}`, `TESTE I: ${n}`))
    expect(acharLinks(t6, [], { ...fonte, remissoes: r6 }).map((l) => recorte(t6, l))).toEqual(['218', '275', '316', '330'])
    // mas não o ano, a página depois do ano nem o decimal
    const t7 = 'desde 3500 aEC (Keel 2004: 148; NBL 2,467).'
    const r7 = [rem('CA03500', 'TESTE I: 3500'), rem('CA00148', 'TESTE I: 148'), rem('CA00467', 'TESTE I: 467')]
    expect(acharLinks(t7, [], { ...fonte, remissoes: r7 })).toEqual([])
    // a figura, a prancha e a página continuam texto
    const t4 = '(cf. a figura Abb. 356) e (cf. Keel, p. 356)'
    expect(acharLinks(t4, [], { ...fonte, remissoes: [rem('CA00356', 'TESTE II: 356')] })).toEqual([])
  })

  it('remissão órfã (sem número no pacote) ou de outra obra não vira link', () => {
    const texto = 'veja (cf. 2) e (cf. 7).'
    const links = acharLinks(texto, [], { ...base, bibliografia: [], remissoes: [rem(null, null), rem('BA00007', 'OUTRA I: 7')] })
    expect(links).toEqual([])
  })

  it('os links saem em ordem e sem sobreposição entre si', () => {
    const texto = '(cf. 2) e Autor 1999.'
    const links = acharLinks(texto, [], { ...base, bibliografia: [ref({})], remissoes: [rem('CA00002', 'TESTE I: 2')] })
    expect(links.map((l) => recorte(texto, l))).toEqual(['2', 'Autor 1999'])
  })
})

describe('acharLinks: correções do matcher (correção 2)', () => {
  it('a forma bibliográfica casa só em fronteira de palavra: "Autor 1995" não casa dentro de "Autor 1995a: 12"', () => {
    const texto = 'Ver Autor 1995a: 12 e depois Autor 1995: 30.'
    const links = acharLinks(texto, [], { ...base, bibliografia: [ref({ bruto: 'Autor 1995: 30x', curta: 'Autor 1995' })], remissoes: [] })
    expect(links.map((l) => [l.inicio, recorte(texto, l)])).toEqual([[texto.indexOf('Autor 1995:'), 'Autor 1995']])
  })

  it('nada antes nem depois colado: "XAutor 1995" e "Autor 19950" não casam', () => {
    const texto = 'XAutor 1995 e Autor 19950.'
    expect(acharLinks(texto, [], { ...base, bibliografia: [ref({ bruto: 'Autor 1995', curta: null })], remissoes: [] })).toEqual([])
  })

  it('";" só continua uma lista de remissões aberta como remissão: "(Abb. 3; 4)" e "(Taf. 12; 5)" não ligam nada', () => {
    const texto = 'Veja (Abb. 3; 4) e (Taf. 12; 5).'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [],
      remissoes: [rem('CA00003', 'TESTE I: 3'), rem('CA00004', 'TESTE I: 4'), rem('CA00012', 'TESTE I: 12'), rem('CA00005', 'TESTE I: 5')],
    })
    expect(links).toEqual([])
  })

  it('"(cf. 2; 5)" e "(12; 5)" continuam valendo', () => {
    const texto = 'Um (cf. 2; 5) e outro (12; 7).'
    const links = acharLinks(texto, [], {
      ...base,
      bibliografia: [],
      remissoes: [rem('CA00002', 'TESTE I: 2'), rem('CA00005', 'TESTE I: 5'), rem('CA00012', 'TESTE I: 12'), rem('CA00007', 'TESTE I: 7')],
    })
    expect(links.map((l) => recorte(texto, l))).toEqual(['2', '5', '12', '7'])
  })

  it('prefere o número depois de "cf." ou fechado por ")": em "Camada (3. fase) e (cf. 3)" o link vai em "(cf. 3)"', () => {
    const texto = 'Camada (3. fase) e (cf. 3).'
    const [l, ...resto] = acharLinks(texto, [], { ...base, bibliografia: [], remissoes: [rem('CA00003', 'TESTE I: 3')] })
    expect(resto).toEqual([])
    expect(l!.inicio).toBe(texto.lastIndexOf('3'))
  })
})

describe('os intervalos (passo 2 do plano geral, 23/12/2026)', () => {
  const pecas = (obra: string, ns: number[]) => ns.map((n) => rem(`CA${n}`, `${obra}: ${n}`))
  const ver = (texto: string, obra: string, ns: number[]) =>
    acharLinks(texto, [], { fonte: `${obra}: 1`, itemId: 'T-1', bibliografia: [], remissoes: pecas(obra, ns) }).map((l) => [recorte(texto, l), l.intervalo?.pecas.map((p) => p.rotulo) ?? l.destino])

  it('um link com as peças do meio; dentro da lista com pontos também', () => {
    expect(ver('voam até o parceiro (437-440).', 'TESTE II', [437, 438, 439, 440])).toEqual([['437-440', ['437', '438', '439', '440']]])
    expect(ver('gorro alto (425.437.439-440.458).', 'TESTE II', [425, 437, 439, 440, 458])).toEqual([
      ['425', '/item/CA425'],
      ['437', '/item/CA437'],
      ['439-440', ['439', '440']],
      ['458', '/item/CA458'],
    ])
  })
  it('o fim abreviado; e não a medida nem os anos', () => {
    expect(ver('(cf. 1378–80)', 'TESTE IV', [1378, 1379, 1380])).toEqual([['1378–80', ['1378', '1379', '1380']]])
    expect(ver('(Muster 1990-1995: 12), altura 2-3,5 cm', 'TESTE I', [2, 3, 1990, 1995])).toEqual([])
  })
  it('o catálogo do próprio livro pelo nome: «Kat.-Nr. 92-93.95-97»', () => {
    expect(ver('tipo semelhante a Kat.-Nr. 92-93.95-97; oferenda', 'TESTE', [92, 93, 95, 96, 97])).toEqual([
      ['92-93', ['92', '93']],
      ['95-97', ['95', '96', '97']],
    ])
  })
})
