/** Os livros em parágrafos. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { aoReabrir, executar, geracaoDoBanco, type PublicacaoAberta, publicacoesAbertas } from '../cliente'
import { correcoesEmUtf16, dividirEmFrases, fraseDoTrechoQueCita, numeroDoParagrafo } from '../paragrafos'
import type { CorrecaoDeLeitura, ParagrafoDetalhe, ParagrafoQueCita, TrechoDoParagrafo } from '../tipos'
import { b, caminhoDoTrecho, colunaDoCaminho, EM_IDS, ids, type L, linhasPorPublicacao, n, s, temColuna, temSubcolecoes, temTabela, termos } from './base'
import { rotuloDoGrupoDaLinha, SQL_COLUNAS_DA_SUBCOLECAO } from './grupos'
import { hipotesesDosTrechos } from './hipoteses'
import { numerosDosItens, resumosDosItens, SQL_ITEM } from './resumos'


/** Uma publicação aberta que é tradução de outra (`publication.translation_of`; o GGIG). */
interface TraducaoAberta {
  pub: PublicacaoAberta
  /** A sigla do original (`translation_of`). */
  original: string
  ano: number | null
  /** O esquema tem `passage.aligned_passage` (o inglês alinhado ao trecho do original). */
  alinhada: boolean
}

let traducoesGuardadas: { motor: number; pedido: Promise<TraducaoAberta[]> } | null = null
aoReabrir(() => {
  traducoesGuardadas = null
})

/**
 * As publicações abertas que são tradução de outra, com o original, o ano e se têm a coluna do alinhamento. Uma vez por pacote,
 * como `temSubcolecoes` (revisão da Tarefa 23, M6: antes, a cada §, um `pragma_table_info` e um `SELECT` por publicação).
 */
export function traducoesAbertas(): Promise<TraducaoAberta[]> {
  const motor = geracaoDoBanco()
  if (traducoesGuardadas?.motor === motor) return traducoesGuardadas.pedido
  const pedido = (async () => {
    const saida: TraducaoAberta[] = []
    for (const p of await publicacoesAbertas()) {
      if (!(await temColuna(p.esquema, 'publication', 'translation_of'))) continue
      const [l] = await executar<L>(`SELECT translation_of, year FROM ${p.esquema}.publication WHERE sigla = $sigla`, { $sigla: p.sigla })
      const original = s(l?.translation_of)
      if (original) saida.push({ pub: p, original, ano: n(l?.year), alinhada: await temColuna(p.esquema, 'passage', 'aligned_passage') })
    }
    return saida
  })()
  const entrada = { motor, pedido }
  traducoesGuardadas = entrada
  pedido.catch(() => {
    if (traducoesGuardadas === entrada) traducoesGuardadas = null
  })
  return pedido
}

const ORDEM_DO_TIPO_DE_TRECHO = (kind: unknown) => (kind === 'footnote' ? 1 : 0)
const porOrdemNoParagrafo = (x: L, y: L) =>
  ORDEM_DO_TIPO_DE_TRECHO(x.kind) - ORDEM_DO_TIPO_DE_TRECHO(y.kind) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0) || (s(x.id)! < s(y.id)! ? -1 : 1)

/**
 * O inglês alinhado a cada trecho (`passage.aligned_passage`, gravado no banco da TRADUÇÃO — o GGIG — e apontando para o trecho
 * do GGG, noutro banco): procurado em todas as publicações abertas. Vários trechos ingleses no mesmo trecho alemão (o GGIG
 * divide alguns parágrafos) vêm juntos, por espaço, na ordem da publicação e do `ordinal`. As correções de leitura de cada
 * trecho inglês (Tarefa 25) vêm em UTF-16 do inglês juntado: deslocadas pelo que vem antes e pelo espaço do começo cortado.
 */
async function inglesAlinhado(trechos: readonly string[]): Promise<Map<string, { texto: string; correcoes: CorrecaoDeLeitura[]; pagina: number | null }>> {
  const saida = new Map<string, { texto: string; correcoes: CorrecaoDeLeitura[]; pagina: number | null }>()
  // só as traduções (`publication.translation_of`) têm `aligned_passage` preenchido: o catálogo e o livro em parágrafos ficam
  // de fora (revisão do branch, M6: a coluna não tem índice, e o IPIAO era varrido a cada §)
  const comColuna = (await traducoesAbertas()).filter((t) => t.alinhada).map((t) => t.pub)
  if (comColuna.length === 0 || trechos.length === 0) return saida
  const linhas = await executar<L>(
    comColuna.map((p, i) => `SELECT ${i} AS o, aligned_passage AS alvo, text, page, ordinal, id FROM ${p.esquema}.passage WHERE aligned_passage IN ${EM_IDS}`).join(' UNION ALL '),
    { $ids: ids(trechos) },
  )
  linhas.sort((x, y) => (n(x.o) ?? 0) - (n(y.o) ?? 0) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0) || (s(x.id)! < s(y.id)! ? -1 : 1))
  const correcoes = new Map<string, CorrecaoDeLeitura[]>()
  for (const [i, p] of comColuna.entries()) {
    const destes = linhas.filter((l) => n(l.o) === i).map((l) => s(l.id)!)
    for (const [id, c] of await correcoesDosTrechos(p.esquema, destes)) correcoes.set(id, c)
  }
  for (const l of linhas) {
    const bruto = s(l.text) ?? ''
    const texto = bruto.trim()
    if (!texto) continue
    const alvo = s(l.alvo)!
    const antes = saida.get(alvo)
    const deslocamento = antes ? antes.texto.length + 1 : 0
    const cortado = bruto.length - bruto.trimStart().length
    const destas = correcoesEmUtf16(bruto, correcoes.get(s(l.id)!) ?? []).flatMap((c) => {
      const inicio = Math.max(0, c.inicio - cortado)
      const fim = Math.min(texto.length, c.fim - cortado)
      return inicio < fim ? [{ ...c, inicio: inicio + deslocamento, fim: fim + deslocamento }] : []
    })
    // a página do inglês: a primeira dos trechos juntados
    const pagina = antes?.pagina ?? n(l.page)
    saida.set(alvo, antes ? { texto: `${antes.texto} ${texto}`, correcoes: [...antes.correcoes, ...destas], pagina } : { texto, correcoes: destas, pagina })
  }
  return saida
}

/** As correções de leitura dos trechos (`correcao_de_leitura`, `entidade 'passage'`), em code points, na ordem do texto. */
export async function correcoesDosTrechos(esq: string, trechos: readonly string[]): Promise<Map<string, CorrecaoDeLeitura[]>> {
  const saida = new Map<string, CorrecaoDeLeitura[]>()
  if (trechos.length === 0 || !(await temTabela(esq, 'correcao_de_leitura'))) return saida
  const linhas = await executar<L>(
    `SELECT entidade_id, inicio, fim, lido, regra FROM ${esq}.correcao_de_leitura
     WHERE entidade = 'passage' AND entidade_id IN ${EM_IDS} ORDER BY entidade_id, inicio, fim, id`,
    { $ids: ids(trechos) },
  )
  for (const l of linhas) {
    const inicio = n(l.inicio)
    const fim = n(l.fim)
    if (inicio === null || fim === null) continue
    const id = s(l.entidade_id)!
    saida.set(id, [...(saida.get(id) ?? []), { inicio, fim, lido: s(l.lido) ?? '', regra: s(l.regra) ?? '' }])
  }
  return saida
}

export interface CaminhoDoTrecho {
  caminho: string[]
  grupos: { id: string; rotulo: string }[]
  /** O grupo mais interno e se é subcoleção. */
  interno: { id: string; subcolecao: boolean } | null
}

/**
 * O caminho do § (o grupo da autora em que os trechos estão), em PORTUGUÊS (Tarefa 25): a obra, o grupo de cima e a
 * subcoleção. A subcoleção ganha do grupo de cima e `author_group_passage` ganha do `intro_passage_id`, como em
 * `gruposDosTrechos`; depois o menor id. Fora de grupo, vazio.
 */
async function caminhoDosTrechos(esq: string, trechos: readonly string[]): Promise<CaminhoDoTrecho> {
  const vazio: CaminhoDoTrecho = { caminho: [], grupos: [], interno: null }
  if (trechos.length === 0) return vazio
  const sub = await temSubcolecoes()
  const eSub = sub ? '(g.parent_id IS NOT NULL)' : '0'
  const linhas = await executar<L>(
    [
      ...(sub
        ? [`SELECT g.id, ${eSub} AS e_sub, 0 AS via FROM ${esq}.author_group_passage ap JOIN ${esq}.author_group g ON g.id = ap.group_id WHERE ap.passage_id IN ${EM_IDS}`]
        : []),
      `SELECT g.id, ${eSub} AS e_sub, 1 AS via FROM ${esq}.author_group g WHERE g.intro_passage_id IN ${EM_IDS}`,
    ].join(' UNION ALL '),
    { $ids: ids(trechos) },
  )
  linhas.sort((a, b) => (n(b.e_sub) ?? 0) - (n(a.e_sub) ?? 0) || (n(a.via) ?? 0) - (n(b.via) ?? 0) || (s(a.id)! < s(b.id)! ? -1 : 1))
  const id = s(linhas[0]?.id)
  if (!id) return vazio
  return caminhoDoGrupo(esq, id)
}

/**
 * O caminho de um grupo da autora (a obra, o grupo de cima e, se `id` é subcoleção, ela), em português, como o do §; vazio se o
 * esquema não tem o grupo. Serve ao § (`caminhoDosTrechos`) e à leitura do catálogo (src/banco/leitura.ts).
 */
export async function caminhoDoGrupo(esq: string, id: string): Promise<CaminhoDoTrecho> {
  const sub = await temSubcolecoes()
  const colunas = `g.id, g.publication, g.volume, g.title_pt, g.title_de, ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)}`
  const grupos = await executar<L>(
    sub
      ? `SELECT ${colunas}, 1 AS nivel FROM ${esq}.author_group g WHERE g.id = $id
         UNION ALL SELECT ${colunas}, 0 AS nivel FROM ${esq}.author_group g WHERE g.id = (SELECT parent_id FROM ${esq}.author_group WHERE id = $id)`
      : `SELECT ${colunas}, 1 AS nivel FROM ${esq}.author_group g WHERE g.id = $id`,
    { $id: id },
  )
  grupos.sort((a, b) => (n(a.nivel) ?? 0) - (n(b.nivel) ?? 0))
  return caminhoDasLinhas(grupos)
}

/** O caminho pelas linhas de `author_group` já lidas (com as colunas de `SQL_COLUNAS_DA_SUBCOLECAO`): o grupo de cima, se há, e o grupo. */
export function caminhoDasLinhas(grupos: readonly L[]): CaminhoDoTrecho {
  const interno = grupos.at(-1)
  if (!interno) return { caminho: [], grupos: [], interno: null }
  const passos = grupos.flatMap((g) => {
    const rotulo = rotuloDoGrupoDaLinha(g)
    return rotulo ? [{ id: s(g.id)!, rotulo }] : []
  })
  const obra = `${s(interno.publication) ?? ''} ${s(interno.volume) ?? ''}`.trim()
  return { caminho: [obra, ...passos.map((p) => p.rotulo)].filter(Boolean), grupos: passos, interno: { id: s(interno.id)!, subcolecao: !!s(interno.parent_id) } }
}

/** Os §§ (`§N`) do grupo, em ordem: os trechos dele (`author_group_passage`, schema 9) e a introdução. */
async function paragrafosDoGrupo(esq: string, grupo: string): Promise<number[]> {
  const sub = await temSubcolecoes()
  const linhas = await executar<L>(
    [
      ...(sub ? [`SELECT p.locator FROM ${esq}.author_group_passage ap JOIN ${esq}.passage p ON p.id = ap.passage_id WHERE ap.group_id = $g`] : []),
      `SELECT p.locator FROM ${esq}.author_group g JOIN ${esq}.passage p ON p.id = g.intro_passage_id WHERE g.id = $g`,
    ].join(' UNION '),
    { $g: grupo },
  )
  return [...new Set(linhas.map((l) => numeroDoParagrafo(s(l.locator))).filter((x): x is number => x !== null))].sort((x, y) => x - y)
}

/** A primeira frase do primeiro trecho corrido de cada § (`§N`): a do português, ou a do original sem tradução. */
export async function primeirasFrases(esq: string, numeros: readonly number[]): Promise<Map<number, string>> {
  const saida = new Map<number, string>()
  if (numeros.length === 0) return saida
  const linhas = await executar<L>(
    `SELECT p.id, p.locator, p.kind, p.ordinal, p.text, r.texto FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
     WHERE p.kind != 'footnote' AND p.locator IN ${EM_IDS}`,
    { $ids: ids(numeros.map((x) => `§${x}`)) },
  )
  linhas.sort(porOrdemNoParagrafo)
  for (const l of linhas) {
    const numero = numeroDoParagrafo(s(l.locator))
    if (numero === null || saida.has(numero)) continue
    const frase = dividirEmFrases(s(l.texto) ?? s(l.text) ?? '')[0]
    if (frase) saida.set(numero, frase)
  }
  return saida
}

/** A publicação é uma tradução (`publication.translation_of`, o GGIG)? A tradução não tem página de § nem «Discutida em» própria. */
async function eTraducao(sigla: string): Promise<boolean> {
  return (await traducoesAbertas()).some((t) => t.pub.sigla === sigla)
}

/**
 * Um § do livro em parágrafos (`passage.locator = '§<numero>'` na publicação `sigla`): o texto corrido e as notas, cada trecho
 * com o português, o inglês alinhado (do GGIG, noutro banco) e as correções de leitura em UTF-16; as figuras que ele cita; o
 * caminho do grupo; e o § anterior e o seguinte que a publicação tem. null: a publicação não está aberta, não tem esse §, ou é
 * uma tradução (o inglês do GGIG aparece no § do GGG, revisão 1 da Tarefa 23).
 */
export async function paragrafo(sigla: string, numero: number): Promise<ParagrafoDetalhe | null> {
  if (!Number.isSafeInteger(numero) || numero < 1) return null
  const pubs = await publicacoesAbertas()
  const pub = pubs.find((p) => p.sigla === sigla)
  if (!pub || (await eTraducao(pub.sigla))) return null
  const esq = pub.esquema
  const linhas = await executar<L>(
    `SELECT p.id, p.kind, p.ordinal, p.text, p.page, p.translation_state, p.translation_stale, r.texto, r.termos, ${await colunaDoCaminho(esq)} AS heading_path
     FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.locator = $locator`,
    { $locator: `§${numero}` },
  )
  if (linhas.length === 0) return null
  linhas.sort(porOrdemNoParagrafo)
  const idsDosTrechos = linhas.map((l) => s(l.id)!)
  const [ingles, correcoes, mencoes, caminho, locators, publicacao, traducao] = await Promise.all([
    inglesAlinhado(idsDosTrechos),
    correcoesDosTrechos(esq, idsDosTrechos),
    executar<L>(
      `SELECT DISTINCT pi.item_id, i.number, i.suffix FROM ${esq}.passage_item pi JOIN ${esq}.item i ON i.id = pi.item_id
       WHERE pi.role = 'mentions' AND pi.passage_id IN ${EM_IDS}`,
      { $ids: ids(idsDosTrechos) },
    ),
    caminhoDosTrechos(esq, idsDosTrechos),
    executar<L>(`SELECT DISTINCT locator FROM ${esq}.passage WHERE locator GLOB '§[0-9]*'`),
    executar<L>(`SELECT year FROM ${esq}.publication WHERE sigla = $sigla`, { $sigla: sigla }),
    traducaoAberta(sigla),
  ])
  const trechoDe = (l: L): TrechoDoParagrafo => {
    const id = s(l.id)!
    const texto = s(l.text) ?? ''
    const en = ingles.get(id)
    return {
      id,
      texto,
      ordinal: n(l.ordinal) ?? 0,
      pagina: n(l.page),
      portugues: s(l.texto),
      termos: termos(l.termos),
      estado: s(l.translation_state) as TrechoDoParagrafo['estado'],
      desatualizada: b(l.translation_stale),
      caminho: caminhoDoTrecho(l.heading_path, pub.sigla),
      ingles: en?.texto ?? null,
      correcoes: correcoesEmUtf16(texto, correcoes.get(id) ?? []),
      correcoesDoIngles: en?.correcoes ?? [],
      paginaDoIngles: en?.pagina ?? null,
    }
  }
  const numeros = [...new Set(locators.map((l) => numeroDoParagrafo(s(l.locator))).filter((x): x is number => x !== null))].sort((x, y) => x - y)
  const anterior = numeros.filter((x) => x < numero).at(-1) ?? null
  const seguinte = numeros.find((x) => x > numero) ?? null
  const [frases, paragrafosDaSecao, objetos] = await Promise.all([
    primeirasFrases(esq, [anterior, seguinte].filter((x) => x !== null)),
    caminho.interno ? paragrafosDoGrupo(esq, caminho.interno.id) : Promise.resolve([]),
    numerosDosItens(mencoes.map((l) => s(l.item_id)!)),
  ])
  const vizinho = (x: number | null) => (x === null ? null : { numero: x, frase: frases.get(x) ?? null })
  const [figuras, hipoteses] = await Promise.all([resumosDosItens(mencoes.map((l) => s(l.item_id)!), 'fonte'), hipotesesDosTrechos(esq, [...linhas.filter((l) => l.kind !== 'footnote'), ...linhas.filter((l) => l.kind === 'footnote')].map((l) => s(l.id)!))])
  // as referências na ordem das figuras (a das fontes), e cada item com o objeto dele
  const ordem = new Map(figuras.map((f, i) => [f.numero, i]))
  const referencias = mencoes
    .map((l) => ({ itemId: s(l.item_id)!, objeto: objetos.get(s(l.item_id)!) ?? s(l.item_id)!, numero: n(l.number) ?? 0, sufixo: s(l.suffix) ?? '' }))
    .sort((x, y) => (ordem.get(x.objeto) ?? 99) - (ordem.get(y.objeto) ?? 99) || x.numero - y.numero || (x.sufixo < y.sufixo ? -1 : x.sufixo > y.sufixo ? 1 : 0))
  return {
    sigla: pub.sigla,
    numero,
    ano: n(publicacao[0]?.year),
    traducao,
    caminho: caminho.caminho,
    grupos: caminho.grupos,
    secao: caminho.interno ? { id: caminho.interno.id, subcolecao: caminho.interno.subcolecao, paragrafos: paragrafosDaSecao } : null,
    referencias,
    trechos: linhas.filter((l) => l.kind !== 'footnote').map(trechoDe),
    notas: linhas.filter((l) => l.kind === 'footnote').map(trechoDe),
    figuras,
    hipoteses,
    anterior: vizinho(anterior),
    seguinte: vizinho(seguinte),
  }
}

/** A tradução aberta de `sigla` (`publication.translation_of`): a sigla e o ano; null sem. */
async function traducaoAberta(sigla: string): Promise<{ sigla: string; ano: number | null } | null> {
  const t = (await traducoesAbertas()).find((x) => x.original === sigla && x.pub.sigla !== sigla)
  return t ? { sigla: t.pub.sigla, ano: t.ano } : null
}

/**
 * Os §§ que citam a figura (`passage_item 'mentions'` de um trecho `§N`), em todas as publicações abertas, um por §, na ordem
 * das publicações e dos §§: «Discutida em». A `frase` é a frase do § que cita a figura (decisão 91, a3; `fraseDoTrechoQueCita`),
 * do primeiro trecho do § que a cita (o texto corrido antes das notas). As menções de uma tradução (o GGIG grava as suas
 * «illus.» aos itens do GGG) ficam de fora: o inglês não é outro § (revisão 1 da Tarefa 23).
 */
export async function paragrafosQueCitam(itemId: string): Promise<ParagrafoQueCita[]> {
  const pubs = await publicacoesAbertas()
  const [linhas, itens] = await Promise.all([
    linhasPorPublicacao(
      (esq, sigla) => `SELECT '${sigla}' AS sigla, p.id, p.locator, p.kind, p.ordinal, p.text, r.texto
                       FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
                       LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
                       WHERE pi.role = 'mentions' AND pi.item_id = $item AND p.locator GLOB '§[0-9]*'
                         AND (SELECT translation_of FROM ${esq}.publication WHERE sigla = '${sigla}') IS NULL`,
      { $item: itemId },
    ),
    linhasPorPublicacao(SQL_ITEM, { $ids: ids([itemId]) }),
  ])
  if (linhas.length === 0) return []
  const ordemPub = new Map(pubs.map((p, i) => [p.sigla, i]))
  const numeroDe = (l: L) => numeroDoParagrafo(s(l.locator)) ?? 0
  linhas.sort((x, y) => (ordemPub.get(s(x.sigla)!) ?? 99) - (ordemPub.get(s(y.sigla)!) ?? 99) || numeroDe(x) - numeroDe(y) || porOrdemNoParagrafo(x, y))
  const figura = itens[0]
  const vistos = new Set<string>()
  const primeiros: L[] = []
  for (const l of linhas) {
    const chave = `${s(l.sigla)}|${numeroDe(l)}`
    if (numeroDe(l) === 0 || vistos.has(chave)) continue
    vistos.add(chave)
    primeiros.push(l)
  }
  // o caminho de cada § numa consulta por publicação (revisão do branch, M6: antes, `caminhoDosTrechos` § a §), com o livro antes
  const trilhas = await trilhasDosParagrafos(primeiros.map((l) => ({ sigla: s(l.sigla)!, numero: numeroDe(l) })))
  return primeiros.map((l) => {
    const { frase, lingua } = fraseDoTrechoQueCita(s(l.text) ?? '', s(l.texto), figura ? (n(figura.number) ?? 0) : 0, figura ? (s(figura.suffix) ?? '') : '')
    const sigla = s(l.sigla)!
    const trilha = trilhas.get(`${sigla}|${numeroDe(l)}`)
    return { sigla, numero: numeroDe(l), trechoId: s(l.id)!, frase, lingua, caminho: trilha ? [sigla, ...trilha] : [] }
  })
}

let livrosEmParagrafosGuardado: { motor: number; pedido: Promise<Set<string>> } | null = null
aoReabrir(() => {
  livrosEmParagrafosGuardado = null
})

/**
 * As publicações abertas que são livros em parágrafos (o GGG; Tarefa 26): têm trechos `§N` e não são tradução
 * (`publication.translation_of`; o GGIG é a tradução, não um livro com página própria). Uma vez por pacote.
 */
export async function livrosEmParagrafos(): Promise<Set<string>> {
  const motor = geracaoDoBanco()
  if (livrosEmParagrafosGuardado?.motor === motor) return livrosEmParagrafosGuardado.pedido
  const pedido = (async () => {
    const saida = new Set<string>()
    for (const p of await publicacoesAbertas()) {
      const traducao = (await temColuna(p.esquema, 'publication', 'translation_of'))
        ? `(SELECT translation_of FROM ${p.esquema}.publication WHERE sigla = $sigla)`
        : 'NULL'
      const [l] = await executar<L>(
        `SELECT EXISTS (SELECT 1 FROM ${p.esquema}.passage WHERE locator GLOB '§[0-9]*') AS tem, ${traducao} AS original`,
        { $sigla: p.sigla },
      )
      if (n(l?.tem) && !s(l?.original)) saida.add(p.sigla)
    }
    return saida
  })()
  const entrada = { motor, pedido }
  livrosEmParagrafosGuardado = entrada
  pedido.catch(() => {
    if (livrosEmParagrafosGuardado === entrada) livrosEmParagrafosGuardado = null
  })
  return pedido
}

/**
 * O caminho de cada § pedido, em português e sem o livro («I. …», «1. …»; Tarefa 26: o caminho dos resultados de § na Busca),
 * numa consulta por publicação: o grupo mais interno dos trechos do § (a subcoleção ganha do grupo de cima, e
 * `author_group_passage` do `intro_passage_id`, como em `caminhoDosTrechos`) e o de cima dele. A chave é «<sigla>|<número>».
 */
export async function trilhasDosParagrafos(pedidos: readonly { sigla: string; numero: number }[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  const pubs = await publicacoesAbertas()
  const sub = await temSubcolecoes()
  const eSub = sub ? '(g.parent_id IS NOT NULL)' : '0'
  const pai = sub ? 'g.parent_id' : 'NULL'
  for (const p of pubs) {
    const numeros = [...new Set(pedidos.filter((x) => x.sigla === p.sigla).map((x) => x.numero))]
    if (numeros.length === 0) continue
    const esq = p.esquema
    const linhas = await executar<L>(
      [
        ...(sub
          ? [`SELECT p.locator, g.id, ${pai} AS pai, ${eSub} AS e_sub, 0 AS via FROM ${esq}.author_group_passage ap
              JOIN ${esq}.passage p ON p.id = ap.passage_id JOIN ${esq}.author_group g ON g.id = ap.group_id WHERE p.locator IN ${EM_IDS}`]
          : []),
        `SELECT p.locator, g.id, ${pai} AS pai, ${eSub} AS e_sub, 1 AS via FROM ${esq}.author_group g
         JOIN ${esq}.passage p ON p.id = g.intro_passage_id WHERE p.locator IN ${EM_IDS}`,
      ].join(' UNION ALL '),
      { $ids: ids(numeros.map((x) => `§${x}`)) },
    )
    linhas.sort((a, b) => (n(b.e_sub) ?? 0) - (n(a.e_sub) ?? 0) || (n(a.via) ?? 0) - (n(b.via) ?? 0) || (s(a.id)! < s(b.id)! ? -1 : 1))
    const escolhido = new Map<string, L>()
    for (const l of linhas) if (!escolhido.has(s(l.locator)!)) escolhido.set(s(l.locator)!, l)
    const idsDosGrupos = [...new Set([...escolhido.values()].flatMap((l) => [s(l.id)!, s(l.pai)].filter((x): x is string => !!x)))]
    if (idsDosGrupos.length === 0) continue
    const grupos = await executar<L>(
      `SELECT g.id, g.title_pt, g.title_de, ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)} FROM ${esq}.author_group g WHERE g.id IN ${EM_IDS}`,
      { $ids: ids(idsDosGrupos) },
    )
    const porId = new Map(grupos.map((g) => [s(g.id)!, g]))
    for (const [locator, l] of escolhido) {
      const numero = numeroDoParagrafo(locator)
      if (numero === null) continue
      const passos = [s(l.pai), s(l.id)].flatMap((id) => {
        const g = id ? porId.get(id) : undefined
        const rotulo = g ? rotuloDoGrupoDaLinha(g) : null
        return rotulo ? [rotulo] : []
      })
      saida.set(`${p.sigla}|${numero}`, passos)
    }
  }
  return saida
}
