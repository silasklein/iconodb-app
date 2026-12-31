/** O que todas as consultas usam: a conversão das linhas, as colunas que faltam num pacote antigo, a imagem, a referência. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { abreviarReferencia } from '../../leitura/abreviaturas'
import { pecaNoLivro } from '../../leitura/rotulos'
import { ESQUEMA_DA_CSSL, LIVRO_EM_CAPITULOS } from '../arquivos'
import { aoReabrir, executar, geracaoDoBanco, type Parametro, type PublicacaoAberta, publicacoesAbertas } from '../cliente'
import { formatarReferencias, type ReferenciaDeFonte } from '../referencias'
import type { Imagem, ModoDeExibicao, Termo } from '../tipos'
import { apelidosDosItens } from './alvos'
import { livrosEmParagrafos, traducoesAbertas } from './paragrafos'
import { SQL_ITEM } from './resumos'
import { tabelaDoComum } from './sitios'


export type Params = Record<string, Parametro>
export type L = Record<string, unknown>

// ---------------------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------------------

export const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
export const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
export const b = (v: unknown): boolean => v === 1 || v === true
export const ids = (lista: readonly string[]) => JSON.stringify(lista)
export const EM_IDS = '(SELECT value FROM json_each($ids))'

export function json<T>(texto: unknown, padrao: T): T {
  if (typeof texto !== 'string' || texto === '') return padrao
  try {
    return JSON.parse(texto) as T
  } catch {
    return padrao
  }
}

/** [[gl_id, início, fim], …] de unit_pt_render.termos. */
export function termos(texto: unknown): Termo[] {
  return json<unknown[]>(texto, [])
    .filter((t): t is [string, number, number] => Array.isArray(t) && typeof t[0] === 'string' && typeof t[1] === 'number' && typeof t[2] === 'number')
    .map(([glId, inicio, fim]) => ({ glId, inicio, fim }))
}

/**
 * O caminho de títulos de um trecho (`passage.heading_path`, pacote 12): a lista JSON, sem a sigla do livro no nível 0 (os livros
 * em parágrafos e em capítulos a gravam; o IPIAO, não); null sem ele, com o valor estragado, e no [] (o processamento grava [] ou
 * NULL para «sem títulos»; revisão da Tarefa 2 da Nunn, m1).
 */
export function caminhoDoTrecho(texto: unknown, sigla: string | null): string[] | null {
  const v = json<unknown>(texto, null)
  if (!Array.isArray(v)) return null
  const titulos = v.filter((x): x is string => typeof x === 'string')
  const sem = sigla !== null && titulos[0] === sigla ? titulos.slice(1) : titulos
  return sem.length > 0 ? sem : null
}

let caminhosGuardados: { motor: number; porEsquema: Map<string, Promise<boolean>> } | null = null
aoReabrir(() => {
  caminhosGuardados = null
})

let esquemaGuardado: { motor: number; respostas: Map<string, Promise<boolean>> } | null = null
aoReabrir(() => {
  esquemaGuardado = null
})

/**
 * O que o esquema do pacote responde (a tabela existe? a coluna existe?), guardado enquanto o mesmo pacote está aberto (Tarefa 25b
 * da Nunn): a página do sítio perguntava de novo a cada resumo (no pacote real, ~85 vezes por esquema). Uma pergunta que falha
 * sai da memória, e a próxima tenta de novo.
 */
export function doEsquema(chave: string, perguntar: () => Promise<boolean>): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (esquemaGuardado?.motor !== motor) esquemaGuardado = { motor, respostas: new Map() }
  const respostas = esquemaGuardado.respostas
  let pedido = respostas.get(chave)
  if (!pedido) {
    pedido = perguntar()
    respostas.set(chave, pedido)
    const este = pedido
    pedido.catch(() => {
      if (respostas.get(chave) === este) respostas.delete(chave)
    })
  }
  return pedido
}

/**
 * `p.heading_path` quando o esquema tem a coluna (pacote 12), senão `NULL`: para o SELECT dos trechos. Olhado uma vez por
 * esquema e por pacote (como as traduções; revisão da Tarefa 23, M6: nada de `pragma_table_info` a cada §).
 */
export async function colunaDoCaminho(esq: string, alias = 'p'): Promise<string> {
  const motor = geracaoDoBanco()
  if (caminhosGuardados?.motor !== motor) caminhosGuardados = { motor, porEsquema: new Map() }
  const cache = caminhosGuardados.porEsquema
  let pedido = cache.get(esq)
  if (!pedido) {
    pedido = temColuna(esq, 'passage', 'heading_path')
    cache.set(esq, pedido)
    pedido.catch(() => {
      if (cache.get(esq) === pedido) cache.delete(esq)
    })
  }
  return (await pedido) ? `${alias}.heading_path` : 'NULL'
}

let colunasGuardadas: { motor: number; porTabela: Map<string, Promise<Map<string, readonly string[]>>> } | null = null
aoReabrir(() => {
  colunasGuardadas = null
})

/**
 * As colunas da tabela em cada esquema aberto (uma vez por pacote). Os livros de um pacote podem vir de schemas diferentes
 * (05/12/2026: a KAM no 13, com `image.credit_pt`, ao lado do GGG e do IPIAO no 12), e um `SELECT *` unido por UNION ALL
 * falha quando o número de colunas difere: a página de todo item ficava em «Não foi possível carregar agora».
 */
function colunasPorEsquema(tabela: string): Promise<Map<string, readonly string[]>> {
  const motor = geracaoDoBanco()
  if (colunasGuardadas?.motor !== motor) colunasGuardadas = { motor, porTabela: new Map() }
  const cache = colunasGuardadas.porTabela
  let pedido = cache.get(tabela)
  if (!pedido) {
    pedido = (async () => {
      const mapa = new Map<string, readonly string[]>()
      for (const pub of await publicacoesAbertas()) {
        const ls = await executar<L>('SELECT name FROM pragma_table_info($tabela, $esq) ORDER BY cid', { $tabela: tabela, $esq: pub.esquema })
        mapa.set(pub.esquema, ls.map((l) => s(l.name)!))
      }
      return mapa
    })()
    cache.set(tabela, pedido)
    const este = pedido
    pedido.catch(() => {
      if (cache.get(tabela) === este) cache.delete(tabela)
    })
  }
  return pedido
}

/**
 * No lugar de `alias.*` num SELECT unido por publicação: todas as colunas que a tabela tem em algum esquema aberto, na mesma
 * ordem em todos, e `NULL AS coluna` onde o esquema não a tem. Devolve a função que monta a lista para um esquema.
 */
export async function colunasUnidas(tabela: string): Promise<(esq: string, alias?: string) => string> {
  const mapa = await colunasPorEsquema(tabela)
  const todas: string[] = []
  for (const cols of mapa.values()) for (const c of cols) if (!todas.includes(c)) todas.push(c)
  return (esq, alias) => {
    const tem = new Set(mapa.get(esq) ?? [])
    const pre = alias ? `${alias}.` : ''
    return todas.map((c) => (tem.has(c) ? `${pre}"${c}"` : `NULL AS "${c}"`)).join(', ') || '*'
  }
}

/** Uma subconsulta por publicação aberta, unidas. `null` se o pacote não tem publicação. */
export function porPublicacao(pubs: readonly PublicacaoAberta[], montar: (esq: string, sigla: string) => string): string | null {
  if (pubs.length === 0) return null
  return pubs.map((p) => montar(p.esquema, p.sigla)).join('\nUNION ALL\n')
}

export async function linhasPorPublicacao(montar: (esq: string, sigla: string) => string, parametros: Params = {}): Promise<L[]> {
  const sql = porPublicacao(await publicacoesAbertas(), montar)
  return sql ? executar<L>(sql, parametros) : []
}

/**
 * O apelido que dá o rótulo do item como o livro imprime (Tarefa 24a da Nunn): a peça de catálogo, pelo de catálogo («Gl. 12»);
 * a figura, pelo de prancha («Tf. 9,1»). `apelidos` vem de `apelidosDosItens` (o de prancha primeiro). Sem apelido, null.
 */
export function apelidoDoRotulo(kind: unknown, apelidos: readonly string[] | undefined): string | null {
  if (!apelidos || apelidos.length === 0) return null
  const prancha = (a: string) => a.startsWith('Tf.')
  return (kind === 'catalog' ? apelidos.find((a) => !prancha(a)) : apelidos.find(prancha)) ?? apelidos[0]!
}

/**
 * As linhas de item (`SQL_ITEM`, `SQL_RESUMO`) com os apelidos de cada uma em `apelidos` e, no livro em capítulos, `emCapitulos`
 * (o rótulo da Nunn em `referenciaDe`).
 */
export async function comApelidos(linhas: L[]): Promise<L[]> {
  if (linhas.length === 0) return linhas
  const [apelidos, emCapitulos] = await Promise.all([apelidosDosItens(linhas.map((l) => s(l.id)!)), livrosEmCapitulos()])
  for (const l of linhas) {
    const a = apelidos.get(s(l.id)!)
    if (a) l.apelidos = a
    if (emCapitulos.has(s(l.publication) ?? '')) l.emCapitulos = true
  }
  return linhas
}

/** O crédito só como impresso, com as abreviaturas da casa («Nunn Tf. 44,12» → «Nunn pr. 44,12»); null se já é assim. */
function comAbreviaturas(credito: string | null): string | null {
  const casa = credito === null ? null : abreviarReferencia(credito)
  return casa === credito ? null : casa
}

/**
 * A referência de um item na fonte: obra e volume ("TESTE I"), número, sufixo e se é figura da introdução. O item com apelido
 * (a Nunn; a linha passou por `comApelidos`) leva também o rótulo como o livro imprime: «Nunn Gl. 12», «Nunn Tf. 9,1».
 */
export function referenciaDe(l: L): ReferenciaDeFonte {
  const obra = `${s(l.publication) ?? ''} ${s(l.volume) ?? ''}`.trim()
  // a Abb. do livro em capítulos não tem apelido: «Nunn Abb. 1», como o livro a imprime
  // só o livro em capítulos (revisão da Tarefa 24a, M4): um apelido noutro livro não troca o rótulo da decisão 39
  const apelido =
    l.emCapitulos !== true
      ? null
      : (apelidoDoRotulo(l.kind, l.apelidos as string[] | undefined) ?? (l.kind === 'intro_figure' ? `fig. ${n(l.number) ?? 0}${s(l.suffix) ?? ''}` : null))
  // a figura da YAV e a do Keel trazem o volume também no apelido («I Fig. 1.1», «1972, fig. 9»), e ele não se diz duas vezes
  const volume = s(l.volume) ?? ''
  const rotulo = apelido ? pecaNoLivro(s(l.publication) ?? '', volume, apelido) : null
  return { obra, numero: n(l.number) ?? 0, sufixo: s(l.suffix) ?? '', abb: l.kind === 'intro_figure', ...(rotulo ? { rotulo } : {}) }
}

/** "TESTE I: 60", "TESTE I: 95a" ou "TESTE I: Abb. 1" (decisão 39: o formato de `formatarReferencias`). */
export function origemDe(l: L): string {
  return formatarReferencias([referenciaDe(l)])
}

/** O rótulo de cada item na fonte («IPIAO II: 442», «Nunn Tf. 9,1»), em qualquer publicação aberta. */
export async function origensDosItens(itens: readonly string[]): Promise<Map<string, string>> {
  if (itens.length === 0) return new Map()
  const linhas = await comApelidos(await linhasPorPublicacao(SQL_ITEM, { $ids: ids(itens) }))
  return new Map(linhas.map((l) => [s(l.id)!, origemDe(l)]))
}

/** Tipo curto: a primeira frase do campo 5, sem o ponto final. */
export function tipoCurto(texto: string | null): string | null {
  if (!texto) return null
  const primeira = texto.split(/(?<=\.)\s+/)[0] ?? texto
  return primeira.replace(/\.$/, '').trim() || null
}

/**
 * O nome das peças dos catálogos de modelos (`object_title`, plano 4 de 23/12/2026): a classe do livro se repete em dezenas de
 * peças («Modelos de naos, Tipo 5…»), e o título diz o que a peça é e de onde vem. Vazio num pacote sem a tabela.
 */
export async function titulosDasPecas(numeros: readonly string[]): Promise<Map<string, string>> {
  if (numeros.length === 0 || !(await tabelaDoComum('object_title'))) return new Map()
  const linhas = await executar<L>(`SELECT object_id, pt FROM main.object_title WHERE object_id IN ${EM_IDS}`, { $ids: ids(numeros) })
  return new Map(linhas.map((l) => [s(l.object_id)!, s(l.pt)!]))
}

/** Ordem das fontes: publicação na ordem de `publicacoesAbertas()` (catálogos, livros em parágrafos, traduções), catálogo antes das figuras, número, sufixo. */
export async function comparadorDeFonte(): Promise<(a: L, b: L) => number> {
  const ordemPub = new Map((await publicacoesAbertas()).map((p, i) => [p.sigla, i]))
  return (x, y) =>
    (ordemPub.get(s(x.publication) ?? '') ?? 99) - (ordemPub.get(s(y.publication) ?? '') ?? 99) ||
    (x.kind === y.kind ? 0 : x.kind === 'catalog' ? -1 : 1) ||
    (n(x.number) ?? 0) - (n(y.number) ?? 0) ||
    (s(x.suffix) ?? '').localeCompare(s(y.suffix) ?? '')
}

/** Os livros que são a primeira edição das peças que têm (pedido do usuário, 31/12/2026: Yavneh I e II, «a editio princeps»). */
const EDITIO_PRINCEPS: ReadonlySet<string> = new Set(['YAV'])

/** Na página da peça, a primeira edição vem antes dos outros livros: o sítio, a data, as medidas, os textos. As imagens seguem a ordem das fontes (o desenho do IPIAO primeiro). */
export const editioPrincepsPrimeiro = <T extends { publication?: unknown }>(itens: readonly T[]): T[] => {
  const e = (x: T) => EDITIO_PRINCEPS.has(String(x.publication ?? ''))
  return [...itens.filter(e), ...itens.filter((x) => !e(x))]
}

export function imagemDe(l: L): Imagem {
  return {
    id: s(l.id)!,
    itemId: s(l.item_id)!,
    ordinal: n(l.ordinal)!,
    display_mode: s(l.display_mode) as ModoDeExibicao | null,
    tela: s(l.screen_path),
    miniatura: s(l.thumb_path),
    largura: n(l.width_px),
    altura: n(l.height_px),
    credito: s(l.credit),
    creditoPt: s(l.credit_pt) ?? comAbreviaturas(s(l.credit)),
    rotacao: n(l.rotation),
    ...(s(l.fora_da_peca) ? { fora: { motivo: s(l.fora_da_peca) as NonNullable<Imagem['fora']>['motivo'], fica: s(l.mesma_que) } } : {}),
  }
}

// ---------------------------------------------------------------------------
// Subcoleções (schema 9, decisões 79 e 80)
// ---------------------------------------------------------------------------

let subcolecoesGuardado: { motor: number; pedido: Promise<boolean> } | null = null
aoReabrir(() => {
  subcolecoesGuardado = null
})

/**
 * O pacote tem subcoleções? (Schema 9: a coluna `author_group.parent_id` e a tabela `author_group_passage`, olhadas no
 * esquema da primeira publicação; todas vêm do mesmo `app-export`.) Num pacote 5–8, não: as consultas leem os grupos e a
 * introdução como antes, sem citar as colunas que faltam. Uma vez por pacote aberto.
 */
export async function temSubcolecoes(): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (subcolecoesGuardado?.motor === motor) return subcolecoesGuardado.pedido
  const pedido = (async () => {
    const [pub] = await publicacoesAbertas()
    if (!pub) return false
    const [l] = await executar<L>(
      `SELECT (SELECT count(*) FROM pragma_table_info('author_group', $esq) WHERE name = 'parent_id')
            + (SELECT count(*) FROM ${pub.esquema}.sqlite_master WHERE type = 'table' AND name = 'author_group_passage') AS n`,
      { $esq: pub.esquema },
    )
    return n(l?.n) === 2
  })()
  const entrada = { motor, pedido }
  subcolecoesGuardado = entrada
  pedido.catch(() => {
    if (subcolecoesGuardado === entrada) subcolecoesGuardado = null
  })
  return pedido
}

let nivelAutoGuardado: { motor: number; pedido: Promise<boolean> } | null = null
aoReabrir(() => {
  nivelAutoGuardado = null
})

/**
 * O pacote tem `hypothesis.level_auto` (schema 10, o nível automático de uma hipótese cujo nível o usuário reviu)? Olhado no
 * esquema da primeira publicação, como `temSubcolecoes`. Num pacote 5–9, não: `nivelAutomatico` é null. Uma vez por pacote.
 */
export async function temNivelAutomatico(): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (nivelAutoGuardado?.motor === motor) return nivelAutoGuardado.pedido
  const pedido = (async () => {
    const [pub] = await publicacoesAbertas()
    if (!pub) return false
    const [l] = await executar<L>(`SELECT count(*) AS n FROM pragma_table_info('hypothesis', $esq) WHERE name = 'level_auto'`, { $esq: pub.esquema })
    return n(l?.n) === 1
  })()
  const entrada = { motor, pedido }
  nivelAutoGuardado = entrada
  pedido.catch(() => {
    if (nivelAutoGuardado === entrada) nivelAutoGuardado = null
  })
  return pedido
}

let facetasGuardadas: { motor: number; pedido: Promise<boolean> } | null = null
aoReabrir(() => {
  facetasGuardadas = null
})

/** O pacote tem as facetas do glossário (`glossary_facet` e as colunas `facet`, `facet_source`, `broader_type`; 18/12/2026)? */
export function temFacetas(): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (facetasGuardadas?.motor !== motor) {
    const pedido = executar<L>(
      `SELECT (SELECT count(*) FROM main.sqlite_master WHERE type = 'table' AND name = 'glossary_facet')
            + (SELECT count(*) FROM pragma_table_info('glossary_entry', 'main') WHERE name IN ('facet', 'facet_source', 'broader_type')) AS n`,
    ).then(([l]) => n(l?.n) === 4)
    facetasGuardadas = { motor, pedido }
    pedido.catch(() => {
      if (facetasGuardadas?.pedido === pedido) facetasGuardadas = null
    })
  }
  return facetasGuardadas.pedido
}

let doTipoGuardado: { motor: number; pedido: Promise<ReadonlySet<string>> } | null = null
aoReabrir(() => {
  doTipoGuardado = null
})

/**
 * Os esquemas das publicações com hipóteses sobre um tipo inteiro (`hipotese_do_tipo`: a hipótese e a seção do tipo; Herrmann, 27/12/2026). As peças do
 * tipo são as da seção (`author_group_item`, que já junta as dos subtipos), sem as figuras do texto. Vazio num pacote sem elas.
 */
export function esquemasComTipo(): Promise<ReadonlySet<string>> {
  const motor = geracaoDoBanco()
  if (doTipoGuardado?.motor === motor) return doTipoGuardado.pedido
  const pedido = (async () => {
    const pubs = await publicacoesAbertas()
    const sql = porPublicacao(pubs, (esq) => `SELECT '${esq}' AS esq FROM ${esq}.sqlite_master WHERE type = 'table' AND name = 'hipotese_do_tipo'`)
    return new Set(sql ? (await executar<L>(sql)).map((l) => s(l.esq)!) : [])
  })()
  const entrada = { motor, pedido }
  doTipoGuardado = entrada
  pedido.catch(() => {
    if (doTipoGuardado === entrada) doTipoGuardado = null
  })
  return pedido
}

/** (`hypothesis_id`, `item_id`): as peças de cada hipótese sobre um tipo inteiro, num esquema de `esquemasComTipo`. */
export const SQL_PECAS_DO_TIPO = (esq: string) => `
  SELECT dt.hypothesis_id, gt.item_id FROM ${esq}.hipotese_do_tipo dt JOIN ${esq}.author_group_item gt ON gt.group_id = dt.group_id
    JOIN ${esq}.item pt ON pt.id = gt.item_id AND pt.kind <> 'intro_figure'`

/** Os itens-membros do objeto (pelo número dele ou pelo id de um dos seus itens), na ordem das fontes. */
/** `objeto_unido` (CSSL, 30/11/2026): `de` → `para`; vazio num pacote sem a tabela. Guardado por pacote aberto. */
let unidos: { geracao: number; mapa: Promise<Map<string, string>> } | null = null
aoReabrir(() => {
  unidos = null
})
export function objetosUnidos(): Promise<Map<string, string>> {
  if (unidos?.geracao === geracaoDoBanco()) return unidos.mapa
  const mapa = executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'objeto_unido'`)
    .then(async ([t]) => (n(t?.n) ? await executar<L>(`SELECT de, para FROM main.objeto_unido`) : []))
    .then((linhas) => new Map(linhas.map((l) => [s(l.de)!, s(l.para)!] as const)))
    .catch(() => new Map<string, string>())
  unidos = { geracao: geracaoDoBanco(), mapa }
  return mapa
}

/** A CSSL anexada com a tabela `t` (um pacote sem a CSSL, ou de antes dela, não tem). Uma consulta por tabela e pacote aberto. */
let tabelasDaCssl: { geracao: number; mapa: Map<string, Promise<boolean>> } | null = null
aoReabrir(() => {
  tabelasDaCssl = null
})

/**
 * Os nomes pessoais que um conjunto de verbetes alcança: o próprio nome, os nomes com o elemento («-yhw») e os nomes com um
 * elemento da divindade («JHWH», «Javé», «Yahweh» acham os nomes em -yhw, -yh e -yw: pedido do usuário, 03/12 22:42). SQL
 * com o parâmetro `$ids` (JSON).
 */
export const SQL_NOMES_DOS_VERBETES = `SELECT value AS gl_id FROM json_each($ids)
  UNION SELECT gl_id FROM main.nome_elemento WHERE elemento_gl IN (SELECT value FROM json_each($ids))
     OR divindade_gl IN (SELECT value FROM json_each($ids))`

async function temColunaDosNomes(coluna: string): Promise<boolean> {
  const [l] = await executar<L>(`SELECT count(*) AS n FROM pragma_table_info('nome_na_inscricao', '${ESQUEMA_DA_CSSL}') WHERE name = $c`, { $c: coluna })
  return n(l?.n) === 1
}

/** O pacote tem os elementos à vista nos fragmentos (`nome_na_inscricao.elementos`)? */
export const temElementosNosFragmentos = () => temColunaDosNomes('elementos')

/** O pacote tem os títulos como verbetes (`nome_na_inscricao.titulos`)? */
export const temTitulosComoVerbetes = () => temColunaDosNomes('titulos')

/** O pacote tem as palavras das traduções das inscrições (`palavra_na_inscricao`: «filha», «servo»; 23/12/2026)? */
export const temPalavrasNasInscricoes = () => temTabelaDaCssl('palavra_na_inscricao')

export function temTabelaDaCssl(t: string): Promise<boolean> {
  if (tabelasDaCssl?.geracao !== geracaoDoBanco()) tabelasDaCssl = { geracao: geracaoDoBanco(), mapa: new Map() }
  const ja = tabelasDaCssl.mapa.get(t)
  if (ja) return ja
  const pedido = (async () => {
    const [anexado] = await executar<L>(`SELECT count(*) AS n FROM pragma_database_list WHERE name = '${ESQUEMA_DA_CSSL}'`)
    if (!n(anexado?.n)) return false
    const [tabela] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = $t`, { $t: t })
    return !!n(tabela?.n)
  })()
  pedido.catch(() => tabelasDaCssl?.mapa.delete(t))
  tabelasDaCssl.mapa.set(t, pedido)
  return pedido
}

/**
 * O título de uma peça da CSSL: só a forma, sem a tipologia (decisão do usuário, 30/11/2026): «Escaravelho, tipo HC 9/EP 5/Side 22
 * (Rowe).» → «Escaravelho»; «Escaravelho (Keel 1995: § 36–127).» → «Escaravelho»; «Impressão de selo em objeto?» fica.
 */
export function primeiraFrase(texto: string | null): string | null {
  if (!texto) return null
  const m = /^(.+?)(?:,|\s\(|\.(?:\s|$))/.exec(texto)
  return (m ? m[1]! : texto).trim() || null
}

/** Como `linhasPorPublicacao`, com a coluna do caminho de títulos de cada esquema (`colunaDoCaminho`) para a montagem. */
export async function linhasComCaminho(montar: (esq: string, sigla: string, caminho: string) => string, parametros: Params = {}): Promise<L[]> {
  const pubs = await publicacoesAbertas()
  if (pubs.length === 0) return []
  const partes = await Promise.all(pubs.map(async (p) => montar(p.esquema, p.sigla, await colunaDoCaminho(p.esquema))))
  return executar<L>(partes.join('\nUNION ALL\n'), parametros)
}

let livrosEmCapitulosGuardado: { motor: number; pedido: Promise<Set<string>> } | null = null
aoReabrir(() => {
  livrosEmCapitulosGuardado = null
})

/**
 * As publicações abertas que são livros em capítulos (a Nunn; Tarefa 22 da Nunn): nem tradução nem livro em parágrafos, com
 * texto corrido de localizador de caminho de títulos (`LIVRO_EM_CAPITULOS`, a mesma regra da ordem dos livros). Uma vez por
 * pacote.
 */
export async function livrosEmCapitulos(): Promise<Set<string>> {
  const motor = geracaoDoBanco()
  if (livrosEmCapitulosGuardado?.motor === motor) return livrosEmCapitulosGuardado.pedido
  const pedido = (async () => {
    const saida = new Set<string>()
    const emParagrafos = await livrosEmParagrafos()
    const traducoes = new Set((await traducoesAbertas()).map((x) => x.pub.sigla))
    for (const p of await publicacoesAbertas()) {
      if (emParagrafos.has(p.sigla) || traducoes.has(p.sigla)) continue
      const [l] = await executar<L>(`SELECT EXISTS (SELECT 1 FROM ${p.esquema}.passage WHERE ${LIVRO_EM_CAPITULOS}) AS tem`)
      if (n(l?.tem)) saida.add(p.sigla)
    }
    return saida
  })()
  const entrada = { motor, pedido }
  livrosEmCapitulosGuardado = entrada
  pedido.catch(() => {
    if (livrosEmCapitulosGuardado === entrada) livrosEmCapitulosGuardado = null
  })
  return pedido
}

// ---------------------------------------------------------------------------
// O livro em parágrafos (etapa 4: o GGG e a tradução inglesa, o GGIG; pacote 11)
// ---------------------------------------------------------------------------

/** O esquema tem a tabela? (`correcao_de_leitura` falta num pacote 5–10.) Uma vez por pacote aberto (`doEsquema`). */
export function temTabela(esq: string, nome: string): Promise<boolean> {
  return doEsquema(`tabela|${esq}|${nome}`, async () => {
    const [l] = await executar<L>(`SELECT count(*) AS n FROM ${esq}.sqlite_master WHERE type = 'table' AND name = $nome`, { $nome: nome })
    return !!n(l?.n)
  })
}

/** A tabela do esquema tem a coluna? Uma vez por pacote aberto (`doEsquema`). */
export function temColuna(esq: string, tabela: string, coluna: string): Promise<boolean> {
  return doEsquema(`coluna|${esq}|${tabela}|${coluna}`, async () => {
    const [l] = await executar<L>('SELECT count(*) AS n FROM pragma_table_info($tabela, $esq) WHERE name = $coluna', { $tabela: tabela, $esq: esq, $coluna: coluna })
    return !!n(l?.n)
  })
}
