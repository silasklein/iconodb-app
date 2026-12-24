/**
 * As consultas do app. É o único lugar com SQL de leitura (além da busca, Tarefa 6);
 * as telas chamam estas funções e recebem objetos de src/banco/tipos.ts.
 *
 * comum.sqlite é `main`; cada publicação do pacote é um esquema `pub_<SIGLA>`. As
 * tabelas de publicação são lidas por UNION ALL sobre todos os esquemas abertos.
 * Os deslocamentos de texto ficam em code points (ver tipos.ts).
 */
import { ESQUEMA_DA_CSSL, LIVRO_EM_CAPITULOS } from './arquivos'
import type { CodigoDePeriodo } from '../objetos-skc/numeracao'
import { periodoDoNumero, somar, type PorPeriodo } from '../sitios/periodos'
import { classeDaCssl, classeDaSerie, classeDoCodigo, type Classe } from './classes'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas, type Parametro, type PublicacaoAberta } from './cliente'
import { LINGUA_PADRAO, linguaDaObra, linguaDoId, normalizarLingua } from './linguas'
import { chaveDaFonte, formatarReferencias, type ReferenciaDeFonte } from './referencias'
import { PUBLICACOES_SKC, rotuloDoLivro } from '../leitura/rotulos'
import { desenhoMaiorPrimeiro } from '../item/desenhoMaior'
import { tradicaoValida } from '../sitios/modelo'
import { rotuloDaSubcolecao, tituloDoGrupo } from '../ui/tituloDoGrupo'
import type { GrafiaDoPacote, ParSugerido } from '../sitios/resolucao'
import { capitulosDeTexto, type TextoDoGrupo } from './capitulosDeTexto'
import { maisCerta, motivosPrincipais } from './certeza'
import { ancorasNoTexto } from './marcas'
import { dentroDe, numeroELetra, semRepetir, type PecaDoIntervalo } from '../item/intervalos'
import { correcoesEmUtf16, dividirEmFrases, fraseDoTrechoQueCita, numeroDoParagrafo } from './paragrafos'
import {
  NIVEIS,
  type AbbildungDoGrupo,
  type CampoDoCatalogo,
  type Certeza,
  type CorrecaoDeLeitura,
  type Contagens,
  type ContextoDeNavegacao,
  type Datacao,
  type DatacaoCssl,
  type Grupo,
  type GrupoDetalhe,
  type Hipotese,
  type HipotesesPorNivel,
  type Imagem,
  type IntervaloDeParagrafos,
  type ItemDaFonte,
  type ItemDetalhe,
  type Leitura,
  type LivroNaBibliografia,
  type Medida,
  type Modalidade,
  type NoLivro,
  type ModoDeExibicao,
  type Numero,
  type ObjetoResumo,
  type Obra,
  type ObraResumo,
  type ParagrafoDetalhe,
  type ParagrafoQueCita,
  type Paralelo,
  type ReferenciaBibliografica,
  type Regiao,
  type Remissao,
  type Sitio,
  type SitioDoItem,
  type SitioResumo,
  type SubcolecaoResumo,
  type Termo,
  type TextoDaIntroducao,
  type TrechoDaFonte,
  type TrechoDoParagrafo,
  type Verbete,
  type NomePessoalDoVerbete,
  type VerbeteDaLista,
  type VerbeteResumo,
  type Vizinhos,
  type FacetaDoGlossario,
  type LugarNoTesauro,
  type OrigemDaFaceta,
  type RelacaoComPai,
  type TermoComObjetos,
} from './tipos'

export * from './tipos'

type Params = Record<string, Parametro>
type L = Record<string, unknown>

// ---------------------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------------------

const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
const b = (v: unknown): boolean => v === 1 || v === true
const ids = (lista: readonly string[]) => JSON.stringify(lista)
const EM_IDS = '(SELECT value FROM json_each($ids))'

function json<T>(texto: unknown, padrao: T): T {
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
function doEsquema(chave: string, perguntar: () => Promise<boolean>): Promise<boolean> {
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
function porPublicacao(pubs: readonly PublicacaoAberta[], montar: (esq: string, sigla: string) => string): string | null {
  if (pubs.length === 0) return null
  return pubs.map((p) => montar(p.esquema, p.sigla)).join('\nUNION ALL\n')
}

async function linhasPorPublicacao(montar: (esq: string, sigla: string) => string, parametros: Params = {}): Promise<L[]> {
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
async function comApelidos(linhas: L[]): Promise<L[]> {
  if (linhas.length === 0) return linhas
  const [apelidos, emCapitulos] = await Promise.all([apelidosDosItens(linhas.map((l) => s(l.id)!)), livrosEmCapitulos()])
  for (const l of linhas) {
    const a = apelidos.get(s(l.id)!)
    if (a) l.apelidos = a
    if (emCapitulos.has(s(l.publication) ?? '')) l.emCapitulos = true
  }
  return linhas
}

/**
 * A referência de um item na fonte: obra e volume ("TESTE I"), número, sufixo e se é figura da introdução. O item com apelido
 * (a Nunn; a linha passou por `comApelidos`) leva também o rótulo como o livro imprime: «Nunn Gl. 12», «Nunn Tf. 9,1».
 */
function referenciaDe(l: L): ReferenciaDeFonte {
  const obra = `${s(l.publication) ?? ''} ${s(l.volume) ?? ''}`.trim()
  // a Abb. do livro em capítulos não tem apelido: «Nunn Abb. 1», como o livro a imprime
  // só o livro em capítulos (revisão da Tarefa 24a, M4): um apelido noutro livro não troca o rótulo da decisão 39
  const apelido =
    l.emCapitulos !== true
      ? null
      : (apelidoDoRotulo(l.kind, l.apelidos as string[] | undefined) ?? (l.kind === 'intro_figure' ? `Abb. ${n(l.number) ?? 0}${s(l.suffix) ?? ''}` : null))
  const rotulo = apelido ? `${`${rotuloDoLivro(s(l.publication) ?? '')} ${s(l.volume) ?? ''}`.trim()} ${apelido}` : null
  return { obra, numero: n(l.number) ?? 0, sufixo: s(l.suffix) ?? '', abb: l.kind === 'intro_figure', ...(rotulo ? { rotulo } : {}) }
}

/** "TESTE I: 60", "TESTE I: 95a" ou "TESTE I: Abb. 1" (decisão 39: o formato de `formatarReferencias`). */
function origemDe(l: L): string {
  return formatarReferencias([referenciaDe(l)])
}

/** O rótulo de cada item na fonte («IPIAO II: 442», «Nunn Tf. 9,1»), em qualquer publicação aberta. */
export async function origensDosItens(itens: readonly string[]): Promise<Map<string, string>> {
  if (itens.length === 0) return new Map()
  const linhas = await comApelidos(await linhasPorPublicacao(SQL_ITEM, { $ids: ids(itens) }))
  return new Map(linhas.map((l) => [s(l.id)!, origemDe(l)]))
}

/** Tipo curto: a primeira frase do campo 5, sem o ponto final. */
function tipoCurto(texto: string | null): string | null {
  if (!texto) return null
  const primeira = texto.split(/(?<=\.)\s+/)[0] ?? texto
  return primeira.replace(/\.$/, '').trim() || null
}

/**
 * O nome das peças dos catálogos de modelos (`object_title`, plano 4 de 23/12/2026): a classe do livro se repete em dezenas de
 * peças («Modelos de naos, Tipo 5…»), e o título diz o que a peça é e de onde vem. Vazio num pacote sem a tabela.
 */
async function titulosDasPecas(numeros: readonly string[]): Promise<Map<string, string>> {
  if (numeros.length === 0 || !(await tabelaDoComum('object_title'))) return new Map()
  const linhas = await executar<L>(`SELECT object_id, pt FROM main.object_title WHERE object_id IN ${EM_IDS}`, { $ids: ids(numeros) })
  return new Map(linhas.map((l) => [s(l.object_id)!, s(l.pt)!]))
}

/** Ordem das fontes: publicação na ordem de `publicacoesAbertas()` (catálogos, livros em parágrafos, traduções), catálogo antes das figuras, número, sufixo. */
async function comparadorDeFonte(): Promise<(a: L, b: L) => number> {
  const ordemPub = new Map((await publicacoesAbertas()).map((p, i) => [p.sigla, i]))
  return (x, y) =>
    (ordemPub.get(s(x.publication) ?? '') ?? 99) - (ordemPub.get(s(y.publication) ?? '') ?? 99) ||
    (x.kind === y.kind ? 0 : x.kind === 'catalog' ? -1 : 1) ||
    (n(x.number) ?? 0) - (n(y.number) ?? 0) ||
    (s(x.suffix) ?? '').localeCompare(s(y.suffix) ?? '')
}

function imagemDe(l: L): Imagem {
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
    creditoPt: s(l.credit_pt),
    rotacao: n(l.rotation),
  }
}

/** A miniatura (caminho no pacote) de uma imagem dos livros, pelo id; null se nenhum livro aberto a tem (a capa da ordem escolhida). */
export async function miniaturaDaImagemDoLivro(id: string): Promise<string | null> {
  const [l] = await linhasPorPublicacao((esq) => `SELECT thumb_path FROM ${esq}.image WHERE id = $id`, { $id: id })
  return l ? s(l.thumb_path) : null
}

/** Item → número do objeto (o próprio id quando o item ainda não tem número). */
export async function numerosDosItens(itens: readonly string[]): Promise<Map<string, Numero>> {
  const mapa = new Map<string, Numero>(itens.map((i) => [i, i]))
  if (itens.length === 0) return mapa
  const linhas = await executar<L>(`SELECT item_id, object_id FROM main.object_member WHERE item_id IN ${EM_IDS}`, { $ids: ids(itens) })
  for (const l of linhas) mapa.set(s(l.item_id)!, s(l.object_id)!)
  // as peças só da CSSL: o número da ligação do item `CSSL-<uuid>`
  const daCssl = itens.filter((i) => i.startsWith(PREFIXO_DO_ITEM_DA_CSSL))
  if (daCssl.length > 0 && (await temTabelaDaCssl('cssl_ligacao'))) {
    const ls = await executar<L>(`SELECT item_id, objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS} AND objeto IS NOT NULL`, { $ids: ids(daCssl) })
    for (const l of ls) mapa.set(s(l.item_id)!, s(l.objeto)!)
  }
  return mapa
}

/**
 * As peças de um intervalo de que só se conhecem as pontas (a CSSL cita «Schroer 2008: Nr. 275–276», e o banco liga cada número à
 * sua peça): a publicação em que as duas têm esses números, e as peças dela entre um e outro, na ordem do livro. No Corpus,
 * os registros do mesmo sítio («Azor No. 6–8»). Sem publicação comum, só as pontas.
 */
export async function pecasEntre(de: PecaDoIntervalo, ate: PecaDoIntervalo): Promise<PecaDoIntervalo[]> {
  const pontas = de.objeto === ate.objeto ? [de] : [de, ate]
  const numero = (r: string) => numeroELetra(/(\d+\s*[a-z]?)\D*$/iu.exec(r)?.[1]?.replace(/\s/g, '') ?? '')
  const a = numero(de.rotulo)
  const b = numero(ate.rotulo)
  if (!a || !b || b[0] < a[0] || b[0] - a[0] > 500) return pontas
  const membros = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids([de.objeto, ate.objeto]) })
  const doDe = new Set(membros.filter((l) => l.object_id === de.objeto).map((l) => s(l.item_id)!))
  const doAte = new Set(membros.filter((l) => l.object_id === ate.objeto).map((l) => s(l.item_id)!))
  for (const p of await publicacoesAbertas()) {
    const ls = await executar<L>(`SELECT id, number, suffix FROM ${p.esquema}.item WHERE kind != 'intro_figure' AND number BETWEEN $a AND $b ORDER BY number, suffix, id`, { $a: a[0], $b: b[0] })
    const x = (l: L): [number, string] => [n(l.number)!, s(l.suffix) ?? '']
    const eAPonta = (l: L, itens: ReadonlySet<string>, p: readonly [number, string]) => itens.has(s(l.id)!) && x(l)[0] === p[0]
    if (!ls.some((l) => eAPonta(l, doDe, a)) || !ls.some((l) => eAPonta(l, doAte, b))) continue
    const dentro = ls.filter((l) => dentroDe(x(l), a, b))
    const objetos = await numerosDosItens(dentro.map((l) => s(l.id)!))
    return semRepetir(dentro.map((l) => ({ objeto: objetos.get(s(l.id)!)!, rotulo: `${x(l)[0]}${x(l)[1]}` })))
  }
  if (await temTabelaDaCssl('cssl_registro')) {
    const pares = await executar<L>(
      `SELECT DISTINCT r.identificador, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid WHERE g.objeto IN ${EM_IDS}`,
      { $ids: ids([de.objeto, ate.objeto]) },
    )
    const nome = (l: L) => /^(.*?)\s*(\d+)([a-z]?)$/iu.exec(s(l.identificador) ?? '')
    const sitios = pares.filter((l) => l.objeto === de.objeto && Number(nome(l)?.[2]) === a[0]).map((l) => nome(l)![1]!)
    const sitio = pares.find((l) => l.objeto === ate.objeto && Number(nome(l)?.[2]) === b[0] && sitios.includes(nome(l)![1]!))
    if (sitio) {
      const prefixo = nome(sitio)![1]!
      const nomes = Array.from({ length: b[0] - a[0] + 1 }, (_, i) => `${prefixo} ${a[0] + i}`)
      const ls = await executar<L>(
        `SELECT r.identificador, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_registro r JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid WHERE r.identificador IN ${EM_IDS} AND g.objeto IS NOT NULL`,
        { $ids: ids(nomes) },
      )
      const objeto = new Map(ls.map((l) => [s(l.identificador)!, s(l.objeto)!]))
      const achadas = semRepetir(nomes.flatMap((x) => (objeto.has(x) ? [{ objeto: objeto.get(x)!, rotulo: x }] : [])))
      if (achadas.length > 1) return achadas
    }
  }
  return pontas
}

const SQL_ITEM = (esq: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume
  FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  WHERE i.id IN ${EM_IDS}`

const SQL_RESUMO = (esq: string, sigla: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume,
    coalesce(r.texto, cf.literal) AS campo5,
    -- o achado primário numa subconsulta só (revisão da Tarefa 23, M4): o nome do sítio, o id e, quando veio do texto, o trecho,
    -- o locator e a publicação; antes eram três cópias da mesma subconsulta, que podiam divergir. Por último, o localizador da
    -- afirmação («<item>#3»: a linha do achado da entrada do livro em capítulos; Tarefa 25a da Nunn)
    (SELECT json_array(coalesce(g.pt, st.literal_name), '${sigla}-' || st.id, a.reason, a.passage_id, pa.locator, coalesce(a.publication, '${sigla}'), a.locator)
       FROM ${esq}.assertion a
       JOIN ${esq}.site st ON st.id = a.site_id
       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
       LEFT JOIN ${esq}.passage pa ON pa.id = a.passage_id
     WHERE a.subject_type = 'item' AND a.subject_id = i.id AND a.field = 'findspot'
     ORDER BY a.is_primary DESC, a.id LIMIT 1) AS achado,
    im.thumb_path, im.display_mode
  FROM ${esq}.item i
  LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = i.id || '#5'
  LEFT JOIN ${esq}.catalog_field cf ON cf.item_id = i.id AND cf.category = 5
  LEFT JOIN ${esq}.image im ON im.id = (SELECT id FROM ${esq}.image WHERE item_id = i.id ORDER BY ordinal LIMIT 1)
  WHERE i.id IN ${EM_IDS}`

/**
 * O resumo cuja miniatura é de um item do GGG ou do GGIG e cujo objeto tem imagem na CSSL passa a mostrar a primeira imagem
 * da CSSL (o desenho, na ordem dela), como a página da peça (src/cssl/ordem.ts). Sem a CSSL no pacote, nada muda.
 */
async function miniaturaDaCsslNoLugarDoGgg(resumos: ObjetoResumo[], linhas: readonly L[]): Promise<void> {
  const publicacao = new Map(linhas.map((l) => [s(l.id)!, s(l.publication)]))
  const doGgg = resumos.filter((r) => /^GGI?G$/.test(publicacao.get(r.itemId) ?? ''))
  if (doGgg.length === 0) return
  const [anexado] = await executar<L>(`SELECT count(*) AS n FROM pragma_database_list WHERE name = '${ESQUEMA_DA_CSSL}'`)
  if (!n(anexado?.n)) return
  const [tabela] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_imagem'`)
  if (!n(tabela?.n)) return
  const linhasDaCssl = await executar<L>(
    `SELECT g.objeto AS objeto,
            (SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = g.uuid ORDER BY ordinal LIMIT 1) AS miniatura,
            (SELECT display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = g.uuid ORDER BY ordinal LIMIT 1) AS modo
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g
      WHERE g.objeto IN ${EM_IDS}
      ORDER BY g.objeto, g.uuid`,
    { $ids: ids(doGgg.map((r) => r.numero)) },
  )
  const primeira = new Map<string, { miniatura: string; modo: ModoDeExibicao | null }>()
  for (const l of linhasDaCssl) {
    const objeto = s(l.objeto)
    const miniatura = s(l.miniatura)
    if (objeto && miniatura && !primeira.has(objeto)) primeira.set(objeto, { miniatura, modo: s(l.modo) as ModoDeExibicao | null })
  }
  for (const r of doGgg) {
    const c = primeira.get(r.numero)
    if (c) {
      r.miniatura = c.miniatura
      r.display_mode = c.modo
    }
  }
}

/**
 * A peça que o usuário leu numa publicação dele mostra, nos cartões, o desenho a traço do artigo, como a página da peça (regra
 * dele de 23/12/2026; src/cssl/ordem.ts). Sem as publicações no pacote, ou sem desenho, nada muda.
 */
async function miniaturaDasMinhasPublicacoes(resumos: ObjetoResumo[]): Promise<void> {
  const pub = resumos.length > 0 ? (await publicacoesAbertas()).find((p) => p.sigla === PUBLICACOES_SKC) : undefined
  if (!pub) return
  const linhas = await executar<L>(
    `SELECT om.object_id AS objeto, im.thumb_path AS miniatura FROM main.object_member om
       JOIN ${pub.esquema}.image im ON im.item_id = om.item_id AND im.ordinal = 1 AND im.display_mode = 'traco'
      WHERE om.publication = $sigla AND om.object_id IN ${EM_IDS} ORDER BY om.item_id`,
    { $sigla: PUBLICACOES_SKC, $ids: ids(resumos.map((r) => r.numero)) },
  )
  const desenho = new Map([...linhas].reverse().map((l) => [s(l.objeto)!, s(l.miniatura)!]))
  for (const r of resumos) {
    const m = desenho.get(r.numero)
    if (m) {
      r.miniatura = m
      r.display_mode = 'traco'
    }
  }
}

/** O item de uma peça que só está na CSSL: `CSSL-<uuid>` (o registro). */
export const PREFIXO_DO_ITEM_DA_CSSL = 'CSSL-'
/** O id do grupo de um sítio da CSSL nas Coleções: `CSSL-SITIO-<uuid do sítio>`. */
export const PREFIXO_DO_GRUPO_DA_CSSL = 'CSSL-SITIO-'
/** O sítio da CSSL na tela Sítios e no mapa: `CSSL-<número do registro de sítios>` (a tabela `cssl_sitio`). */
export const PREFIXO_DO_SITIO_DA_CSSL = 'CSSL-'
const RE_SITIO_DA_CSSL = /^CSSL-(\d+)$/

interface SitioDaCssl {
  resumo: SitioResumo
  uuid: string
  fonte: string | null
  /** O mesmo sítio num livro do pacote (`IPIAO-<n>`…), aonde o app o leva como uma mescla do pacote; null se só a CSSL o tem. */
  alvo: string | null
}

/** Os sítios da CSSL (`cssl_sitio`), com a contagem das peças só da CSSL de cada um. [] sem a tabela. */
async function sitiosDaCssl(): Promise<SitioDaCssl[]> {
  if (!(await temTabelaDaCssl('cssl_sitio'))) return []
  const linhas = await executar<L>(
    `SELECT st.numero, st.uuid, st.nome, st.lat, st.lon, st.fonte, st.alvo, coalesce(ac.objetos, 0) AS objetos
       FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st LEFT JOIN (
         SELECT r.sitio_uuid AS sitio_uuid, count(DISTINCT g.objeto) AS objetos
           FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
          WHERE g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL GROUP BY r.sitio_uuid) ac ON ac.sitio_uuid = st.uuid`,
  )
  return linhas.map((l) => ({
    resumo: {
      id: `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`,
      nome: nomeDeSitioParaExibir(s(l.nome)!),
      literal: s(l.nome)!,
      glId: null,
      lat: n(l.lat),
      lon: n(l.lon),
      regiao: null,
      objetos: n(l.objetos) ?? 0,
    },
    uuid: s(l.uuid)!,
    fonte: s(l.fonte),
    alvo: s(l.alvo),
  }))
}

/** A introdução do sítio num catálogo (CSAPI I–V, CSAJ, CSSL VI): a tabela `sitio_introducao` do `cssl.sqlite`. */
export type IntroducaoDoSitio = {
  /** O número do registro de sítios (o mesmo dos ids `IPIAO-<n>`, `CSSL-<n>`…). */
  numero: number
  livro: string
  pagina: number | null
  /** O nome do sítio como o livro o imprime. */
  nome: string
  /** A língua do original: `de` (CSAPI, CSAJ), `en` (CSSL VI) ou outra que o registro diga (normalizada; src/banco/linguas.ts). */
  lingua: string
  original: string
  textoPt: string | null
}

const RE_NUMERO_DO_SITIO = /^(?:IPIAO|GGG|GGIG|NUNN|CSSL)-(\d+)$/

/** As introduções dos sítios `ids` (o sítio e os mesclados nele), uma por número, na ordem dos ids. [] sem a tabela. */
export async function introducoesDosSitios(ids: readonly string[]): Promise<IntroducaoDoSitio[]> {
  const numeros = [...new Set(ids.map((id) => RE_NUMERO_DO_SITIO.exec(id)?.[1]).filter((x): x is string => !!x).map(Number))]
  if (numeros.length === 0 || !(await temTabelaDaCssl('sitio_introducao'))) return []
  const linhas = await executar<L>(
    `SELECT numero, livro, pagina, nome, lingua, original, texto_pt FROM ${ESQUEMA_DA_CSSL}.sitio_introducao
      WHERE numero IN (${numeros.map((_, i) => `$n${i}`).join(',')})`,
    Object.fromEntries(numeros.map((x, i) => [`$n${i}`, x])),
  )
  const porNumero = new Map(linhas.map((l) => [n(l.numero)!, l]))
  return numeros
    .filter((x) => porNumero.has(x))
    .map((x) => {
      const l = porNumero.get(x)!
      return {
        numero: x,
        livro: s(l.livro)!,
        pagina: n(l.pagina),
        nome: s(l.nome)!,
        lingua: normalizarLingua(l.lingua),
        original: s(l.original)!,
        textoPt: s(l.texto_pt),
      }
    })
}

/** As peças só da CSSL dos sítios da CSSL pedidos: {id do sítio: itens `CSSL-<uuid>`}. */
async function itensDosSitiosDaCssl(ids: readonly string[]): Promise<Map<string, string[]>> {
  const pedidos = ids.filter((id) => RE_SITIO_DA_CSSL.test(id))
  const saida = new Map<string, string[]>()
  if (pedidos.length === 0 || !(await temTabelaDaCssl('cssl_sitio'))) return saida
  const linhas = await executar<L>(
    `SELECT st.numero, g.item_id, r.identificador FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st
       JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.sitio_uuid = st.uuid
       JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL
      WHERE st.numero IN ${EM_IDS} ORDER BY r.identificador`,
    { $ids: JSON.stringify(pedidos.map((id) => Number(RE_SITIO_DA_CSSL.exec(id)![1]))) },
  )
  for (const l of linhas) {
    const id = `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`
    saida.set(id, [...(saida.get(id) ?? []), s(l.item_id)!])
  }
  return saida
}

/**
 * As hipóteses iconográficas do registro, na ordem do texto, de onde sai o motivo da peça só da CSSL (O-6, B-4; 04/12/2026): o
 * termo em português e a certeza de cada uma. Quem escolhe é `motivosPrincipais` (22/12/2026): nunca uma questionada.
 */
const SQL_MOTIVOS_DA_CSSL = `(SELECT json_group_array(json_array(coalesce(ge.pt, ge.de), h.modality) ORDER BY coalesce(h.quote_start, 1e9), h.id, ht.ordinal)
     FROM ${ESQUEMA_DA_CSSL}.hypothesis h
     JOIN ${ESQUEMA_DA_CSSL}.hypothesis_term ht ON ht.hypothesis_id = h.id JOIN main.glossary_entry ge ON ge.id = ht.glossary_id
    WHERE h.uuid = r.uuid AND h.level = 'iconographic' AND h.modality <> 'questioned')`

const SQL_RESUMO_DA_CSSL = (onde: string, comSitios: boolean, comMotivo = false) => `
  SELECT g.item_id AS item_id, g.objeto AS numero, r.identificador AS identificador, r.sitio AS sitio, r.objeto AS objeto,
         ${comSitios ? `(SELECT st.numero FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st WHERE st.uuid = r.sitio_uuid)` : 'NULL'} AS sitio_numero,
         ${comMotivo ? SQL_MOTIVOS_DA_CSSL : 'NULL'} AS motivos,
         (SELECT texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = r.uuid AND t.campo = 'objeto') AS objeto_pt,
         (SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS miniatura,
         (SELECT display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS modo
    FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
   WHERE g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL AND ${onde}`

const motivosDaCssl = (l: L): Pick<ObjetoResumo, 'motivos'> => {
  const motivos = motivosPrincipais(json<[string | null, Modalidade | null][]>(l.motivos, []).map(([texto, certeza]) => ({ texto, certeza })))
  return motivos.length > 0 ? { motivos } : {}
}

const resumoDaCssl = (l: L): ObjetoResumo => ({
  numero: s(l.numero)!,
  itemId: s(l.item_id)!,
  origem: `CSSL ${s(l.identificador)}`,
  tipo: primeiraFrase(s(l.objeto_pt) ?? s(l.objeto)),
  sitio: s(l.sitio),
  // O sítio do cadastro (auditoria de UI de 04/12/2026, N-1): `CSSL-<n>`, que as telas resolvem como os do livro (o nome de agora
  // e o destino da mescla do pacote, `cssl_sitio.alvo`). Sem a tabela de sítios (pacote antigo), sem id.
  sitioId: n(l.sitio_numero) !== null ? `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.sitio_numero)}` : null,
  ...motivosDaCssl(l),
  miniatura: s(l.miniatura),
  display_mode: s(l.modo) as ModoDeExibicao | null,
})

/** Os resumos das peças só da CSSL destes itens `CSSL-<uuid>` (na ordem dada). [] sem a CSSL no pacote. */
async function resumosDaCssl(itens: readonly string[]): Promise<ObjetoResumo[]> {
  if (itens.length === 0 || !(await temTabelaDaCssl('cssl_ligacao'))) return []
  const linhas = await executar<L>(SQL_RESUMO_DA_CSSL(`g.item_id IN ${EM_IDS}`, await temTabelaDaCssl('cssl_sitio'), await temHipotesesDaCssl()), { $ids: ids(itens) })
  const porItem = new Map(linhas.map((l) => [s(l.item_id)!, resumoDaCssl(l)]))
  return itens.flatMap((id) => (porItem.has(id) ? [porItem.get(id)!] : []))
}

/**
 * Os sítios da CSSL como grupos das Coleções (CSSL inteira; decisão 2 do usuário de 30/11/2026): um grupo por sítio com
 * peças só da CSSL, em ordem alfabética, com a contagem e a capa (a primeira miniatura).
 */
async function gruposDaCssl(): Promise<Grupo[]> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return []
  // duas leituras inteiras (sem subconsulta por linha) e a junção aqui
  const [registros, imagens] = await Promise.all([
    executar<L>(
      `SELECT r.uuid AS uuid, r.sitio_uuid AS sitio_uuid, r.sitio AS sitio, r.identificador AS identificador, g.objeto AS objeto
         FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
        WHERE g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL`,
    ),
    executar<L>(`SELECT uuid, ordinal, thumb_path, display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem`),
  ])
  const imagensDe = new Map<string, L[]>()
  for (const i of imagens) imagensDe.set(s(i.uuid)!, [...(imagensDe.get(s(i.uuid)!) ?? []), i])
  const porSitio = new Map<string, { nome: string; objetos: Set<string>; imagens: number; capa: { chave: string; l: L; objeto: string } | null }>()
  for (const r of registros) {
    const id = s(r.sitio_uuid)!
    const x = porSitio.get(id) ?? { nome: s(r.sitio)!, objetos: new Set<string>(), imagens: 0, capa: null }
    x.objetos.add(s(r.objeto)!)
    const doRegistro = (imagensDe.get(s(r.uuid)!) ?? []).sort((a, b) => (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0))
    x.imagens += doRegistro.length
    const chave = s(r.identificador)!
    if (doRegistro.length > 0 && (!x.capa || chave.localeCompare(x.capa.chave) < 0)) x.capa = { chave, l: doRegistro[0]!, objeto: s(r.objeto)! }
    porSitio.set(id, x)
  }
  const ordenado = [...porSitio].sort(([, a], [, b]) => chaveDoSitio(a.nome).localeCompare(chaveDoSitio(b.nome), 'pt'))
  return ordenado.map(([id, x], i) => ({
    id: `${PREFIXO_DO_GRUPO_DA_CSSL}${id}`,
    publicacao: 'CSSL',
    volume: '',
    ordinal: i + 1,
    titulo: x.nome,
    tituloDe: x.nome,
    periodo: 'Sítios',
    caminho: ['CSSL', x.nome],
    introducaoId: null,
    objetos: x.objetos.size,
    imagens: x.imagens,
    hipoteses: 0,
    capa: x.capa ? { miniatura: s(x.capa.l.thumb_path)!, display_mode: s(x.capa.l.display_mode) as ModoDeExibicao | null, peca: true, item: x.capa.objeto } : null,
    paiId: null,
    numero: null,
    subcolecoes: 0,
    paragrafos: null,
  }))
}

/** Os grupos da CSSL, uma leitura por pacote aberto (a leitura um a um pede os vizinhos a cada peça). */
let csslGuardada: { geracao: number; pedido: Promise<Grupo[]> } | null = null
aoReabrir(() => {
  csslGuardada = null
})
function gruposDaCsslGuardados(): Promise<Grupo[]> {
  if (csslGuardada?.geracao === geracaoDoBanco()) return csslGuardada.pedido
  const entrada = { geracao: geracaoDoBanco(), pedido: gruposDaCssl() }
  csslGuardada = entrada
  entrada.pedido.catch(() => {
    if (csslGuardada === entrada) csslGuardada = null
  })
  return entrada.pedido
}

/** Uma peça no começo ou no fim do sítio vizinho da CSSL, para a leitura seguir de um sítio ao outro. */
export interface PecaDoSitioVizinho {
  grupoId: string
  titulo: string
  numero: Numero
}

/**
 * A leitura da CSSL uma peça por vez, como um livro em capítulos consecutivos (pedido do usuário, 18/12/2026): o sítio
 * anterior (a última peça dele) e o seguinte (a primeira), na ordem das Coleções. null fora da CSSL.
 */
export async function sitiosVizinhosDaCssl(grupoId: string): Promise<{ anterior: PecaDoSitioVizinho | null; proximo: PecaDoSitioVizinho | null } | null> {
  if (!grupoId.startsWith(PREFIXO_DO_GRUPO_DA_CSSL)) return null
  const todos = await gruposDaCsslGuardados()
  const i = todos.findIndex((g) => g.id === grupoId)
  if (i < 0) return null
  const ponta = async (g: Grupo | undefined, fim: boolean): Promise<PecaDoSitioVizinho | null> => {
    if (!g) return null
    const lista = await numerosEmOrdem(await itensDoGrupoDaCssl(g.id))
    const numero = fim ? lista.at(-1) : lista[0]
    return numero ? { grupoId: g.id, titulo: g.titulo, numero } : null
  }
  const [anterior, proximo] = await Promise.all([ponta(todos[i - 1], true), ponta(todos[i + 1], false)])
  return { anterior, proximo }
}

/** A primeira peça da CSSL (o primeiro sítio), para «Ler o catálogo». null sem a CSSL. */
export async function primeiraPecaDaCssl(): Promise<PecaDoSitioVizinho | null> {
  const [g] = await gruposDaCsslGuardados()
  if (!g) return null
  const [numero] = await numerosEmOrdem(await itensDoGrupoDaCssl(g.id))
  return numero ? { grupoId: g.id, titulo: g.titulo, numero } : null
}

/** A ordem dos sítios: sem «Tell», «Tel», «Tall», «Khirbet»… e sem o artigo «el-»/«al-»/«ʿ» do começo («Tell el-ʿAjjul» → «Ajjul»). */
export function chaveDoSitio(nome: string): string {
  return nome
    .replace(/^(Tell|Tel|Tall|Khirbet|Khirbat|Ḥorvat|Horvat|Jabal|Wadi)\s+/i, '')
    .replace(/^(el-|al-|ar-|as-|aṣ-|ad-|adh-|an-|ash-|at-|az-|er-|es-|eṣ-|en-|ed-)/i, '')
    .replace(/^[ʿʾ'’‘]/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** As peças do grupo de um sítio da CSSL: os itens `CSSL-<uuid>`, pelo identificador (ordem natural do número). */
async function itensDoGrupoDaCssl(id: string): Promise<string[]> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return []
  const linhas = await executar<L>(
    `SELECT g.item_id AS item_id, r.identificador AS identificador
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
      WHERE g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL AND r.sitio_uuid = $sitio`,
    { $sitio: id.slice(PREFIXO_DO_GRUPO_DA_CSSL.length) },
  )
  const numero = (t: string) => {
    const m = / (\d+)([a-z]*)(?: \[vacat\])?$/.exec(t)
    return m ? [Number(m[1]), m[2]!] as const : ([0, t] as const)
  }
  return linhas
    .sort((x, y) => {
      const [a, sa] = numero(s(x.identificador)!)
      const [b, sb] = numero(s(y.identificador)!)
      return a - b || sa.localeCompare(sb)
    })
    .map((l) => s(l.item_id)!)
}

/** O grupo de um sítio da CSSL (as Coleções): sem introdução nem subcoleções. */
async function grupoDaCssl(id: string): Promise<GrupoDetalhe | null> {
  const g = (await gruposDaCssl()).find((x) => x.id === id)
  if (!g) return null
  const itens = await resumosDaCssl(await itensDoGrupoDaCssl(id))
  const { subcolecoes: _s, ...resto } = g
  void _s
  return { ...resto, introducao: [], itens, subcolecoes: [], pai: null, posicao: null, anterior: null, proxima: null, paragrafosDaSecao: [] }
}

/**
 * Resumos dos objetos destes itens, um por objeto (o primeiro item de cada um).
 * `ordem: 'dada'` mantém a ordem da lista; `'fonte'` ordena pela ordem das fontes.
 */
export async function resumosDosItens(itens: readonly string[], ordem: 'dada' | 'fonte'): Promise<ObjetoResumo[]> {
  if (itens.length === 0) return []
  // as peças só da CSSL (item `CSSL-<uuid>`, CSSL inteira): o resumo vem do registro
  if (itens.some((id) => id.startsWith(PREFIXO_DO_ITEM_DA_CSSL))) {
    const daCssl = new Map((await resumosDaCssl(itens.filter((id) => id.startsWith(PREFIXO_DO_ITEM_DA_CSSL)))).map((r) => [r.itemId, r]))
    const doLivro = await resumosDosItens(itens.filter((id) => !id.startsWith(PREFIXO_DO_ITEM_DA_CSSL)), ordem)
    if (ordem === 'fonte') return [...doLivro, ...daCssl.values()]
    const porItem = new Map(doLivro.map((r) => [r.itemId, r]))
    const vistos = new Set<string>()
    return itens.flatMap((id) => {
      const r = daCssl.get(id) ?? porItem.get(id)
      if (!r || vistos.has(r.numero)) return []
      vistos.add(r.numero)
      return [r]
    })
  }
  const linhas = await comApelidos(await linhasPorPublicacao(SQL_RESUMO, { $ids: ids(itens) }))
  if (ordem === 'dada') {
    const posicao = new Map(itens.map((id, i) => [id, i]))
    linhas.sort((x, y) => posicao.get(s(x.id)!)! - posicao.get(s(y.id)!)!)
  } else {
    linhas.sort(await comparadorDeFonte())
  }
  const [numeros, emCapitulos] = await Promise.all([numerosDosItens(linhas.map((l) => s(l.id)!)), livrosEmCapitulos()])
  const titulos = await titulosDasPecas([...new Set(numeros.values())])
  const vistos = new Set<string>()
  const resumos: ObjetoResumo[] = []
  /** O índice do resumo cujo achado «do texto» é de um livro em capítulos → o localizador da afirmação. */
  const noCapitulo = new Map<number, string | null>()
  for (const l of linhas) {
    const numero = numeros.get(s(l.id)!)!
    if (vistos.has(numero)) continue
    vistos.add(numero)
    // [nome, id do sítio, reason, trecho, locator, publicação, localizador da afirmação] do achado primário; null sem achado
    const achado = json<[unknown, unknown, unknown, unknown, unknown, unknown, unknown] | null>(l.achado, null)
    const doTexto = Array.isArray(achado) && achado[2] === 'do_texto' ? achado : null
    resumos.push({
      numero,
      itemId: s(l.id)!,
      origem: origemDe(l),
      tipo: titulos.get(numero) ?? tipoCurto(s(l.campo5)),
      ...(titulos.has(numero) ? { nomeada: true as const } : {}),
      sitio: Array.isArray(achado) ? s(achado[0]) : null,
      sitioId: Array.isArray(achado) ? s(achado[1]) : null,
      miniatura: s(l.thumb_path),
      display_mode: s(l.display_mode) as ModoDeExibicao | null,
      ...(l.kind === 'figura' && !s(l.campo5) ? { figura: origemDe(l) } : {}),
      // o selo que o livro em capítulos descreve só em texto (tela 2 da Nunn): «sem figura no livro» no lugar da miniatura
      ...(l.kind === 'catalog' && !s(l.thumb_path) && emCapitulos.has(s(l.publication)!) ? { semFigura: true as const } : {}),
      ...(doTexto
        ? {
            achadoDoTexto: {
              sigla: s(doTexto[5]) ?? s(l.publication)!,
              trechoId: s(doTexto[3]),
              paragrafo: numeroDoParagrafo(s(doTexto[4])),
              // o livro em capítulos (sem §§; Tarefa 25b): o tirado do crédito fala do texto do capítulo
              ...(emCapitulos.has(s(doTexto[5]) ?? s(l.publication)!) ? { emCapitulos: true as const } : {}),
            },
          }
        : {}),
    })
    if (doTexto && emCapitulos.has(s(doTexto[5]) ?? s(l.publication)!)) noCapitulo.set(resumos.length - 1, s(doTexto[6]))
  }
  await sitioDeOutroMembro(resumos)
  // a miniatura do GGG cede à da CSSL (regra do usuário de 30/11/2026: as imagens da CSSL substituem as do GGG na peça)
  await miniaturaDaCsslNoLugarDoGgg(resumos, linhas)
  await miniaturaDasMinhasPublicacoes(resumos)
  // o achado «do texto» do livro em capítulos: a seção ou a entrada de onde veio (Tarefa 25a da Nunn; `lugarDoAchado`)
  if (noCapitulo.size > 0) {
    const { lugarDoAchado } = await import('./leitura')
    await Promise.all(
      [...noCapitulo].map(async ([i, localizador]) => {
        const r = resumos[i]!
        const a = r.achadoDoTexto!
        const lugar = await lugarDoAchado(a.sigla, r.itemId, a.trechoId, localizador)
        if (lugar) r.achadoDoTexto = { ...a, noCapitulo: lugar }
      }),
    )
  }
  return resumos
}

const SQL_ACHADO_DO_MEMBRO = (esq: string, sigla: string) => `
  SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume,
    (SELECT json_array(coalesce(g.pt, st.literal_name), '${sigla}-' || st.id)
       FROM ${esq}.assertion a
       JOIN ${esq}.site st ON st.id = a.site_id
       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
     WHERE a.subject_type = 'item' AND a.subject_id = i.id AND a.field = 'findspot'
     ORDER BY a.is_primary DESC, a.id LIMIT 1) AS achado
  FROM ${esq}.item i
  LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
  WHERE i.id IN ${EM_IDS}`

/**
 * O sítio do objeto quando o item do resumo não o tem e outro item do mesmo objeto tem (relato do usuário de 27/11/2026: o
 * F200318 aparecia «sem sítio» pelo GGG 236, e o IPIAO 1528 dá Ḫ. el-Kōm): o achado do primeiro outro membro, na ordem das
 * fontes. Muda os resumos no lugar; o objeto SKC e o que já tem sítio ficam como estão.
 */
async function sitioDeOutroMembro(resumos: ObjetoResumo[]): Promise<void> {
  const sem = resumos.filter((r) => !r.sitio && !r.skc)
  if (sem.length === 0) return
  const membros = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids(sem.map((r) => r.numero)) })
  const usados = new Set(sem.map((r) => r.itemId))
  const outros = membros.filter((l) => !usados.has(s(l.item_id)!))
  if (outros.length === 0) return
  const objetoDe = new Map(outros.map((l) => [s(l.item_id)!, s(l.object_id)!]))
  const linhas = await linhasPorPublicacao(SQL_ACHADO_DO_MEMBRO, { $ids: ids([...objetoDe.keys()]) })
  linhas.sort(await comparadorDeFonte())
  const achadoDe = new Map<string, [string | null, string | null]>()
  for (const l of linhas) {
    const achado = json<[unknown, unknown] | null>(l.achado, null)
    const numero = objetoDe.get(s(l.id)!)
    if (!numero || !Array.isArray(achado) || achadoDe.has(numero)) continue
    achadoDe.set(numero, [s(achado[0]), s(achado[1])])
  }
  for (const r of sem) {
    const a = achadoDe.get(r.numero)
    if (a) {
      r.sitio = a[0]
      r.sitioId = a[1]
    }
  }
}

/**
 * Os resumos dos objetos com estes números (`CA00001`), na ordem pedida, um por objeto (o do primeiro item dele).
 * O número que o pacote não tem fica de fora.
 */
export async function resumosDosObjetos(numeros: readonly string[]): Promise<ObjetoResumo[]> {
  const unicos = [...new Set(numeros)]
  if (unicos.length === 0) return []
  const membrosL = await executar<L>(`SELECT object_id, min(item_id) AS item_id FROM main.object_member WHERE object_id IN ${EM_IDS} GROUP BY object_id`, { $ids: ids(unicos) })
  const itemDe = new Map(membrosL.map((l) => [s(l.object_id)!, s(l.item_id)!]))
  // as peças só da CSSL (item `CSSL-<uuid>`)
  const faltam = unicos.filter((x) => !itemDe.has(x))
  if (faltam.length > 0 && (await temTabelaDaCssl('cssl_ligacao'))) {
    const daCssl = await executar<L>(
      `SELECT objeto, min(item_id) AS item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id LIKE 'CSSL-%' AND objeto IN ${EM_IDS} GROUP BY objeto`,
      { $ids: ids(faltam) },
    )
    for (const l of daCssl) itemDe.set(s(l.objeto)!, s(l.item_id)!)
  }
  const resumos = await resumosDosItens([...itemDe.values()], 'dada')
  const porNumero = new Map(resumos.map((r) => [r.numero, r]))
  return unicos.flatMap((numero) => porNumero.get(numero) ?? [])
}

// ---------------------------------------------------------------------------
// Hipóteses
// ---------------------------------------------------------------------------

/**
 * O item a que a hipótese pertence: o próprio alvo (`item`) ou o item do elemento (`element`
 * com `element.target_type = 'item'`). Hipóteses e elementos com `target_type = 'artifact'`
 * ainda não se ligam a item nenhum (não há tabela de artefatos no pacote): ficam fora do item,
 * dos grupos e dos objetos do verbete, e só aparecem por `hipotese(id)`.
 */
const ALVO_ITEM = `CASE WHEN h.target_type = 'element' AND e.target_type = 'item' THEN e.target_id WHEN h.target_type = 'item' THEN h.target_id END`

/**
 * Segunda passada da CSSL (03/12/2026): as hipóteses das descrições da CSSL ficam no `cssl.sqlite` com os nomes e as colunas
 * das tabelas do livro, mais `hypothesis.uuid` (o registro). O item e o número do objeto vêm do registro, pela `cssl_ligacao`
 * (o primeiro item ligado: o do livro, ou o `CSSL-<uuid>` da peça só da CSSL).
 */
export const ITEM_DA_HIPOTESE_DA_CSSL = `(SELECT l.item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l WHERE l.uuid = h.uuid ORDER BY l.rowid LIMIT 1)`
const NUMERO_DA_HIPOTESE_DA_CSSL = `(SELECT l.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l WHERE l.uuid = h.uuid AND l.objeto IS NOT NULL ORDER BY l.rowid LIMIT 1)`

const SQL_HIPOTESE = (esq: string, onde: string, nivelAuto: boolean, daCssl = false) => `
  SELECT h.id, h.target_type, h.target_id, h.level, ${nivelAuto ? 'h.level_auto' : 'NULL'} AS level_auto, h.modality, h.publication, h.locator, h.passage_id,
    h.quote, h.quote_start, h.quote_end, h.cited_from_item, h.verification, h.religiosity,
    e.label AS el_label, e.label_pt AS el_label_pt,
    ${daCssl ? `(SELECT r.iconografia_lingua FROM ${ESQUEMA_DA_CSSL}.cssl_registro r WHERE r.uuid = h.uuid)` : 'NULL'} AS lingua_citacao,
    ${daCssl ? 'NULL' : `(SELECT pl.language FROM ${esq}.passage pl WHERE pl.id = h.passage_id)`} AS lingua_do_trecho,
    ${daCssl ? NUMERO_DA_HIPOTESE_DA_CSSL : 'om.object_id'} AS alvo_numero, ${daCssl ? ITEM_DA_HIPOTESE_DA_CSSL : ALVO_ITEM} AS alvo_item,
    a.unit_id, a.gl_id, a.pt_start, a.pt_end, a.metodo,
    CASE WHEN a.metodo = 'frase' THEN substr(${daCssl
      ? `(SELECT t.texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = h.uuid AND t.campo = 'iconografia')`
      : `(SELECT r.texto FROM ${esq}.unit_pt_render r WHERE r.unit_id = a.unit_id)`}, a.pt_start + 1, a.pt_end - a.pt_start) END AS citacao_pt,
    (SELECT json_group_array(json_array(x.glossary_id, x.pt, x.de)) FROM (
       SELECT ht.glossary_id, coalesce(g.pt_text, g.pt) AS pt, g.de
       FROM ${esq}.hypothesis_term ht LEFT JOIN main.glossary_entry g ON g.id = ht.glossary_id
       WHERE ht.hypothesis_id = h.id ORDER BY ht.ordinal, ht.glossary_id) x) AS termos_json,
    (SELECT json_group_array(json_array(y.author, y.role)) FROM (
       SELECT author, role FROM ${esq}.hypothesis_author WHERE hypothesis_id = h.id
       ORDER BY CASE role WHEN 'author' THEN 0 WHEN 'reported' THEN 1 ELSE 2 END, rowid) y) AS autores_json
  FROM ${esq}.hypothesis h
  LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
  LEFT JOIN ${esq}.hypothesis_anchor_pt a ON a.hypothesis_id = h.id
  ${daCssl ? '' : `LEFT JOIN main.object_member om ON om.item_id = ${ALVO_ITEM}`}
  WHERE ${onde}`

/**
 * A língua da citação de uma hipótese dos livros (10/12/2026): a do trecho que a sustenta (`passage.language`), ou a da obra;
 * só quando não é o alemão (a MAQ em francês, a KATZ em inglês), para as hipóteses dos livros alemães ficarem como antes.
 */
function linguaDaCitacaoDoLivro(l: L): { linguaDaCitacao?: string } {
  const lingua = s(l.lingua_do_trecho) ? normalizarLingua(l.lingua_do_trecho) : linguaDaObra(s(l.publication))
  return lingua !== LINGUA_PADRAO ? { linguaDaCitacao: lingua } : {}
}

function hipoteseDe(l: L): Hipotese {
  const alvoNumero = s(l.alvo_numero) ?? s(l.alvo_item)
  return {
    id: s(l.id)!,
    nivel: s(l.level) as Hipotese['nivel'],
    nivelAutomatico: s(l.level_auto) as Hipotese['nivelAutomatico'],
    modalidade: s(l.modality) as Hipotese['modalidade'],
    publicacao: s(l.publication),
    locator: s(l.locator),
    passagemId: s(l.passage_id),
    citacao: s(l.quote),
    citacaoPt: s(l.citacao_pt),
    ...(s(l.lingua_citacao) ? { linguaDaCitacao: s(l.lingua_citacao) } : linguaDaCitacaoDoLivro(l)),
    citacaoInicio: n(l.quote_start),
    citacaoFim: n(l.quote_end),
    citadaDe: s(l.cited_from_item),
    alvo: {
      tipo: s(l.target_type) as Hipotese['alvo']['tipo'],
      id: s(l.target_id)!,
      numero: alvoNumero,
      itemId: s(l.alvo_item),
      rotulo: l.target_type === 'element' ? (s(l.el_label_pt) ?? s(l.el_label)) : null,
    },
    termos: json<[string, string | null, string | null][]>(l.termos_json, []).map(([glId, pt, de]) => ({ glId, pt, de })),
    autores: json<[string, string][]>(l.autores_json, []).map(([nome, papel]) => ({ nome, papel: papel as Hipotese['autores'][number]['papel'] })),
    verificacao: s(l.verification) as Hipotese['verificacao'],
    religiosidade: s(l.religiosity) as Hipotese['religiosidade'],
    ancora: l.metodo
      ? { unidade: s(l.unit_id)!, metodo: s(l.metodo) as 'termo' | 'frase', glId: s(l.gl_id), inicio: n(l.pt_start), fim: n(l.pt_end) }
      : null,
  }
}

/** Ordem de leitura: trecho, posição da citação, id. */
export function ordenarHipoteses(hs: Hipotese[]): Hipotese[] {
  return hs.sort(
    (x, y) =>
      (x.passagemId ?? '').localeCompare(y.passagemId ?? '') ||
      (x.citacaoInicio ?? Infinity) - (y.citacaoInicio ?? Infinity) ||
      x.id.localeCompare(y.id),
  )
}

/** O pacote tem as hipóteses da CSSL (segunda passada da CSSL)? */
export function temHipotesesDaCssl(): Promise<boolean> {
  return temTabelaDaCssl('hypothesis')
}

/** As hipóteses da CSSL que satisfazem `onde` (sobre `h`, no esquema da CSSL); [] sem as tabelas. */
async function hipotesesDaCsslOnde(onde: string | ((esq: string) => string), parametros: Params): Promise<Hipotese[]> {
  if (!(await temHipotesesDaCssl())) return []
  const condicao = typeof onde === 'string' ? onde : onde(ESQUEMA_DA_CSSL)
  return (await executar<L>(SQL_HIPOTESE(ESQUEMA_DA_CSSL, condicao, false, true), parametros)).map(hipoteseDe)
}

/** As hipóteses dos livros que satisfazem `onde`; com `cssl`, também as da CSSL (a mesma condição no esquema dela). */
async function hipotesesOnde(onde: string | ((esq: string) => string), parametros: Params, opcoes: { cssl?: boolean } = {}): Promise<Hipotese[]> {
  const condicao = typeof onde === 'string' ? () => onde : onde
  const auto = await temNivelAutomatico()
  const [dosLivros, daCssl] = await Promise.all([
    linhasPorPublicacao((esq) => SQL_HIPOTESE(esq, condicao(esq), auto), parametros),
    opcoes.cssl ? hipotesesDaCsslOnde(onde, parametros) : Promise.resolve([]),
  ])
  return ordenarHipoteses([...dosLivros.map(hipoteseDe), ...daCssl])
}

/** As hipóteses agrupadas pelo nível (`h.nivel`), na ordem em que vêm. */
export function porNivel(hs: readonly Hipotese[]): HipotesesPorNivel {
  const r = Object.fromEntries(NIVEIS.map((nv) => [nv, [] as Hipotese[]])) as HipotesesPorNivel
  for (const h of hs) r[h.nivel]?.push(h)
  return r
}

export async function hipotese(id: string): Promise<Hipotese | null> {
  return (await hipotesesOnde('h.id = $id', { $id: id }, { cssl: true }))[0] ?? null
}

/**
 * O texto que sustenta a hipótese, no original e em português («O que a fonte diz», 22/12/2026): o trecho do livro
 * (`passage`) ou a descrição do registro da CSSL. null sem ele.
 */
export async function textoDaHipotese(h: Pick<Hipotese, 'id' | 'passagemId' | 'publicacao'>): Promise<{ original: string; lingua: string; pt: string | null; termos: Termo[] } | null> {
  const [l] = h.passagemId
    ? await linhasPorPublicacao(
        (esq) => `SELECT p.publication, p.text AS original, p.language AS lingua, r.texto, r.termos FROM ${esq}.passage p
                  LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id = $id`,
        { $id: h.passagemId },
      )
    : h.publicacao === 'CSSL' && (await temHipotesesDaCssl())
      ? await executar<L>(
          `SELECT 'CSSL' AS publication, r.iconografia AS original, r.iconografia_lingua AS lingua, t.texto, t.termos
             FROM ${ESQUEMA_DA_CSSL}.hypothesis h JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = h.uuid
             LEFT JOIN ${ESQUEMA_DA_CSSL}.cssl_texto_pt t ON t.uuid = r.uuid AND t.campo = 'iconografia' WHERE h.id = $id`,
          { $id: h.id },
        )
      : []
  const original = l && s(l.original)
  if (!original) return null
  return { original, lingua: s(l.lingua) ? normalizarLingua(l.lingua) : linguaDaObra(s(l.publication)), pt: s(l.texto), termos: termos(l.termos) }
}

// ---------------------------------------------------------------------------
// Contagens e grupos
// ---------------------------------------------------------------------------

export async function contagens(): Promise<Contagens> {
  const pubs = await publicacoesAbertas()
  const daCssl = (await temHipotesesDaCssl()) ? `SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.hypothesis` : null
  const soma = [porPublicacao(pubs, (esq) => `SELECT count(*) AS n FROM ${esq}.hypothesis`), daCssl].filter((x) => x).join('\nUNION ALL\n') || null
  const [l] = await executar<L>(`
    SELECT (SELECT count(*) FROM ${await tabelaDosObjetos()}) AS objetos,
           ${soma ? `(SELECT coalesce(sum(n), 0) FROM (${soma}))` : '0'} AS hipoteses,
           (SELECT count(*) FROM main.glossary_entry) AS verbetes`)
  return { objetos: n(l!.objetos) ?? 0, hipoteses: n(l!.hipoteses) ?? 0, verbetes: n(l!.verbetes) ?? 0 }
}

/** Uma linha da fila de revisão do pacote, como o pipeline a gravou (a base `main` primeiro, depois cada publicação, cada uma por `id`). */
export interface LinhaDaFila {
  /** O motivo (`review_queue.reason`). */
  tipo: string
  entidade: string
  entidadeId: string | null
  detalhe: string
  /** Para uma linha de item: o número do objeto dele (o id do item se não tem número). */
  numero: string | null
}

/** Todas as linhas da fila de revisão do pacote (a Revisão, o Menu e o ponto da barra contam a partir delas). */
export async function linhasDaFila(): Promise<LinhaDaFila[]> {
  const pubs = await publicacoesAbertas()
  const campos = 'entity, entity_id, reason, detail'
  const uniao = [`SELECT 0 AS o, id, ${campos} FROM main.review_queue`, ...pubs.map((p, i) => `SELECT ${i + 1} AS o, id, ${campos} FROM ${p.esquema}.review_queue`)].join(' UNION ALL ')
  const linhas = await executar<L>(`SELECT entity, entity_id, reason, detail FROM (${uniao}) ORDER BY o, id`)
  const itens = linhas.filter((l) => s(l.entity) === 'item' && l.entity_id != null).map((l) => s(l.entity_id)!)
  const numeros = await numerosDosItens(itens)
  return linhas.map((l) => {
    const entidade = s(l.entity)!
    const entidadeId = s(l.entity_id)
    return { tipo: s(l.reason)!, entidade, entidadeId, detalhe: s(l.detail) ?? '', numero: entidade === 'item' && entidadeId ? (numeros.get(entidadeId) ?? entidadeId) : null }
  })
}

/**
 * Uma citação dos livros que a Revisão pode ligar a uma obra (Parte 2C, bloco 3, Tarefa 11): uma linha de `bib_ref` não
 * resolvida, ou resolvida por uma ligação do usuário (pacote 10, `resolved_by 'user'`: se a camada a desfaz, ela volta à
 * fila). O `id` é o da publicação (`sigla`): o par identifica a linha dentro do pacote, nunca entre pacotes.
 */
export interface CitacaoDoPacote {
  id: number
  sigla: string
  itemId: string | null
  passagemId: string | null
  hipoteseId: string | null
  categoria: number | null
  bruto: string
  curta: string | null
  obraId: string | null
  resolvida: boolean
  resolvidaPor: 'auto' | 'user' | null
  /**
   * A citação da posição relatada (`hipoteseId`): os autores relatados (`hypothesis_author`, `role 'reported'`, na ordem em
   * que o build os gravou), para a Revisão refazer o texto da linha como o build. Nas outras, ausente.
   */
  relatadoPor?: string[]
}

let resolvidoPorGuardado: { motor: number; pedido: Promise<boolean> } | null = null
aoReabrir(() => {
  resolvidoPorGuardado = null
})

/** O pacote tem `bib_ref.resolved_by` (schema 10)? Olhado na primeira publicação, uma vez por pacote, como `temNivelAutomatico`. */
async function temResolvidoPor(): Promise<boolean> {
  const motor = geracaoDoBanco()
  if (resolvidoPorGuardado?.motor === motor) return resolvidoPorGuardado.pedido
  const pedido = (async () => {
    const [pub] = await publicacoesAbertas()
    if (!pub) return false
    const [l] = await executar<L>(`SELECT count(*) AS n FROM pragma_table_info('bib_ref', $esq) WHERE name = 'resolved_by'`, { $esq: pub.esquema })
    return n(l?.n) === 1
  })()
  const entrada = { motor, pedido }
  resolvidoPorGuardado = entrada
  pedido.catch(() => {
    if (resolvidoPorGuardado === entrada) resolvidoPorGuardado = null
  })
  return pedido
}

/**
 * As citações que a Revisão pode ligar: as não resolvidas de todas as publicações e, no pacote 10, as resolvidas por uma
 * ligação do usuário. Na ordem das publicações e, em cada uma, do `id` (a ordem em que o build as gravou).
 */
export function citacoesNaoResolvidasNoPacote(): Promise<CitacaoDoPacote[]> {
  // Revisão final (M3): uma leitura por pacote, que a fila (o Menu, a barra, a Revisão) e a Bibliografia dividem
  const motor = geracaoDoBanco()
  if (citacoesGuardadas?.motor === motor) return citacoesGuardadas.pedido
  const pedido = lerCitacoesNaoResolvidas()
  citacoesGuardadas = { motor, pedido }
  pedido.catch(() => {
    if (citacoesGuardadas?.pedido === pedido) citacoesGuardadas = null
  })
  return pedido
}

let citacoesGuardadas: { motor: number; pedido: Promise<CitacaoDoPacote[]> } | null = null
aoReabrir(() => {
  citacoesGuardadas = null
})

async function lerCitacoesNaoResolvidas(): Promise<CitacaoDoPacote[]> {
  const comUsuario = await temResolvidoPor()
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT * FROM (
      SELECT '${sigla.replace(/'/g, "''")}' AS sigla, id, item_id, passage_id, hypothesis_id, category, raw, short_cite, bib_entry_id, status,
             ${comUsuario ? 'resolved_by' : 'NULL AS resolved_by'}
      FROM ${esq}.bib_ref WHERE status <> 'resolved'${comUsuario ? " OR resolved_by = 'user'" : ''} ORDER BY id)`,
  )
  const hipoteses = [...new Set(linhas.map((l) => s(l.hypothesis_id)).filter((h): h is string => h !== null))]
  const relatados = new Map<string, string[]>()
  if (hipoteses.length > 0) {
    const autores = await linhasPorPublicacao(
      (esq) => `SELECT * FROM (SELECT hypothesis_id, author FROM ${esq}.hypothesis_author WHERE role = 'reported' AND hypothesis_id IN ${EM_IDS} ORDER BY rowid)`,
      { $ids: ids(hipoteses) },
    )
    for (const a of autores) relatados.set(s(a.hypothesis_id)!, [...(relatados.get(s(a.hypothesis_id)!) ?? []), s(a.author)!])
  }
  return linhas.map(
    (l): CitacaoDoPacote => ({
      ...(s(l.hypothesis_id) ? { relatadoPor: relatados.get(s(l.hypothesis_id)!) ?? [] } : {}),
      id: n(l.id)!,
      sigla: s(l.sigla)!,
      itemId: s(l.item_id),
      passagemId: s(l.passage_id),
      hipoteseId: s(l.hypothesis_id),
      categoria: n(l.category),
      bruto: s(l.raw) ?? '',
      curta: s(l.short_cite),
      obraId: s(l.bib_entry_id),
      resolvida: l.status === 'resolved',
      resolvidaPor: l.resolved_by === 'auto' || l.resolved_by === 'user' ? l.resolved_by : null,
    }),
  )
}

/** Onde a citação aparece: o texto original do trecho, ou o do campo do catálogo (o aparato não dividido é o campo 0). */
export interface OndeAparece {
  tipo: 'trecho' | 'campo'
  /** O número do campo (0: o aparato não dividido); null num trecho. */
  campo: number | null
  texto: string
  /** A língua do texto (`passage.language`; no campo do catálogo, a da publicação), ou null. */
  lingua: string | null
}

/**
 * O texto em que a citação está, para a Revisão a mostrar com a citação marcada: o do trecho (`passage.text`), ou o do
 * campo do catálogo do item (`catalog_field.literal`). A citação da posição relatada (só hipótese) não tem: null.
 */
export async function ondeApareceACitacao(c: Pick<CitacaoDoPacote, 'sigla' | 'itemId' | 'passagemId' | 'hipoteseId' | 'categoria'>): Promise<OndeAparece | null> {
  const pub = (await publicacoesAbertas()).find((p) => p.sigla === c.sigla)
  if (!pub) return null
  if (c.passagemId) {
    const [l] = await executar<L>(`SELECT text, language FROM ${pub.esquema}.passage WHERE id = $id`, { $id: c.passagemId })
    return l && s(l.text) ? { tipo: 'trecho', campo: null, texto: s(l.text)!, lingua: s(l.language) } : null
  }
  if (c.hipoteseId || !c.itemId) return null
  const campo = c.categoria ?? 0
  const [l] = await executar<L>(
    `SELECT literal, (SELECT language FROM ${pub.esquema}.publication LIMIT 1) AS language FROM ${pub.esquema}.catalog_field WHERE item_id = $item AND category = $cat ORDER BY id LIMIT 1`,
    { $item: c.itemId, $cat: campo },
  )
  return l && s(l.literal) ? { tipo: 'campo', campo, texto: s(l.literal)!, lingua: s(l.language) } : null
}

/** A forma Chicago das obras dos livros pedidas (id → texto e HTML): a referência de uma citação que a pessoa ligou no app. */
export async function chicagoDasObras(idsDasObras: readonly string[]): Promise<Map<string, { chicago: string | null; chicagoHtml: string | null }>> {
  const saida = new Map<string, { chicago: string | null; chicagoHtml: string | null }>()
  if (idsDasObras.length === 0) return saida
  for (const l of await executar<L>(`SELECT id, chicago, chicago_html FROM main.bib_entry WHERE id IN ${EM_IDS}`, { $ids: ids([...new Set(idsDasObras)]) }))
    saida.set(s(l.id)!, { chicago: s(l.chicago), chicagoHtml: s(l.chicago_html) })
  return saida
}

/** Um elemento do livro (uma parte do desenho: «Testlöwe») que ainda não tem região desenhada em nenhuma imagem. */
export interface ElementoSemRegiao {
  id: string
  /** O nome em português (a proposta), senão o do livro. */
  rotulo: string
  /** O nome como está no livro (alemão). */
  rotuloDe: string
  itemId: string
  /** A imagem do item onde desenhar (a primeira); null se o item não tem imagem. */
  imagem: string | null
}

/**
 * Os elementos do livro sem nenhuma região no pacote (`element` sem `element_region`): a Revisão os lista em «Regiões a
 * desenhar», e desenhar uma região do usuário para o elemento resolve o caso (src/revisao/fila.ts). Só elementos de item (os
 * de `artifact` não têm imagem própria).
 */
export async function elementosSemRegiaoNoPacote(): Promise<ElementoSemRegiao[]> {
  const linhas = await linhasPorPublicacao(
    (esq) => `
      SELECT e.id, e.label, e.label_pt, e.target_id,
             (SELECT im.id FROM ${esq}.image im WHERE im.item_id = e.target_id ORDER BY im.ordinal, im.id LIMIT 1) AS imagem
      FROM ${esq}.element e
      WHERE e.target_type = 'item' AND NOT EXISTS (SELECT 1 FROM ${esq}.element_region r WHERE r.element_id = e.id)`,
  )
  return linhas
    .map((l) => ({ id: s(l.id)!, rotulo: s(l.label_pt) ?? s(l.label) ?? s(l.id)!, rotuloDe: s(l.label) ?? '', itemId: s(l.target_id)!, imagem: s(l.imagem) }))
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
}

/** Uma tradução ainda de máquina (`translation_state = 'machine'`): um trecho ou um campo do catálogo (`<item>#<categoria>`). */
export interface TraducaoNaoRevisada {
  entidade: 'passage' | 'catalog_field'
  entidadeId: string
}

/** As traduções de máquina ainda não revisadas do pacote (trechos e campos do catálogo): a lista «Traduções não revisadas». */
export async function traducoesNaoRevisadasNoPacote(): Promise<TraducaoNaoRevisada[]> {
  const linhas = await linhasPorPublicacao(
    (esq) => `
      SELECT 'passage' AS entidade, id AS entity_id FROM ${esq}.passage WHERE translation_state = 'machine'
      UNION ALL
      SELECT 'catalog_field' AS entidade, unit_id AS entity_id FROM ${esq}.catalog_field WHERE translation_state = 'machine'`,
  )
  return linhas
    .map((l): TraducaoNaoRevisada => ({ entidade: s(l.entidade) as TraducaoNaoRevisada['entidade'], entidadeId: s(l.entity_id)! }))
    .sort((x, y) => (x.entidade === y.entidade ? (x.entidadeId < y.entidadeId ? -1 : x.entidadeId > y.entidadeId ? 1 : 0) : x.entidade < y.entidade ? -1 : 1))
}

/**
 * De que objeto(s) do livro é cada trecho: os objetos dos itens que o trecho DESCREVE (`passage_item.role = 'describes'`; uma
 * introdução só os menciona e não é de objeto nenhum). Os trechos que não existem ou não descrevem nada não vêm. A hipótese
 * ancorada num trecho do livro é do objeto dele (T17-B-4).
 */
export async function numerosDosTrechos(trechos: readonly string[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  const unicos = [...new Set(trechos)]
  if (unicos.length === 0) return saida
  const linhas = await linhasPorPublicacao((esq) => `SELECT passage_id, item_id FROM ${esq}.passage_item WHERE role = 'describes' AND passage_id IN ${EM_IDS}`, { $ids: ids(unicos) })
  if (linhas.length === 0) return saida
  const numeros = await numerosDosItens([...new Set(linhas.map((l) => s(l.item_id)!))])
  for (const l of linhas) {
    const n = numeros.get(s(l.item_id)!)!
    const lista = saida.get(s(l.passage_id)!) ?? []
    if (!lista.includes(n)) lista.push(n)
    saida.set(s(l.passage_id)!, lista.sort())
  }
  return new Map([...saida].sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** Onde um caso da fila está: o objeto (para abrir) ou o grupo da introdução, e a referência na fonte ("TESTE I: 11"). */
export interface LugarDoCaso {
  /** O número do objeto; null quando o caso é de uma introdução (sem item). */
  numero: string | null
  itemId: string | null
  /** O grupo cuja introdução tem o trecho (quando o trecho não pertence a nenhum item). */
  grupoId: string | null
  origem: string
}

/**
 * O objeto e a referência de cada caso da fila, pelo par (entidade, id): um item é ele mesmo; um trecho, uma imagem ou uma
 * citação levam ao item a que pertencem; o trecho de uma introdução leva ao grupo. Os casos sem lugar (por exemplo, o aviso
 * de um gazetteer) ficam de fora. A chave do mapa é "<entidade>|<id>".
 */
export async function lugaresDosCasos(pares: readonly { entidade: string; entidadeId: string | null }[]): Promise<Map<string, LugarDoCaso>> {
  const por = (entidade: string) => [...new Set(pares.filter((p) => p.entidade === entidade && p.entidadeId).map((p) => p.entidadeId!))]
  const pubs = await publicacoesAbertas()
  const saida = new Map<string, LugarDoCaso>()
  if (pubs.length === 0) return saida
  const paraItem = new Map<string, string>() // "entidade|id" → id do item
  for (const i of por('item')) paraItem.set(`item|${i}`, i)
  const consultar = async (entidade: string, lista: string[], sql: (esq: string) => string) => {
    if (lista.length === 0) return
    for (const l of await executar<L>(pubs.map((p) => sql(p.esquema)).join(' UNION ALL '), { $ids: ids(lista) })) {
      const chave = `${entidade}|${s(l.entity_id)}`
      if (l.item_id != null && !paraItem.has(chave)) paraItem.set(chave, s(l.item_id)!)
    }
  }
  const passagens = por('passage')
  await consultar('passage', passagens, (esq) => `SELECT passage_id AS entity_id, min(item_id) AS item_id FROM ${esq}.passage_item WHERE passage_id IN ${EM_IDS} GROUP BY passage_id`)
  await consultar('image', por('image'), (esq) => `SELECT id AS entity_id, item_id FROM ${esq}.image WHERE id IN ${EM_IDS}`)
  await consultar('bib_ref', por('bib_ref'), (esq) => `SELECT CAST(id AS TEXT) AS entity_id, item_id FROM ${esq}.bib_ref WHERE CAST(id AS TEXT) IN ${EM_IDS}`)
  // `fora_de_subcolecao_invalido` (entity 'subgroups_file') cita um item: quando ele existe, o caso abre o objeto.
  await consultar('subgroups_file', por('subgroups_file'), (esq) => `SELECT id AS entity_id, id AS item_id FROM ${esq}.item WHERE id IN ${EM_IDS}`)
  // Um campo do catálogo é `<item>#<categoria>`: o item é o que vem antes do `#`.
  for (const campo of por('catalog_field')) paraItem.set(`catalog_field|${campo}`, campo.split('#')[0]!)
  await consultar(
    'hypothesis',
    por('hypothesis'),
    (esq) => `SELECT h.id AS entity_id, ${ALVO_ITEM} AS item_id FROM ${esq}.hypothesis h LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id WHERE h.id IN ${EM_IDS}`,
  )
  const itens = [...new Set(paraItem.values())]
  if (itens.length > 0) {
    const numeros = await numerosDosItens(itens)
    const origens = new Map<string, string>()
    for (const l of await comApelidos(await executar<L>(pubs.map((p) => SQL_ITEM(p.esquema)).join(' UNION ALL '), { $ids: ids(itens) }))) origens.set(s(l.id)!, origemDe(l))
    for (const [chave, itemId] of paraItem) saida.set(chave, { itemId, numero: numeros.get(itemId) ?? itemId, grupoId: null, origem: origens.get(itemId) ?? itemId })
  }
  // Os trechos sem item: a introdução de um grupo da autora ou, no schema 9, de uma subcoleção.
  const soltas = passagens.filter((p) => !saida.has(`passage|${p}`))
  const sub = soltas.length > 0 || por('author_group').length > 0 ? await temSubcolecoes() : false
  if (soltas.length > 0) {
    for (const [trecho, g] of await gruposDosTrechos(pubs, soltas, sub)) {
      const obra = `${s(g.publication) ?? ''} ${s(g.volume) ?? ''}`.trim()
      // O número só na subcoleção («TESTE I · 1.1 · introdução»): o do grupo de cima (decisão 81) não entra.
      const numero = n(g.e_sub) ? s(g.numero) : null
      saida.set(`passage|${trecho}`, { itemId: null, numero: null, grupoId: s(g.grupo)!, origem: [obra, numero, 'introdução'].filter(Boolean).join(' · ') })
    }
  }
  // Um grupo da autora (as filas grupo_* e subcolecao_*): ele mesmo, com «<obra> · <número> <título>» na subcoleção e
  // «<obra> · <título do grupo>» no de cima (`tituloDoGrupo`: «1. <título>» com subcoleções, decisão 81).
  const grupos = por('author_group')
  if (grupos.length > 0) {
    const sql = pubs
      .map(
        (p) =>
          `SELECT g.id, g.publication, g.volume, g.title_pt, g.title_de, ${SQL_COLUNAS_DA_SUBCOLECAO(p.esquema, sub)} FROM ${p.esquema}.author_group g WHERE g.id IN ${EM_IDS}`,
      )
      .join(' UNION ALL ')
    for (const l of await executar<L>(sql, { $ids: ids(grupos) })) {
      const obra = `${s(l.publication) ?? ''} ${s(l.volume) ?? ''}`.trim()
      const titulo = rotuloDoGrupoDaLinha(l)
      saida.set(`author_group|${s(l.id)}`, { itemId: null, numero: null, grupoId: s(l.id)!, origem: [obra, titulo].filter(Boolean).join(' · ') })
    }
  }
  return saida
}

/**
 * O grupo de cada trecho de introdução: o `intro_passage_id` e, no schema 9, as linhas de `author_group_passage`. Um trecho
 * pode estar nos dois (no I-13, I-15, II-02, II-03, III-02 e III-03 o intro do grupo de cima é o 1.º trecho da 1.1): a
 * subcoleção ganha do grupo de cima, `author_group_passage` ganha do `intro_passage_id`, e depois o menor id — nunca a ordem
 * em que o `UNION ALL` devolve as linhas.
 */
async function gruposDosTrechos(pubs: readonly { esquema: string }[], trechos: string[], sub: boolean): Promise<Map<string, L>> {
  const colunas = `g.id AS grupo, g.publication, g.volume, ${sub ? `g.numero, (g.parent_id IS NOT NULL) AS e_sub` : 'NULL AS numero, 0 AS e_sub'}`
  const sql = pubs
    .flatMap((p) => [
      `SELECT g.intro_passage_id AS trecho, ${colunas}, 1 AS via FROM ${p.esquema}.author_group g WHERE g.intro_passage_id IN ${EM_IDS}`,
      ...(sub
        ? [`SELECT ap.passage_id AS trecho, ${colunas}, 0 AS via FROM ${p.esquema}.author_group_passage ap
            JOIN ${p.esquema}.author_group g ON g.id = ap.group_id WHERE ap.passage_id IN ${EM_IDS}`]
        : []),
    ])
    .join(' UNION ALL ')
  const melhor = (a: L, b: L) => (n(b.e_sub) ?? 0) - (n(a.e_sub) ?? 0) || (n(a.via) ?? 0) - (n(b.via) ?? 0) || (s(a.grupo)! < s(b.grupo)! ? -1 : 1)
  const saida = new Map<string, L>()
  for (const l of await executar<L>(sql, { $ids: ids(trechos) })) {
    const atual = saida.get(s(l.trecho)!)
    if (!atual || melhor(l, atual) < 0) saida.set(s(l.trecho)!, l)
  }
  return saida
}

/** Os verbetes do pacote que ainda estão "a revisar" (o estado do pacote), com a forma original: o que a Revisão conta menos o que a pessoa já aprovou. */
export async function verbetesAReverNoPacote(): Promise<{ id: string; original: string }[]> {
  const linhas = await executar<L>("SELECT id, pt, de FROM main.glossary_entry WHERE status = 'proposed'")
  return linhas.map((l) => ({ id: s(l.id)!, original: s(l.pt) ?? s(l.de) ?? s(l.id)! }))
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

/**
 * As colunas de um grupo da autora que dizem se é subcoleção (`g.parent_id`), o `g.numero` e quantas subcoleções ele tem
 * (`subcolecoes`), lidas de `g`; num pacote 5–8 (`sub` falso), nulas e 0, sem citar colunas que não existem.
 */
const SQL_COLUNAS_DA_SUBCOLECAO = (esq: string, sub: boolean) =>
  sub
    ? `g.parent_id, g.numero, (SELECT count(*) FROM ${esq}.author_group f WHERE f.parent_id = g.id) AS subcolecoes`
    : 'NULL AS parent_id, NULL AS numero, 0 AS subcolecoes'

/**
 * O rótulo de um grupo da autora numa linha com `title_pt`, `title_de` e as colunas de `SQL_COLUNAS_DA_SUBCOLECAO`, igual na
 * origem dos casos da Revisão, no rótulo das notas e no caminho do § e da leitura: a subcoleção com o seu número antes
 * (`rotuloDaSubcolecao`: «1.2–1.3 <título>», «1. <título>»); o grupo de cima por `tituloDoGrupo` («1. <título>» com
 * subcoleções, decisão 81). null sem título.
 */
function rotuloDoGrupoDaLinha(l: L): string | null {
  const titulo = s(l.title_pt) ?? s(l.title_de)
  if (!titulo) return null
  if (s(l.parent_id)) return rotuloDaSubcolecao(s(l.numero), titulo)
  return tituloDoGrupo({ titulo, tituloDe: s(l.title_de) ?? titulo, numero: s(l.numero), paiId: null, subcolecoes: n(l.subcolecoes) ?? 0 }).texto
}

/**
 * As Abbildungen do livro em capítulos (`kind = 'intro_figure'`) não são peças (decisão 106 da Nunn; Tarefa 25b): sem número de
 * objeto, fora das contagens e das grades das Coleções. As figuras de introdução de um catálogo (o IPIAO) são peças e ficam.
 * `semAbb`: o livro do esquema é em capítulos.
 */
const SQL_FORA_AS_ABBILDUNGEN = (esq: string, semAbb: boolean, coluna = 'gi.item_id') =>
  // pela chave do item (um SEARCH por linha), não uma varredura de `item` (consultas.planos.test.ts)
  semAbb ? ` AND NOT EXISTS (SELECT 1 FROM ${esq}.item ab WHERE ab.id = ${coluna} AND ab.kind = 'intro_figure')` : ''

const SQL_OBJETOS_DO_GRUPO = (esq: string, semAbb = false) => `(SELECT count(DISTINCT coalesce(om.object_id, gi.item_id)) FROM ${esq}.author_group_item gi
       LEFT JOIN main.object_member om ON om.item_id = gi.item_id WHERE gi.group_id = g.id${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb)})`

const SQL_GRUPO = (esq: string, onde: string, sub: boolean, semAbb = false) => `
  SELECT g.id, g.publication, g.volume, g.ordinal, g.path, g.title_de, g.title_pt, g.period_pt, g.intro_passage_id,
    ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)},
    ${SQL_OBJETOS_DO_GRUPO(esq, semAbb)} AS objetos,
    (SELECT count(*) FROM ${esq}.author_group_item gi JOIN ${esq}.image im ON im.item_id = gi.item_id
     WHERE gi.group_id = g.id${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb)}) AS imagens,
    coalesce(hip.n, 0) AS hipoteses,
    -- a capa é a de uma peça (revisão do branch da Nunn, M5); no livro em capítulos, o capítulo sem peça mostra a primeira
    -- figura dele (pedido do usuário de 18/12/2026: os capítulos de KATZ, MAQ, MAQ II e YAV ficavam sem imagem). A figura
    -- não entra nas contagens.
    (SELECT json_array(im.thumb_path, im.display_mode, coalesce(it.kind, '') <> 'intro_figure', gi.item_id) FROM ${esq}.author_group_item gi
       JOIN ${esq}.image im ON im.item_id = gi.item_id
       LEFT JOIN ${esq}.item it ON it.id = gi.item_id
     WHERE gi.group_id = g.id AND im.thumb_path IS NOT NULL
     ORDER BY (coalesce(it.kind, '') = 'intro_figure'), gi.ordinal, im.ordinal LIMIT 1) AS capa
  FROM ${esq}.author_group g
  LEFT JOIN (${SQL_HIPOTESES_POR_GRUPO(esq)}) hip ON hip.gid = g.id
  WHERE ${onde}`

/**
 * As hipóteses de cada grupo (as do item e as dos elementos dele), numa passada só pelas hipóteses, agrupada por grupo (Tarefa
 * 27). A subconsulta correlacionada de antes varria `hypothesis` inteira para cada grupo: com as 18 mil hipóteses do IPIAO na
 * segunda passada, 7 s no navegador para abrir as Coleções. Cada hipótese conta uma vez por grupo (o item é único no grupo).
 */
const SQL_HIPOTESES_POR_GRUPO = (esq: string) => `
  SELECT gi.group_id AS gid, count(*) AS n FROM ${esq}.hypothesis h
    LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
    JOIN ${esq}.author_group_item gi ON gi.item_id = ${ALVO_ITEM}
  GROUP BY gi.group_id`

/** O que as telas mostram do capítulo de texto (sem a lista das peças). */
const resumoDoTexto = (t: TextoDoGrupo | undefined) => (t ? { texto: { paginas: t.paginas, citadas: t.citadas } } : {})

function grupoDe(l: L): Grupo {
  const capa = json<[string, string | null, number?, string?] | null>(l.capa, null)
  return {
    id: s(l.id)!,
    publicacao: s(l.publication)!,
    volume: s(l.volume) ?? '',
    ordinal: n(l.ordinal) ?? 0,
    titulo: s(l.title_pt) ?? s(l.title_de)!,
    tituloDe: s(l.title_de)!,
    periodo: s(l.period_pt),
    caminho: json<string[]>(l.path, []),
    introducaoId: s(l.intro_passage_id),
    objetos: n(l.objetos) ?? 0,
    imagens: n(l.imagens) ?? 0,
    hipoteses: n(l.hipoteses) ?? 0,
    capa: capa ? { miniatura: capa[0], display_mode: capa[1] as ModoDeExibicao | null, peca: capa[2] !== 0, item: capa[3] ?? null } : null,
    paiId: s(l.parent_id),
    numero: s(l.numero),
    subcolecoes: n(l.subcolecoes) ?? 0,
    paragrafos: null,
  }
}

/** Os §§ de cada grupo: os próprios (os trechos dele e a introdução) e todos (com os das subcoleções, no grupo de cima). */
interface ParagrafosDoGrupo {
  proprios: Set<number>
  todos: Set<number>
}

/**
 * Os §§ (`§N`) dos grupos pedidos, em todas as publicações abertas (Tarefa 26): os trechos de `author_group_passage` (schema 9)
 * e o `intro_passage_id` de cada grupo e das subcoleções dele. Um grupo de livro de catálogo (o IPIAO) não tem trecho `§N`: fica
 * de fora do mapa.
 */
async function paragrafosDosGrupos(grupos: readonly string[]): Promise<Map<string, ParagrafosDoGrupo>> {
  const saida = new Map<string, ParagrafosDoGrupo>()
  if (grupos.length === 0) return saida
  const sub = await temSubcolecoes()
  const pai = sub ? 'g.parent_id' : 'NULL'
  const dosGrupos = sub ? `(g.id IN ${EM_IDS} OR g.parent_id IN ${EM_IDS})` : `g.id IN ${EM_IDS}`
  const linhas = await linhasPorPublicacao(
    (esq) =>
      [
        ...(sub
          ? [`SELECT g.id, ${pai} AS pai, p.locator FROM ${esq}.author_group_passage ap JOIN ${esq}.author_group g ON g.id = ap.group_id
              JOIN ${esq}.passage p ON p.id = ap.passage_id WHERE p.locator GLOB '§[0-9]*' AND ${dosGrupos}`]
          : []),
        `SELECT g.id, ${pai} AS pai, p.locator FROM ${esq}.author_group g JOIN ${esq}.passage p ON p.id = g.intro_passage_id
         WHERE p.locator GLOB '§[0-9]*' AND ${dosGrupos}`,
      ].join(' UNION ALL '),
    { $ids: ids(grupos) },
  )
  const pedidos = new Set(grupos)
  const de = (id: string) => {
    let e = saida.get(id)
    if (!e) saida.set(id, (e = { proprios: new Set(), todos: new Set() }))
    return e
  }
  for (const l of linhas) {
    const numero = numeroDoParagrafo(s(l.locator))
    if (numero === null) continue
    const id = s(l.id)!
    if (pedidos.has(id)) {
      de(id).proprios.add(numero)
      de(id).todos.add(numero)
    }
    const p = s(l.pai)
    if (p && pedidos.has(p)) de(p).todos.add(numero)
  }
  return saida
}

/** O intervalo de um conjunto de §§; null vazio. */
function intervaloDe(numeros: ReadonlySet<number> | undefined): IntervaloDeParagrafos | null {
  if (!numeros || numeros.size === 0) return null
  const lista = [...numeros]
  return { primeiro: Math.min(...lista), ultimo: Math.max(...lista), total: lista.length }
}

/** Os grupos de cima da obra (todos, ou só os de uma publicação), na ordem do livro. Nunca uma subcoleção (Foco 5). */
export async function grupos(publicacao?: string): Promise<Grupo[]> {
  const pubs = await publicacoesAbertas()
  const ordemPub = new Map(pubs.map((p, i) => [p.sigla, i]))
  const sub = await temSubcolecoes()
  const onde = `($pub IS NULL OR g.publication = $pub)${sub ? ' AND g.parent_id IS NULL' : ''}`
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_GRUPO(esq, onde, sub, capitulos.has(sigla)), { $pub: publicacao ?? null })
  const [doLivro, emCapitulos, textos] = await Promise.all([
    paragrafosDosGrupos(linhas.map((l) => s(l.id)!)),
    livrosEmCapitulos(),
    sub ? capitulosDeTexto(capitulos) : Promise.resolve(new Map<string, TextoDoGrupo>()),
  ])
  // o capítulo de texto não tem peça própria: a imagem dele é a da primeira peça que cita
  const primeiras = new Map((await resumosDosItens([...new Set([...textos.values()].flatMap((t) => t.itens.slice(0, 1)))], 'dada')).map((r) => [r.itemId, r]))
  const doPacote = linhas
    .map((l) => {
      const g = grupoDe(l)
      const t = textos.get(g.id)
      const peca = t?.itens[0] ? primeiras.get(t.itens[0]) : undefined
      return {
        ...g,
        ...(peca?.miniatura && !g.capa ? { capa: { miniatura: peca.miniatura, display_mode: peca.display_mode, peca: true, item: peca.itemId } } : {}),
        ...resumoDoTexto(t),
        paragrafos: intervaloDe(doLivro.get(g.id)?.todos),
        ...(emCapitulos.has(g.publicacao) ? { emCapitulos: true as const } : {}),
      }
    })
    .sort(
      (x, y) =>
        (ordemPub.get(x.publicacao) ?? 99) - (ordemPub.get(y.publicacao) ?? 99) ||
        x.volume.localeCompare(y.volume) ||
        x.ordinal - y.ordinal,
    )
  // a CSSL (as peças só dela), por sítio, depois dos livros
  const daCssl = publicacao === undefined || publicacao === 'CSSL' ? await gruposDaCsslGuardados() : []
  return [...doPacote, ...daCssl]
}

/** Os itens do grupo, na ordem de author_group_item.ordinal; no livro em capítulos, sem as Abbildungen (não são peças). */
async function itensDoGrupo(id: string): Promise<string[]> {
  if (id.startsWith(PREFIXO_DO_GRUPO_DA_CSSL)) return itensDoGrupoDaCssl(id)
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT gi.item_id, gi.ordinal FROM ${esq}.author_group_item gi WHERE gi.group_id = $id${SQL_FORA_AS_ABBILDUNGEN(esq, capitulos.has(sigla))}`,
    { $id: id },
  )
  return linhas.sort((x, y) => (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0)).map((l) => s(l.item_id)!)
}

/**
 * O título da legenda sem o rótulo impresso: «Abb. 1: Molde de uma terracota» → «Molde de uma terracota». Da legenda em linhas, só
 * a primeira: as partes («a: …») e os créditos ficam na página da figura (passo 4 do plano geral, 23/12/2026). A prancha que
 * numera as suas fotos («1. …», na YAV) fica inteira, porque a primeira linha quase nada diz.
 */
export const tituloDaLegenda = (legenda: string): string => {
  const [primeira = '', segunda = ''] = legenda.trim().split('\n')
  const texto = segunda && !/^\s*\d+\s?\./.test(segunda) ? primeira : legenda
  // «Abb. 1:» (a Nunn), «Pl. I —» (a MAQ), «Fig. 1.1.» (a KATZ), «Mapa 11.1» (as publicações do usuário)
  return texto.replace(/^\s*(?:Mapa?\s*\d+(?:\.\d+)*[a-z]?|Abb\.\s*\d+[a-z]?|Pl\.\s*[IVXLCDM\d]+[a-z]?|Fig\.\s*\d+(?:\.\d+)*[a-z]?)\s*[:.–—-]?\s*/, '').trim() || texto.trim()
}

/**
 * As Abbildungen do grupo do livro em capítulos (Tarefa 25b da Nunn; decisão 106): à parte das peças, na ordem do grupo, cada uma
 * com o rótulo impresso («Nunn Abb. 5») e o título da legenda (o português como a leitura o mostra, `unit_pt_render`, sem as marcas
 * dos termos; sem ele, o alemão, com `lang`). [] fora desse livro.
 */
async function abbildungenDoGrupo(id: string, sigla: string): Promise<AbbildungDoGrupo[]> {
  const ordem = (await publicacoesAbertas()).find((p) => p.sigla === sigla)
  if (!ordem || !(await livrosEmCapitulos()).has(sigla)) return []
  const esq = ordem.esquema
  const linhas = await executar<L>(
    `SELECT i.id, i.number, i.suffix, gi.ordinal,
       (SELECT coalesce(r.texto, '') || char(31) || coalesce(p.text, '') FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
          LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
        WHERE pi.item_id = i.id AND pi.role = 'describes' AND p.kind = 'caption' ORDER BY p.ordinal LIMIT 1) AS legenda
     FROM ${esq}.author_group_item gi JOIN ${esq}.item i ON i.id = gi.item_id
     WHERE gi.group_id = $id AND i.kind = 'intro_figure'`,
    { $id: id },
  )
  const apelidos = await apelidosDosItens(linhas.map((l) => s(l.id)!))
  return linhas
    .sort((x, y) => (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
    .map((l) => {
      const [pt = '', de = ''] = (s(l.legenda) ?? '').split('\u001f')
      const titulo = pt ? tituloDaLegenda(pt) : de ? tituloDaLegenda(de) : null
      return {
        itemId: s(l.id)!,
        // o rótulo impresso: o apelido do livro («Pl. I» na MAQ, «fig. 1.1» na KATZ), ou «Abb. N» (a Nunn)
        rotulo: `${rotuloDoLivro(sigla)} ${apelidos.get(s(l.id)!)?.[0] ?? `Abb. ${n(l.number) ?? 0}${s(l.suffix) ?? ''}`}`,
        titulo,
        ...(!pt && de ? { lang: linguaDaObra(sigla) } : {}),
      }
    })
}

const SQL_TRECHO = (esq: string) => `
  SELECT p.id, p.text, r.texto, r.termos FROM ${esq}.passage p
  LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id = $id`

const textoDoTrecho = (l: L): TextoDaIntroducao => ({ id: s(l.id)!, texto: s(l.texto), original: s(l.text) ?? '', termos: termos(l.termos) })

async function trecho(id: string): Promise<TextoDaIntroducao | null> {
  const [l] = await linhasPorPublicacao(SQL_TRECHO, { $id: id })
  return l ? textoDoTrecho(l) : null
}

/**
 * Os trechos da introdução do grupo, em ordem: as linhas de `author_group_passage` (schema 9), se a tabela existe e tem
 * linhas do grupo; senão o `intro_passage_id` (o grupo de cima, e todo grupo num pacote 5–8); [] sem introdução.
 */
async function trechosDaIntroducao(id: string): Promise<TextoDaIntroducao[]> {
  if (await temSubcolecoes()) {
    const linhas = await linhasPorPublicacao(
      (esq) => `SELECT ap.ordinal, p.id, p.text, r.texto, r.termos FROM ${esq}.author_group_passage ap
                JOIN ${esq}.passage p ON p.id = ap.passage_id
                LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE ap.group_id = $id`,
      { $id: id },
    )
    if (linhas.length > 0) return linhas.sort((x, y) => (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0)).map(textoDoTrecho)
  }
  const [g] = await linhasPorPublicacao((esq) => `SELECT intro_passage_id FROM ${esq}.author_group WHERE id = $id`, { $id: id })
  const unico = s(g?.intro_passage_id)
  const t = unico ? await trecho(unico) : null
  return t ? [t] : []
}

/** As subcoleções do grupo `pai`, na ordem do sumário. [] num pacote 5–8. */
async function subcolecoesDe(pai: string): Promise<SubcolecaoResumo[]> {
  if (!(await temSubcolecoes())) return []
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT g.id, g.numero, g.title_pt, g.title_de, g.ordinal, ${SQL_OBJETOS_DO_GRUPO(esq, capitulos.has(sigla))} AS objetos
              FROM ${esq}.author_group g WHERE g.parent_id = $pai`,
    { $pai: pai },
  )
  const [doLivro, textos] = await Promise.all([paragrafosDosGrupos(linhas.map((l) => s(l.id)!)), capitulosDeTexto(capitulos, linhas.map((l) => s(l.id)!))])
  return linhas
    .sort((x, y) => (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
    .map((l) => ({
      ...resumoDoTexto(textos.get(s(l.id)!)),
      id: s(l.id)!,
      numero: s(l.numero) ?? '',
      titulo: s(l.title_pt) ?? s(l.title_de)!,
      tituloDe: s(l.title_de)!,
      objetos: n(l.objetos) ?? 0,
      paragrafos: intervaloDe(doLivro.get(s(l.id)!)?.todos),
    }))
}

/** O grupo ou a subcoleção: a introdução (todos os trechos), os objetos e, numa subcoleção, o pai, a posição e as vizinhas. */
export async function grupo(id: string): Promise<GrupoDetalhe | null> {
  if (id.startsWith(PREFIXO_DO_GRUPO_DA_CSSL)) return grupoDaCssl(id)
  const sub = await temSubcolecoes()
  const emCapitulos = await livrosEmCapitulos()
  const [l] = await linhasPorPublicacao((esq, sigla) => SQL_GRUPO(esq, 'g.id = $id', sub, emCapitulos.has(sigla)), { $id: id })
  if (!l) return null
  const doLivro = (await paragrafosDosGrupos([id])).get(id)
  const capitulos = emCapitulos.has(s(l.publication)!)
  const g = { ...grupoDe(l), paragrafos: intervaloDe(doLivro?.todos), ...(capitulos ? { emCapitulos: true as const } : {}) }
  const proprios = [...(doLivro?.proprios ?? [])].sort((x, y) => x - y)
  const esquema = (await publicacoesAbertas()).find((p) => p.sigla === g.publicacao)?.esquema
  const texto = sub && g.objetos === 0 && !g.paragrafos && !capitulos ? (await capitulosDeTexto(emCapitulos, [id])).get(id) : undefined
  const [introducao, itens, subcolecoes, irmas, paiL, frases, abbildungen] = await Promise.all([
    trechosDaIntroducao(id),
    itensDoGrupo(id).then((lista) => resumosDosItens(lista, 'dada')),
    g.subcolecoes > 0 ? subcolecoesDe(id) : Promise.resolve([]),
    g.paiId ? subcolecoesDe(g.paiId) : Promise.resolve([]),
    g.paiId
      ? linhasPorPublicacao((esq) => `SELECT id, title_pt, title_de, numero FROM ${esq}.author_group WHERE id = $pai`, { $pai: g.paiId })
      : Promise.resolve([]),
    esquema && proprios.length > 0 ? primeirasFrases(esquema, proprios) : Promise.resolve(new Map<number, string>()),
    capitulos ? abbildungenDoGrupo(id, g.publicacao) : Promise.resolve([]),
  ])
  const p = paiL[0]
  const i = irmas.findIndex((x) => x.id === id)
  return {
    ...g,
    ...resumoDoTexto(texto),
    ...(texto ? { citadas: await resumosDosItens(texto.itens, 'dada') } : {}),
    introducao,
    itens,
    subcolecoes,
    pai: p ? { id: s(p.id)!, titulo: s(p.title_pt) ?? s(p.title_de)!, tituloDe: s(p.title_de)!, numero: s(p.numero), subcolecoes: irmas.length } : null,
    posicao: i >= 0 ? { n: i + 1, total: irmas.length } : null,
    anterior: i > 0 ? irmas[i - 1]! : null,
    proxima: i >= 0 ? (irmas[i + 1] ?? null) : null,
    paragrafosDaSecao: proprios.map((numero) => ({ numero, frase: frases.get(numero) ?? null })),
    ...(capitulos ? { abbildungen } : {}),
  }
}

/** Os números, sem repetição, de uma lista de números ou ids de item. */
async function numerosEmOrdem(lista: readonly string[]): Promise<Numero[]> {
  const numeros = await numerosDosItens(lista)
  return [...new Set(lista.map((id) => numeros.get(id) ?? id))]
}

/** Anterior, próximo e posição ("2 / 3") do objeto no grupo ou numa lista (a da busca). null se ele não está lá. */
export async function vizinhos(numero: string, contexto: ContextoDeNavegacao): Promise<Vizinhos | null> {
  const lista = await numerosEmOrdem(contexto.tipo === 'grupo' ? await itensDoGrupo(contexto.id) : contexto.ids)
  const [alvo] = await numerosEmOrdem([numero])
  const i = lista.indexOf(alvo!)
  if (i < 0) return null
  return { anterior: lista[i - 1] ?? null, proximo: lista[i + 1] ?? null, posicao: i + 1, total: lista.length }
}

// ---------------------------------------------------------------------------
// Item
// ---------------------------------------------------------------------------

/** A chave de ordem de uma entrada de «No livro». */
export interface ChaveDoNoLivro {
  /** A posição da obra no manifesto. */
  obra: number
  volume: string
  /** O ordinal do grupo de cima: a ordem de leitura do livro, que segue os períodos. */
  grupo: number
  /** O ordinal da subcoleção no grupo; 0 sem subcoleção (antes das subcoleções do mesmo grupo). */
  subcolecao: number
}

/** A ordem fixa de «No livro»: obra › volume › grupo (e, com ele, o período) › subcoleção. O volume como em `grupos()`. */
export function compararNoLivro(a: ChaveDoNoLivro, b: ChaveDoNoLivro): number {
  return a.obra - b.obra || a.volume.localeCompare(b.volume) || a.grupo - b.grupo || a.subcolecao - b.subcolecao
}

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

async function membros(numeroOuItem: string): Promise<{ numero: Numero; itens: L[] } | null> {
  // o número unido a outro (o usuário confirmou a mesma peça) abre o que ficou
  numeroOuItem = (await objetosUnidos()).get(numeroOuItem) ?? numeroOuItem
  const linhas = await executar<L>(
    `SELECT object_id, item_id FROM main.object_member
     WHERE object_id = $n OR object_id = (SELECT object_id FROM main.object_member WHERE item_id = $n)`,
    { $n: numeroOuItem },
  )
  const numero = s(linhas[0]?.object_id) ?? numeroOuItem
  const idsDosItens = linhas.length > 0 ? linhas.map((l) => s(l.item_id)!) : [numeroOuItem]
  const itens = await comApelidos(await linhasPorPublicacao(SQL_ITEM, { $ids: ids(idsDosItens) }))
  if (itens.length === 0) return null
  return { numero, itens: itens.sort(await comparadorDeFonte()) }
}

/** A CSSL anexada com a tabela `t` (um pacote sem a CSSL, ou de antes dela, não tem). Uma consulta por tabela e pacote aberto. */
let tabelasDaCssl: { geracao: number; mapa: Map<string, Promise<boolean>> } | null = null
aoReabrir(() => {
  tabelasDaCssl = null
})
/** O pacote tem a camada dos nomes (`nome_na_inscricao` no banco da CSSL e `nome_pessoal` no comum)? */
export async function temNomesNoPacote(): Promise<boolean> {
  if (!(await temTabelaDaCssl('nome_na_inscricao'))) return false
  const [l] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name IN ('nome_pessoal', 'nome_elemento')`)
  return n(l?.n) === 2
}

/**
 * Os nomes pessoais que um conjunto de verbetes alcança: o próprio nome, os nomes com o elemento («-yhw») e os nomes com um
 * elemento da divindade («JHWH», «Javé», «Yahweh» acham os nomes em -yhw, -yh e -yw: pedido do usuário, 03/12 22:42). SQL
 * com o parâmetro `$ids` (JSON).
 */
const SQL_NOMES_DOS_VERBETES = `SELECT value AS gl_id FROM json_each($ids)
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

/** Os itens (todas as ligações dos registros da CSSL) com um nome que os verbetes alcançam; [] sem a camada dos nomes. */
export async function itensDosNomes(glIds: readonly string[]): Promise<string[]> {
  if (glIds.length === 0 || !(await temNomesNoPacote())) return []
  const linhas = await executar<L>(
    `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = ni.uuid
      WHERE ni.gl_id IN (${SQL_NOMES_DOS_VERBETES})
         OR EXISTS (SELECT 1 FROM json_each(ni.alternativas) a WHERE a.value IN (${SQL_NOMES_DOS_VERBETES}))
         ${(await temElementosNosFragmentos())
           ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.elementos, '[]')) e WHERE e.value IN (SELECT value FROM json_each($ids))
              OR e.value IN (SELECT id FROM main.glossary_entry WHERE parent_id IN (SELECT value FROM json_each($ids))))`
           : ''}
         ${(await temTitulosComoVerbetes()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.titulos, '[]')) t WHERE t.value IN (SELECT value FROM json_each($ids)))` : ''}`,
    { $ids: JSON.stringify(glIds) },
  )
  const dasPalavras = (await temPalavrasNasInscricoes())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.palavra_na_inscricao p JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = p.uuid
          WHERE p.gl_id IN (SELECT value FROM json_each($ids))`,
        { $ids: JSON.stringify(glIds) },
      )
    : []
  return [...new Set([...linhas, ...dasPalavras].map((l) => s(l.item_id)!).filter(Boolean))]
}

/** O que o formulário da inscrição de um objeto SKC escolhe: os nomes pessoais, os títulos e os elementos teofóricos do glossário. */
export interface EscolhasDosNomes {
  nomes: { id: string; pt: string; he: string | null; transliteracao: string }[]
  titulos: { id: string; pt: string }[]
  elementos: { id: string; forma: string; posicao: 'prefixo' | 'sufixo'; divindade: { id: string; pt: string } | null }[]
}

/** As escolhas do formulário da inscrição (vazias num pacote sem a camada dos nomes). */
export async function escolhasDosNomes(): Promise<EscolhasDosNomes> {
  if (!(await temNomesNoPacote())) return { nomes: [], titulos: [], elementos: [] }
  const [nomes, titulos, elementos] = await Promise.all([
    executar<L>(
      `SELECT g.id, g.pt, g.de, g.he, p.transliteracao FROM main.nome_pessoal p JOIN main.glossary_entry g ON g.id = p.gl_id ORDER BY g.pt COLLATE NOCASE`,
    ),
    executar<L>(`SELECT id, pt, de FROM main.glossary_entry WHERE definition LIKE 'Título de pessoa%' ORDER BY pt COLLATE NOCASE`),
    executar<L>(
      `SELECT DISTINCT e.elemento_gl AS id, e.elemento, e.posicao, e.divindade_gl, dg.pt AS divindade_pt FROM main.nome_elemento e
         LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl ORDER BY e.elemento`,
    ),
  ])
  return {
    nomes: nomes.map((l) => ({ id: s(l.id)!, pt: s(l.pt) ?? s(l.de) ?? s(l.id)!, he: s(l.he), transliteracao: s(l.transliteracao) ?? '' })),
    titulos: titulos.map((l) => ({ id: s(l.id)!, pt: s(l.pt) ?? s(l.de) ?? s(l.id)! })),
    elementos: elementos.map((l) => ({
      id: s(l.id)!,
      forma: s(l.elemento) ?? '',
      posicao: s(l.posicao) === 'prefixo' ? 'prefixo' : 'sufixo',
      divindade: s(l.divindade_gl) ? { id: s(l.divindade_gl)!, pt: s(l.divindade_pt) ?? s(l.divindade_gl)! } : null,
    })),
  }
}

/** O nome, o hebraico, a transliteração e o pai de verbetes do pacote (para a ficha da inscrição de um objeto SKC). */
export async function formasDosVerbetesDosNomes(ids: readonly string[]): Promise<Map<string, { pt: string; he: string | null; transliteracao: string | null; pai: { id: string; pt: string } | null }>> {
  if (ids.length === 0) return new Map()
  const comNomes = await temNomesNoPacote()
  const linhas = await executar<L>(
    `SELECT g.id, g.pt, g.de, g.he, g.parent_id, pg.pt AS pai_pt${comNomes ? ', p.transliteracao' : ''} FROM main.glossary_entry g
       LEFT JOIN main.glossary_entry pg ON pg.id = g.parent_id ${comNomes ? 'LEFT JOIN main.nome_pessoal p ON p.gl_id = g.id' : ''}
      WHERE g.id IN (SELECT value FROM json_each($ids))`,
    { $ids: JSON.stringify(ids) },
  )
  return new Map(
    linhas.map((l) => [
      s(l.id)!,
      { pt: s(l.pt) ?? s(l.de) ?? s(l.id)!, he: s(l.he), transliteracao: s(l.transliteracao), pai: s(l.parent_id) ? { id: s(l.parent_id)!, pt: s(l.pai_pt) ?? s(l.parent_id)! } : null },
    ]),
  )
}

async function nomePessoalDe(glId: string): Promise<Pick<Verbete, 'nomePessoal' | 'nomesComElemento'>> {
  if (!(await temNomesNoPacote())) return { nomePessoal: null, nomesComElemento: [] }
  const [[p], els, com] = await Promise.all([
    executar<L>(`SELECT p.*, g.pt AS lema_pt FROM main.nome_pessoal p LEFT JOIN main.glossary_entry g ON g.id = p.lema WHERE p.gl_id = $id`, { $id: glId }),
    executar<L>(
      `SELECT e.*, eg.pt AS forma, dg.pt AS divindade_pt FROM main.nome_elemento e JOIN main.glossary_entry eg ON eg.id = e.elemento_gl
         LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl WHERE e.gl_id = $id ORDER BY e.posicao DESC`,
      { $id: glId },
    ),
    executar<L>(
      `SELECT DISTINCT g.id, g.pt, g.de, g.he, p.transliteracao, eg.pt AS elemento FROM main.nome_elemento e
         JOIN main.glossary_entry g ON g.id = e.gl_id JOIN main.nome_pessoal p ON p.gl_id = e.gl_id
         JOIN main.glossary_entry eg ON eg.id = e.elemento_gl
        WHERE e.elemento_gl = $id OR e.divindade_gl = $id ORDER BY g.pt COLLATE NOCASE`,
      { $id: glId },
    ),
  ])
  const nomePessoal: NomePessoalDoVerbete | null = p
    ? {
        linguas: json<string[]>(p.linguas, []),
        transliteracao: s(p.transliteracao) ?? '',
        lema: s(p.lema) && s(p.lema) !== glId ? { id: s(p.lema)!, pt: s(p.lema_pt) ?? s(p.lema)! } : null,
        noOnomasticon: n(p.no_onomasticon) ?? 0,
        foraDaCssl: s(p.fora_da_cssl),
        elementos: els.map((e) => ({
          glId: s(e.elemento_gl)!,
          forma: s(e.forma) ?? s(e.elemento) ?? '',
          he: s(e.forma_he),
          posicao: s(e.posicao) ?? '',
          divindade: s(e.divindade_gl) ? { id: s(e.divindade_gl)!, pt: s(e.divindade_pt) ?? s(e.divindade_gl)! } : null,
          fonte: s(e.fonte) ?? '',
          incerto: n(e.incerto) === 1,
        })),
      }
    : null
  const nomesComElemento = com.map((c) => ({ id: s(c.id)!, pt: s(c.pt) ?? s(c.de) ?? s(c.id)!, he: s(c.he), transliteracao: s(c.transliteracao) ?? '', elemento: s(c.elemento) ?? '' }))
  return { nomePessoal, nomesComElemento }
}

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

/**
 * A peça que só está na CSSL (CSSL inteira, 30/11/2026): o número de objeto ligado ao item `CSSL-<uuid>` (o registro, no
 * `cssl_ligacao`). Ela entra na página do objeto como um item de uma fonte só, a CSSL, sem campos de livro: a cabeça, a
 * ficha, as imagens, a voz da descrição e a bibliografia vêm da integração da CSSL, pelo mesmo caminho das peças dos livros.
 */
async function itemSoDaCssl(numeroOuItem: string): Promise<ItemDetalhe | null> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return null
  const [l] = await executar<L>(
    `SELECT g.objeto AS numero, g.item_id AS item_id, r.identificador AS identificador, r.objeto AS objeto,
            (SELECT texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = r.uuid AND t.campo = 'objeto') AS objeto_pt,
            (SELECT count(*) FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid) AS imagens
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
      WHERE g.item_id LIKE 'CSSL-%' AND (g.objeto = $n OR g.item_id = $n)
      LIMIT 1`,
    { $n: numeroOuItem },
  )
  const numero = s(l?.numero)
  if (!l || !numero) return null
  const itemId = s(l.item_id)!
  const identificador = s(l.identificador)!
  const origem = `CSSL ${identificador}`
  const tipo = primeiraFrase(s(l.objeto_pt) ?? s(l.objeto))
  const unidos = [...(await objetosUnidos())].filter(([, para]) => para === numero).map(([de]) => de)
  return {
    numero,
    ...(unidos.length > 0 ? { numerosUnidos: unidos } : {}),
    itens: [
      {
        id: itemId,
        publicacao: 'CSSL',
        tipo: 'catalog',
        origem,
        referencia: { obra: 'CSSL', numero: 0, rotulo: origem },
        semFigura: !n(l.imagens),
        apelidos: [],
      },
    ],
    origem,
    tipo,
    descricao: null,
    datacoes: [],
    sitio: null,
    medidas: null,
    acervo: null,
    imagens: [],
    leituras: [],
    catalogo: [],
    hipotesesPorNivel: porNivel(ordenarHipoteses(await hipotesesDaCsslOnde('h.uuid = $uuid', { $uuid: itemId.slice('CSSL-'.length) }))),
    outrasHipoteses: [],
    relacoes: { paralelos: [], remissoes: [] },
    bibliografia: [],
    grupos: [],
    noLivro: [],
  }
}

export async function item(numeroOuItem: string): Promise<ItemDetalhe | null> {
  const m = await membros(numeroOuItem)
  if (!m) return itemSoDaCssl((await objetosUnidos()).get(numeroOuItem) ?? numeroOuItem)
  const idsDosItens = m.itens.map((l) => s(l.id)!)
  const ordemDoItem = new Map(idsDosItens.map((id, i) => [id, i]))
  const porItem = (x: L, y: L, campo = 'item_id') => ordemDoItem.get(s(x[campo])!)! - ordemDoItem.get(s(y[campo])!)!
  const p = { $ids: ids(idsDosItens) }
  const origemPorItem = new Map(m.itens.map((l) => [s(l.id)!, origemDe(l)]))
  const apelidos = await apelidosDosItens(idsDosItens)

  const sub = await temSubcolecoes()
  const [colImg, colDat, colCampo, colComp, colRef] = await Promise.all(
    ['image', 'dating', 'catalog_field', 'comparison', 'bib_ref'].map((t) => colunasUnidas(t)),
  )
  const [imagens, datacoes, afirmacoes, campos, passagens, paralelosL, bib, gruposL] = await Promise.all([
    linhasPorPublicacao((esq) => `SELECT ${colImg!(esq)} FROM ${esq}.image WHERE item_id IN ${EM_IDS}`, p),
    linhasPorPublicacao(
      (esq) => `SELECT ${colDat!(esq, 'd')}, (SELECT json_group_array(json_array(c.cssl_code, c.relation, c.approximate))
                  FROM (SELECT * FROM ${esq}.dating_cssl WHERE dating_id = d.id ORDER BY id) c) AS cssl
                FROM ${esq}.dating d WHERE d.subject_type = 'item' AND d.subject_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq, sigla) => `SELECT a.subject_id AS item_id, a.id, a.field, a.value, a.certainty, a.is_primary, a.site_id,
                  a.reason, a.passage_id, pa.locator AS trecho_locator, a.locator AS achado_locator,
                  '${sigla}' AS sigla, st.literal_name, st.name_entry_id, st.lat, st.lon, g.pt AS gl_pt
                FROM ${esq}.assertion a LEFT JOIN ${esq}.site st ON st.id = a.site_id
                LEFT JOIN ${esq}.passage pa ON pa.id = a.passage_id
                LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
                WHERE a.subject_type = 'item' AND a.subject_id IN ${EM_IDS}
                  AND a.field IN ('findspot', 'context', 'holding', 'dimensions')`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT ${colCampo!(esq, 'cf')}, r.texto, r.termos FROM ${esq}.catalog_field cf
                LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = cf.unit_id
                WHERE cf.item_id IN ${EM_IDS} AND (cf.category BETWEEN 3 AND 11 OR cf.category = 0)`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT pi.item_id, p.id, p.publication, p.text, p.language, p.ordinal, p.translation_state, p.translation_stale,
                  r.texto, r.termos
                FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
                LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
                WHERE pi.role = 'describes' AND pi.item_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao((esq) => `SELECT ${colComp!(esq)} FROM ${esq}.comparison WHERE from_type = 'item' AND from_id IN ${EM_IDS}`, p),
    linhasPorPublicacao(
      (esq) => `SELECT ${colRef!(esq, 'r')}, b.chicago, b.chicago_html FROM ${esq}.bib_ref r
                LEFT JOIN main.bib_entry b ON b.id = r.bib_entry_id WHERE r.item_id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT gi.item_id, g.id, g.publication, g.volume, g.ordinal, g.period_pt, g.title_de,
                  coalesce(g.title_pt, g.title_de) AS titulo,
                  ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)}
                FROM ${esq}.author_group_item gi JOIN ${esq}.author_group g ON g.id = gi.group_id
                WHERE gi.item_id IN ${EM_IDS}`,
      p,
    ),
  ])

  // Hipóteses: as do objeto (sobre um item dele ou sobre um elemento de um item dele) e as que os
  // textos dele sustentam sobre outros alvos.
  passagens.sort((x, y) => porItem(x, y) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  const idsDasPassagens = passagens.map((l) => s(l.id)!)
  // as da CSSL: as das descrições dos registros ligados aos itens do objeto (segunda passada da CSSL). São do objeto mesmo
  // quando o registro também se liga a outro objeto (o item do alvo é o da primeira ligação; final review, item 4).
  const daCssl = await hipotesesDaCsslOnde(`h.uuid IN (SELECT uuid FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS})`, p)
  const todas = ordenarHipoteses([
    ...(await hipotesesOnde(`${ALVO_ITEM} IN ${EM_IDS} OR h.passage_id IN (SELECT value FROM json_each($passagens))`, {
      ...p,
      $passagens: ids(idsDasPassagens),
    })),
    ...daCssl,
  ])
  const proprias = todas.filter((h) => daCssl.includes(h) || (h.alvo.itemId !== null && idsDosItens.includes(h.alvo.itemId)))
  const outras = todas.filter((h) => !proprias.includes(h))

  const leituras: Leitura[] = passagens.map((l) => {
    const unidade = s(l.id)!
    const doTrecho = termos(l.termos)
    return {
      fonte: origemPorItem.get(s(l.item_id)!)!,
      publicacao: s(l.publication)!,
      itemId: s(l.item_id)!,
      passagemId: unidade,
      texto: s(l.texto),
      original: s(l.text) ?? '',
      // a língua do trecho (`passage.language`); sem ela, a da obra (src/banco/linguas.ts)
      lingua: s(l.language) ? normalizarLingua(l.language) : linguaDaObra(s(l.publication)),
      termos: doTrecho,
      ancoras: ancorasNoTexto(todas, unidade, doTrecho),
      estado: s(l.translation_state) as Leitura['estado'],
      desatualizada: b(l.translation_stale),
    }
  })

  // Ficha: datação, sítio, acervo e medidas (do primeiro item que os tem; a afirmação principal primeiro).
  afirmacoes.sort((x, y) => porItem(x, y) || (n(y.is_primary) ?? 0) - (n(x.is_primary) ?? 0) || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  const primeira = (campo: string) => afirmacoes.find((a) => a.field === campo)
  const achado = primeira('findspot')
  const sitio: SitioDoItem | null =
    achado && n(achado.site_id) !== null
      ? {
          id: `${s(achado.sigla)}-${n(achado.site_id)}`,
          itemId: s(achado.item_id)!,
          nome: s(achado.gl_pt) ?? s(achado.literal_name) ?? s(achado.value)!,
          literal: s(achado.literal_name) ?? s(achado.value)!,
          glId: s(achado.name_entry_id),
          lat: n(achado.lat),
          lon: n(achado.lon),
          certeza: s(achado.certainty) as Certeza,
          contexto: s(afirmacoes.find((a) => a.field === 'context' && a.item_id === achado.item_id)?.value),
          // decisão 90.1: o achado «do texto»; o tirado do crédito não tem trecho (passage_id null)
          doTexto: achado.reason === 'do_texto',
          trechoId: achado.reason === 'do_texto' ? s(achado.passage_id) : null,
          paragrafo: achado.reason === 'do_texto' ? numeroDoParagrafo(s(achado.trecho_locator)) : null,
        }
      : null
  // o achado «do texto» do livro em capítulos: a seção ou a entrada de onde veio (Tarefa 25a da Nunn; `lugarDoAchado`)
  if (achado && sitio?.doTexto && (await livrosEmCapitulos()).has(s(achado.sigla)!)) {
    sitio.emCapitulos = true
    const { lugarDoAchado } = await import('./leitura')
    const lugar = await lugarDoAchado(s(achado.sigla)!, sitio.itemId, sitio.trechoId, s(achado.achado_locator))
    if (lugar) sitio.noCapitulo = lugar
  }
  // a ordem do catálogo (05/12/2026): o material (11) depois da descrição (5); o peso (9) e o estado de conservação (10)
  // logo depois das medidas (6)
  const ordem = (c: number | null) => (c === 11 ? 5.5 : c === 9 ? 6.1 : c === 10 ? 6.2 : (c ?? 0))
  campos.sort((x, y) => porItem(x, y) || ordem(n(x.category)) - ordem(n(y.category)))
  const catalogo: CampoDoCatalogo[] = campos.map((l) => ({
    itemId: s(l.item_id)!,
    categoria: n(l.category)!,
    unidade: s(l.unit_id)!,
    literal: s(l.literal)!,
    texto: s(l.texto),
    lingua: linguaDoId(s(l.item_id)),
    termos: termos(l.termos),
    estado: s(l.translation_state) as CampoDoCatalogo['estado'],
    desatualizada: b(l.translation_stale),
  }))
  const campo = (cat: number) => catalogo.find((c) => c.categoria === cat)
  const dimensoes = primeira('dimensions')
  const medidas =
    campo(6) || dimensoes
      ? {
          texto: campo(6)?.literal ?? null,
          ...(campo(6)?.texto ? { portugues: campo(6)!.texto! } : {}),
          valores: json<{ dim?: unknown; value_cm?: unknown; qualifier?: unknown }[]>(dimensoes?.value, []).map(
            (d): Medida => ({ dim: s(d.dim) ?? '', cm: n(d.value_cm), qualificador: s(d.qualifier) }),
          ),
        }
      : null
  const descricao = campo(5) ? (campo(5)!.texto ?? campo(5)!.literal) : null
  const titulo = (await titulosDasPecas([m.numero])).get(m.numero)

  datacoes.sort((x, y) => porItem(x, y, 'subject_id') || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  imagens.sort((x, y) => porItem(x, y) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  paralelosL.sort((x, y) => porItem(x, y, 'from_id') || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  bib.sort((x, y) => porItem(x, y) || (n(x.id) ?? 0) - (n(y.id) ?? 0))
  gruposL.sort((x, y) => porItem(x, y) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))

  // Remissões: itens citados nos textos do objeto ("cf. 2"), fora o próprio objeto.
  const mencionados = idsDasPassagens.length
    ? await linhasPorPublicacao(
        (esq) => `SELECT DISTINCT item_id FROM ${esq}.passage_item
                  WHERE role = 'mentions' AND passage_id IN ${EM_IDS} AND item_id NOT IN (SELECT value FROM json_each($itens))`,
        { $ids: ids(idsDasPassagens), $itens: p.$ids },
      )
    : []
  const alvosDosParalelos = paralelosL.filter((l) => l.to_type === 'item' && s(l.to_id)).map((l) => s(l.to_id)!)
  const idsMencionados = mencionados.map((l) => s(l.item_id)!)
  const outrosItens = [...new Set([...alvosDosParalelos, ...idsMencionados])]
  const [numerosDeOutros, existentes] = await Promise.all([
    numerosDosItens(outrosItens),
    outrosItens.length ? linhasPorPublicacao(SQL_ITEM, { $ids: ids(outrosItens) }).then(comApelidos) : Promise.resolve([]),
  ])
  const origemDeOutro = new Map(existentes.map((l) => [s(l.id)!, origemDe(l)]))
  const ordenarFonte = await comparadorDeFonte()
  // As que apontam para um item fora do pacote (órfãs) ficam no fim, com número e origem nulos.
  const remissoes: Remissao[] = [
    ...existentes.filter((l) => idsMencionados.includes(s(l.id)!)).sort(ordenarFonte),
    ...idsMencionados.filter((id) => !origemDeOutro.has(id)).map((id): L => ({ id })),
  ].map((l) => {
    const id = s(l.id)!
    return { itemId: id, numero: origemDeOutro.has(id) ? numerosDeOutros.get(id)! : null, origem: origemDeOutro.get(id) ?? null }
  })
  const paralelos: Paralelo[] = paralelosL.map((l) => {
    const alvo = l.to_type === 'external' ? null : s(l.to_id)
    return {
      grau: s(l.degree) as Paralelo['grau'],
      numero: alvo ? (origemDeOutro.has(alvo) ? numerosDeOutros.get(alvo)! : null) : null,
      itemId: alvo,
      externo: s(l.to_external),
      semelhanca: s(l.similarity),
      locator: s(l.locator),
    }
  })

  // Os grupos de cima (nunca uma subcoleção) e «No livro»: cada grupo de cima com a subcoleção do mesmo item, se há.
  const deCima = gruposL.filter((l) => l.parent_id == null)
  const vistosGrupos = new Set<string>()
  const gruposDoObjeto = deCima
    .filter((l) => !vistosGrupos.has(s(l.id)!) && vistosGrupos.add(s(l.id)!))
    .map((l) => ({ id: s(l.id)!, titulo: s(l.titulo)! }))
  const ordemDaObra = new Map((await publicacoesAbertas()).map((x, i) => [x.sigla, i]))
  const [emParagrafos, emCapitulos] = await Promise.all([livrosEmParagrafos(), livrosEmCapitulos()])
  const vistosNoLivro = new Set<string>()
  const noLivroComChave: { chave: ChaveDoNoLivro; lugar: NoLivro }[] = []
  for (const l of deCima) {
    const sc = gruposL.find((x) => x.parent_id === l.id && x.item_id === l.item_id)
    const vista = `${s(l.id)}|${s(sc?.id) ?? ''}`
    if (vistosNoLivro.has(vista)) continue
    vistosNoLivro.add(vista)
    const publicacao = s(l.publication)!
    const volume = s(l.volume) ?? ''
    noLivroComChave.push({
      chave: { obra: ordemDaObra.get(publicacao) ?? 99, volume, grupo: n(l.ordinal) ?? 0, subcolecao: sc ? (n(sc.ordinal) ?? 0) : 0 },
      lugar: {
        itemId: s(l.item_id)!,
        publicacao,
        volume,
        periodo: s(l.period_pt),
        grupo: { id: s(l.id)!, titulo: s(l.titulo)!, tituloDe: s(l.title_de)!, numero: s(l.numero), subcolecoes: n(l.subcolecoes) ?? 0 },
        subcolecao: sc ? { id: s(sc.id)!, numero: s(sc.numero) ?? '', titulo: s(sc.titulo)!, tituloDe: s(sc.title_de)! } : null,
        emParagrafos: emParagrafos.has(publicacao),
        ...(emCapitulos.has(publicacao) ? { emCapitulos: true as const } : {}),
      },
    })
  }
  const noLivro = noLivroComChave.sort((x, y) => compararNoLivro(x.chave, y.chave)).map((x) => x.lugar)

  const unidosAqui = [...(await objetosUnidos())].filter(([, para]) => para === m.numero).map(([de]) => de)
  return {
    numero: m.numero,
    ...(unidosAqui.length > 0 ? { numerosUnidos: unidosAqui } : {}),
    itens: m.itens.map((l): ItemDaFonte => ({
      id: s(l.id)!,
      publicacao: s(l.publication)!,
      tipo: s(l.kind) as ItemDaFonte['tipo'],
      origem: origemDe(l),
      referencia: referenciaDe(l),
      semFigura: l.kind === 'catalog' && emCapitulos.has(s(l.publication)!) && !imagens.some((im) => s(im.item_id) === s(l.id)),
      ...(emCapitulos.has(s(l.publication)!) ? { emCapitulos: true as const } : {}),
      apelidos: apelidos.get(s(l.id)!) ?? [],
    })),
    origem: origemDe(m.itens[0]!),
    tipo: tipoCurto(descricao),
    descricao,
    ...(titulo ? { titulo } : {}),
    datacoes: datacoes.map(
      (l): Datacao => ({
        itemId: s(l.subject_id)!,
        esquema: s(l.scheme)!,
        periodoDe: s(l.period_from),
        periodoAte: s(l.period_to),
        qualificador: s(l.qualifier),
        anoDe: n(l.year_from),
        anoAte: n(l.year_to),
        aproximada: b(l.approximate),
        certeza: s(l.certainty) as Certeza,
        motivo: s(l.reason),
        cssl: json<[string, string, number][]>(l.cssl, []).map(
          ([codigo, relacao, aprox]): DatacaoCssl => ({ codigo, relacao: relacao as DatacaoCssl['relacao'], aproximada: aprox === 1 }),
        ),
      }),
    ),
    sitio,
    medidas,
    acervo: s(primeira('holding')?.value),
    // Objeto de vários livros: o desenho de traço de maior resolução é a primeira imagem (pedido do usuário, 17/12/2026).
    imagens: desenhoMaiorPrimeiro(imagens.map(imagemDe)),
    leituras,
    catalogo,
    hipotesesPorNivel: porNivel(proprias),
    outrasHipoteses: outras,
    relacoes: { paralelos, remissoes },
    bibliografia: bib.map(
      (l): ReferenciaBibliografica => ({
        id: n(l.id)!,
        sigla: s(l.publication) ?? '',
        itemId: s(l.item_id),
        categoria: n(l.category),
        bruto: s(l.raw)!,
        curta: s(l.short_cite),
        paginas: s(l.pages),
        obraId: s(l.bib_entry_id),
        resolvida: l.status === 'resolved',
        resolvidaPor: l.resolved_by === 'auto' || l.resolved_by === 'user' ? l.resolved_by : null,
        chicago: s(l.chicago),
        chicagoHtml: s(l.chicago_html),
        hipoteseId: s(l.hypothesis_id),
        passagemId: s(l.passage_id),
      }),
    ),
    grupos: gruposDoObjeto,
    noLivro,
  }
}

// ---------------------------------------------------------------------------
// Glossário, bibliografia, sítios e regiões
// ---------------------------------------------------------------------------

function verbeteResumoDe(l: L): VerbeteResumo {
  return {
    id: s(l.id)!,
    tipo: s(l.kind) as VerbeteResumo['tipo'],
    pt: s(l.pt),
    de: s(l.de),
    status: s(l.status) as VerbeteResumo['status'],
  }
}

/** Para os verbetes com hipótese da CSSL: quantos objetos, os dos livros (`pares`) e os da CSSL juntos, cada um uma vez. */
async function objetosDosVerbetesPelaCssl(pares: string | null): Promise<Map<string, number>> {
  if (!(await temHipotesesDaCssl())) return new Map()
  const daCssl = await executar<L>(
    `SELECT DISTINCT ht.glossary_id AS gl, l.objeto AS numero FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht
       JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
       JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid AND l.objeto IS NOT NULL
      WHERE h.modality <> 'questioned'`,
  ).catch((): L[] => [])
  const porVerbete = new Map<string, Set<string>>()
  for (const l of daCssl) {
    const gl = s(l.gl)
    if (gl) porVerbete.set(gl, (porVerbete.get(gl) ?? new Set()).add(s(l.numero)!))
  }
  if (porVerbete.size === 0) return new Map()
  if (pares) {
    const doLivro = await executar<L>(
      `SELECT DISTINCT p.gl, coalesce(om.object_id, p.item_id) AS numero FROM (${pares}) p
         LEFT JOIN main.object_member om ON om.item_id = p.item_id WHERE p.item_id IS NOT NULL AND p.gl IN (SELECT value FROM json_each($gls))`,
      { $gls: JSON.stringify([...porVerbete.keys()]) },
    )
    for (const l of doLivro) porVerbete.get(s(l.gl)!)?.add(s(l.numero)!)
  }
  return new Map([...porVerbete].map(([gl, numeros]) => [gl, numeros.size]))
}

/**
 * Todos os verbetes, em ordem alfabética da forma em português, cada um com o inglês e a
 * contagem de objetos (a mesma da página do verbete: hipótese no termo, ou achado no sítio de mesmo nome; a peça que só tem
 * hipóteses questionadas pela fonte fica de fora, como lá: 22/12/2026).
 */
export async function verbetes(): Promise<VerbeteDaLista[]> {
  const pares = porPublicacao(
    await publicacoesAbertas(),
    (esq) => `SELECT ht.glossary_id AS gl, ${ALVO_ITEM} AS item_id
              FROM ${esq}.hypothesis_term ht JOIN ${esq}.hypothesis h ON h.id = ht.hypothesis_id
              LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
              WHERE h.modality <> 'questioned'
              UNION ALL
              SELECT st.name_entry_id, a.subject_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
              WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id IS NOT NULL`,
  )
  const linhas = await executar<L>(
    // g.*: o árabe, o hebraico, as outras línguas (pacote 10; um pacote 5–9 não tem a coluna) e as variantes entram no filtro
    `SELECT g.*,
       ${pares ? `(SELECT count(DISTINCT coalesce(om.object_id, p.item_id)) FROM (${pares}) p
                    LEFT JOIN main.object_member om ON om.item_id = p.item_id WHERE p.gl = g.id AND p.item_id IS NOT NULL)` : '0'} AS objetos
     FROM main.glossary_entry g`,
  )
  // As hipóteses da CSSL (a segunda passada) também dão objetos ao verbete, como na página dele (B-1, 04/12/2026: a lista
  // contava 24 e a página 27 para JHWH). Os verbetes que a CSSL toca contam pela união dos objetos das duas.
  const comCssl = await objetosDosVerbetesPelaCssl(pares)
  return linhas
    .map((l): VerbeteDaLista => ({
      ...verbeteResumoDe(l),
      en: s(l.en),
      objetos: comCssl.get(s(l.id)!) ?? n(l.objetos) ?? 0,
      faceta: s(l.facet),
      pai: s(l.parent_id),
      relacao: s(l.broader_type) as RelacaoComPai | null,
      formas: [s(l.ar), s(l.he), ...outrasFormas(l.other_forms).map((o) => o.forma), ...json<unknown[]>(l.variants, []).filter((x): x is string => typeof x === 'string')].filter((x): x is string => !!x),
    }))
    .sort((x, y) => (x.pt ?? x.de ?? '').localeCompare(y.pt ?? y.de ?? '', 'pt'))
}

/**
 * Os redirecionamentos do pacote (Tarefa 16; `redirecionamento` do comum.sqlite, schema 6): o verbete ou o sítio que a pessoa
 * criou e o pipeline publicou com um id do livro. Um pacote do schema 5 não tem a tabela: nenhum. `verbeteExiste`: o destino
 * é um verbete do pacote (m7; o de um sítio quem confere é src/pacote/redirecionamentos.ts, pela lista dos sítios).
 * `obraExiste` (pacote 10, `tipo 'obra'`): o destino é uma obra do pacote (`bib_entry`).
 */
export async function redirecionamentos(): Promise<
  { de: string; para: string; tipo: string; verbeteExiste: boolean; obraExiste: boolean; criado: boolean; origemNoGlossario: boolean }[]
> {
  const [t] = await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'redirecionamento'")
  if (!n(t?.n)) return []
  // `criado` (decisão 50; revisão 2 da Tarefa 16): o destino foi criado do registro do usuário. Uma tabela sem a coluna
  // (a da revisão 1, nunca publicada) conta como 0: a página do livro não diz «veio de você».
  const [c] = await executar<L>("SELECT count(*) AS n FROM pragma_table_info('redirecionamento', 'main') WHERE name = 'criado'")
  const criado = n(c?.n) ? 'r.criado' : '0'
  const linhas = await executar<L>(
    `SELECT r.de, r.para, r.tipo, ${criado} AS criado, EXISTS (SELECT 1 FROM main.glossary_entry g WHERE g.id = r.para) AS existe,
       EXISTS (SELECT 1 FROM main.bib_entry b WHERE b.id = r.para) AS obra,
       EXISTS (SELECT 1 FROM main.glossary_entry g WHERE g.id = r.de) AS origem
     FROM main.redirecionamento r ORDER BY r.de`,
  )
  // o sítio da CSSL que um livro também tem: uma mescla do pacote (`CSSL-<n>` → `IPIAO-<n>`…)
  const daCssl = (await sitiosDaCssl())
    .filter((x) => x.alvo)
    .map((x) => ({ de: x.resumo.id, para: x.alvo, tipo: 'sitio', criado: 0, existe: 0, obra: 0, origem: 0 }) as L)
  return [...linhas, ...daCssl].map((l) => ({
    de: s(l.de) ?? '',
    para: s(l.para) ?? '',
    tipo: s(l.tipo) ?? '',
    verbeteExiste: !!n(l.existe),
    obraExiste: !!n(l.obra),
    criado: n(l.criado) === 1,
    // Etapa 4 (revisão do branch, I2): o verbete unido a outro sai do glossário; uma origem que o pacote ainda tem não é unida.
    origemNoGlossario: !!n(l.origem),
  }))
}

/** A tabela existe no comum.sqlite? (As do schema 8 faltam num pacote 5–7: quem lê dá a lista vazia, F11.) Uma vez por pacote. */
export function tabelaDoComum(nome: string): Promise<boolean> {
  return doEsquema(`comum|${nome}`, async () => {
    const [t] = await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = $nome", { $nome: nome })
    return !!n(t?.n)
  })
}

/** As partes dos sítios gravadas pelo processamento (`sitio_parte`, schema 8): parte → todo. [] num pacote 5–7. */
export async function partesDoPacote(): Promise<{ parte: string; todo: string }[]> {
  if (!(await tabelaDoComum('sitio_parte'))) return []
  const linhas = await executar<L>('SELECT parte, todo FROM main.sitio_parte ORDER BY parte')
  return linhas.flatMap((l) => (s(l.parte) && s(l.todo) ? [{ parte: s(l.parte)!, todo: s(l.todo)! }] : []))
}

/**
 * As grafias dos sítios (`sitio_grafia`, schema 8): as dos livros (`origem = 'livro'`, com sigla e página) e as que a pessoa
 * deu e o processamento publicou (`'usuario'`; o app lê as da pessoa só da camada, F12). Uma tradição fora da lista vira
 * null. [] num pacote 5–7.
 */
export async function grafiasDoPacote(): Promise<GrafiaDoPacote[]> {
  if (!(await tabelaDoComum('sitio_grafia'))) return []
  const linhas = await executar<L>('SELECT sitio, texto, tradicao, sigla, pagina, origem FROM main.sitio_grafia ORDER BY rowid')
  return linhas.flatMap((l): GrafiaDoPacote[] => {
    const sitio = s(l.sitio)
    const texto = s(l.texto)
    const origem = s(l.origem)
    if (!sitio || !texto || (origem !== 'livro' && origem !== 'usuario')) return []
    const tradicao = s(l.tradicao)
    return [{ sitio, texto, tradicao: tradicao !== null && tradicaoValida(tradicao) ? tradicao : null, sigla: s(l.sigla), pagina: s(l.pagina), origem }]
  })
}

/** Os pares de sítios que podem ser o mesmo lugar (`sitio_par_sugerido`, schema 8; `a < b`), na ordem do pacote. [] num pacote 5–7. */
export async function paresSugeridos(): Promise<ParSugerido[]> {
  if (!(await tabelaDoComum('sitio_par_sugerido'))) return []
  const linhas = await executar<L>('SELECT a, b, motivo FROM main.sitio_par_sugerido ORDER BY a, b')
  return linhas.flatMap((l): ParSugerido[] => {
    const motivo = s(l.motivo)
    if (!s(l.a) || !s(l.b) || (motivo !== 'coordenada' && motivo !== 'nome' && motivo !== 'variante')) return []
    return [{ a: s(l.a)!, b: s(l.b)!, motivo }]
  })
}

/**
 * O `pt` (a forma de verbete, a etiqueta, que pode levar glosa) e o `pt_text` (a de texto corrido, quando há) de cada
 * verbete do pacote. A forma em uso do usuário (Tarefa 11) compara-se com estas (src/glossario/exibirTermo.ts).
 */
export async function formasDosVerbetes(): Promise<{ id: string; pt: string | null; ptTexto: string | null }[]> {
  const linhas = await executar<L>('SELECT id, pt, pt_text FROM main.glossary_entry')
  return linhas.map((l) => ({ id: s(l.id)!, pt: s(l.pt), ptTexto: s(l.pt_text) }))
}

export async function verbete(glId: string): Promise<Verbete | null> {
  const [l] = await executar<L>(
    `SELECT g.*, pai.pt AS pai_pt,
       (SELECT json_group_array(json_array(j.value, ic.pt, ic.de, ic.en)) FROM json_each(g.iconclass) j
          LEFT JOIN main.iconclass ic ON ic.notation = j.value) AS iconclass_json,
       (SELECT json_group_array(json_array(j.value, ss.label_en)) FROM json_each(g.sssl) j
          LEFT JOIN main.sssl ss ON ss.code = j.value) AS sssl_json
     FROM main.glossary_entry g LEFT JOIN main.glossary_entry pai ON pai.id = g.parent_id
     WHERE g.id = $id`,
    { $id: glId },
  )
  if (!l) return null
  const hipoteses = await hipotesesOnde((esq) => `h.id IN (SELECT hypothesis_id FROM ${esq}.hypothesis_term WHERE glossary_id = $id)`, {
    $id: glId,
  }, { cssl: true })
  const noSitio = await linhasPorPublicacao(
    (esq) => `SELECT DISTINCT a.subject_id AS item_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
              WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id = $id`,
    { $id: glId },
  )
  // os itens de todas as ligações dos registros da CSSL com o verbete (um registro pode ligar-se a dois objetos)
  const daCssl = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id, h.modality FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
           JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid WHERE ht.glossary_id = $id`,
        { $id: glId },
      )
    : []
  // os objetos onde o nome está (o verbete de nome pessoal) ou onde há nome com o elemento (o verbete do elemento); o
  // verbete da divindade não junta os objetos dos nomes à grade dele: lista os nomes (`nomesComElemento`)
  const [nomes, doNome] = await Promise.all([
    nomePessoalDe(glId),
    (async () => {
      if (!(await temNomesNoPacote())) return []
      const linhas = await executar<L>(
        `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = ni.uuid
          WHERE ni.gl_id = $id OR ni.gl_id IN (SELECT gl_id FROM main.nome_elemento WHERE elemento_gl = $id)
             OR EXISTS (SELECT 1 FROM json_each(ni.alternativas) a WHERE a.value = $id)
             ${(await temElementosNosFragmentos()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.elementos, '[]')) e WHERE e.value = $id)` : ''}
             ${(await temTitulosComoVerbetes()) ? `OR EXISTS (SELECT 1 FROM json_each(coalesce(ni.titulos, '[]')) t WHERE t.value = $id)` : ''}`,
        { $id: glId },
      )
      const dasPalavras = (await temPalavrasNasInscricoes())
        ? await executar<L>(
            `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.palavra_na_inscricao p JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = p.uuid WHERE p.gl_id = $id`,
            { $id: glId },
          )
        : []
      return [...new Set([...linhas, ...dasPalavras].map((x) => s(x.item_id)))]
    })(),
  ])
  const itens = [...hipoteses.map((h) => h.alvo.itemId), ...noSitio.map((x) => s(x.item_id)), ...daCssl.map((x) => s(x.item_id)), ...doNome].filter(
    (x): x is string => x !== null,
  )
  // a certeza com que cada peça está no verbete (22/12/2026): a da hipótese mais certa; o achado no sítio e o nome na
  // inscrição são dados da peça, sem dúvida de interpretação
  const certezas = await certezaPorObjeto([
    ...hipoteses.map((h) => [h.alvo.itemId, h.modalidade] as const),
    ...daCssl.map((x) => [s(x.item_id), s(x.modality) as Modalidade] as const),
    ...[...noSitio.map((x) => s(x.item_id)), ...doNome].map((i) => [i, 'asserted'] as const),
  ])
  return {
    ...nomes,
    ...verbeteResumoDe(l),
    ptTexto: s(l.pt_text),
    ptProposta: s(l.pt_proposed),
    genero: s(l.pt_gender) as Verbete['genero'],
    numeroGramatical: s(l.pt_number) as Verbete['numeroGramatical'],
    en: s(l.en),
    ar: s(l.ar),
    he: s(l.he),
    variantes: json<string[]>(l.variants, []),
    outras: outrasFormas(l.other_forms),
    definicao: s(l.definition),
    pai: s(l.parent_id) ? { id: s(l.parent_id)!, pt: s(l.pai_pt) } : null,
    iconclass: json<[string, string | null, string | null, string | null][]>(l.iconclass_json, []).map(([notacao, pt, de, en]) => ({ notacao, pt, de, en })),
    sssl: json<[string, string | null][]>(l.sssl_json, []).map(([codigo, rotulo]) => ({ codigo, rotulo })),
    hipoteses,
    objetos: (await resumosDosItens(itens, 'fonte')).map((o) => {
      const c = certezas.get(o.numero)
      return c && c !== 'asserted' ? { ...o, certezaDoTermo: c } : o
    }),
  }
}

/** O que a conferência por peso mostra de um verbete (plano 6): até `quantos` desenhos de traço e uma frase da fonte. */
export interface AmostraDoVerbete {
  id: string
  de: string | null
  en: string | null
  objetos: ObjetoResumo[]
  hipotese: Hipotese | null
}

/**
 * Uma amostra leve do verbete: só as primeiras hipóteses de cada banco (um verbete pode ter duas mil), as afirmadas antes das
 * outras. O nome de um lugar não tem hipótese: a amostra dele são as peças achadas ali.
 */
export async function amostraDoVerbete(glId: string, quantos = 3): Promise<AmostraDoVerbete> {
  const [l] = await executar<L>('SELECT pt, pt_text, de, en FROM main.glossary_entry WHERE id = $id', { $id: glId })
  const hipoteses = await hipotesesOnde(
    (esq) =>
      `h.id IN (SELECT t.hypothesis_id FROM ${esq}.hypothesis_term t JOIN ${esq}.hypothesis x ON x.id = t.hypothesis_id
                WHERE t.glossary_id = $id AND x.modality <> 'questioned' ORDER BY x.modality <> 'asserted' LIMIT 40)`,
    { $id: glId },
    { cssl: true },
  )
  let itens = [...new Set(hipoteses.map((h) => h.alvo.itemId).filter((x): x is string => x !== null))]
  if (itens.length === 0) {
    const achadas = await linhasPorPublicacao(
      (esq) => `SELECT item_id FROM (SELECT DISTINCT a.subject_id AS item_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
                WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id = $id LIMIT 40)`,
      { $id: glId },
    )
    itens = achadas.map((x) => s(x.item_id)!)
  }
  const resumos = await resumosDosItens(itens, 'dada')
  // uma peça de dois livros é uma só
  const objetos = resumos.filter((o, i) => resumos.findIndex((x) => x.numero === o.numero) === i)
  const desenhos = objetos.filter((o) => o.miniatura && o.display_mode === 'traco')
  const lista = desenhos.length > 0 ? desenhos : objetos
  // a frase: de uma das peças que têm desenho (que passa a ser o primeiro), com a própria palavra e em duas ou três linhas
  const raiz = (s(l?.pt_text) ?? s(l?.pt) ?? '').toLowerCase().slice(0, 7)
  const naLista = new Set(lista.map((o) => o.itemId))
  const nota = (h: Hipotese) =>
    Math.abs(h.citacaoPt!.length - 90) + (raiz && h.citacaoPt!.toLowerCase().includes(raiz) ? 0 : 400) + (h.alvo.itemId && naLista.has(h.alvo.itemId) ? 0 : 1000)
  const hipotese = hipoteses.filter((h) => h.citacaoPt).sort((x, y) => nota(x) - nota(y))[0] ?? null
  // de obras diferentes, enquanto houver: a mesma palavra vista em três livros confere melhor do que três vezes num só
  const obra = (o: ObjetoResumo) => o.itemId.split('-')[0]!
  const daFrase = lista.find((o) => o.itemId === hipotese?.alvo.itemId)
  const emOrdem = daFrase ? [daFrase, ...lista.filter((o) => o !== daFrase)] : lista
  const escolhidos = emOrdem.filter((o, i) => emOrdem.findIndex((x) => obra(x) === obra(o)) === i).slice(0, quantos)
  for (const o of emOrdem) if (escolhidos.length < quantos && !escolhidos.includes(o)) escolhidos.push(o)
  return { id: glId, de: s(l?.de), en: s(l?.en), objetos: escolhidos, hipotese }
}

/** Por objeto (o número), a certeza da hipótese mais certa entre as dos itens dele. */
async function certezaPorObjeto(pares: readonly (readonly [string | null, Modalidade])[]): Promise<Map<string, Modalidade>> {
  const numeros = await numerosDosItens([...new Set(pares.map(([i]) => i).filter((i): i is string => i !== null))])
  const saida = new Map<string, Modalidade>()
  for (const [item, certeza] of pares) {
    if (item === null) continue
    const numero = numeros.get(item) ?? item
    saida.set(numero, maisCerta(saida.get(numero), certeza))
  }
  return saida
}

/** As formas em outras línguas (`other_forms`, pacote 10: `[{"lingua", "forma"}]`); só as bem formadas; [] sem a coluna. */
function outrasFormas(texto: unknown): { lingua: string; forma: string }[] {
  const lista = json<unknown>(texto, [])
  if (!Array.isArray(lista)) return []
  return lista.flatMap((x) =>
    x && typeof x === 'object' && typeof (x as Record<string, unknown>).lingua === 'string' && typeof (x as Record<string, unknown>).forma === 'string'
      ? [{ lingua: (x as { lingua: string }).lingua, forma: (x as { forma: string }).forma }]
      : [],
  )
}

/** Primeira citação curta de bib_entry.short_cites ({"TESTE": ["Autor 1999"]}). */
function citadaComoDe(texto: unknown): Record<string, string[]> {
  const dados = json<Record<string, unknown>>(texto, {})
  return Object.fromEntries(
    Object.entries(dados).map(([sigla, v]) => [sigla, Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []]),
  )
}
const primeiraCitacao = (c: Record<string, string[]>) => Object.values(c).flat()[0] ?? null
const todasAsCitacoes = (c: Record<string, string[]>) => [...new Set(Object.values(c).flat())]
const tituloDoCsl = (csl: Record<string, unknown> | null) => (csl && typeof csl.title === 'string' ? csl.title : null)

const SQL_REFS = (esq: string) => `SELECT bib_entry_id, item_id FROM ${esq}.bib_ref WHERE bib_entry_id IS NOT NULL AND item_id IS NOT NULL`

/**
 * As citações das obras pela CSSL (a bibliografia de cada registro, `cssl_obra_citada`, pelos itens a que o registro se
 * liga, `cssl_ligacao`), como linhas `(bib_entry_id, item_id)` iguais às do `bib_ref`; null num pacote sem elas.
 */
async function sqlDasCitacoesDaCssl(): Promise<string | null> {
  try {
    const [anexado] = await executar<L>(`SELECT count(*) AS n FROM pragma_database_list WHERE name = '${ESQUEMA_DA_CSSL}'`)
    if (!n(anexado?.n)) return null
    const [tabela] = await executar<L>(`SELECT count(*) AS n FROM ${ESQUEMA_DA_CSSL}.sqlite_master WHERE type = 'table' AND name = 'cssl_obra_citada'`)
    if (!n(tabela?.n)) return null
    return `SELECT c.bib_id AS bib_entry_id, l.item_id AS item_id FROM ${ESQUEMA_DA_CSSL}.cssl_obra_citada c JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = c.uuid`
  } catch {
    return null
  }
}

/**
 * As obras da bibliografia DO PACOTE, pela citação curta, com quantos objetos citam cada uma. NÃO traz as obras do usuário
 * (`BIB-<aparelho>-<n>`, que moram na camada): a lista viva das telas é `useObrasDaBibliografia()` (src/bibliografia/
 * doUsuario.ts), que junta as duas e tira a obra do usuário já publicada (o redirecionamento `obra`).
 */
export async function obras(): Promise<ObraResumo[]> {
  const refs = [porPublicacao(await publicacoesAbertas(), SQL_REFS), await sqlDasCitacoesDaCssl()].filter((x) => x).join('\nUNION ALL\n') || null
  const linhas = await executar<L>(
    `SELECT b.id, b.csl_json, b.short_cites, b.origin,
       ${refs ? `(SELECT count(DISTINCT coalesce(om.object_id, r.item_id)) FROM (${refs}) r
                  LEFT JOIN main.object_member om ON om.item_id = r.item_id WHERE r.bib_entry_id = b.id)` : '0'} AS objetos
     FROM main.bib_entry b`,
  )
  return linhas
    .map((l): ObraResumo => {
      const csl = json<Record<string, unknown> | null>(l.csl_json, null)
      const citadaComo = citadaComoDe(l.short_cites)
      return { id: s(l.id)!, curta: primeiraCitacao(citadaComo), titulo: tituloDoCsl(csl), origem: s(l.origin), objetos: n(l.objetos) ?? 0, curtas: todasAsCitacoes(citadaComo), csl }
    })
    .sort((x, y) => (x.curta ?? x.id).localeCompare(y.curta ?? y.id, 'pt'))
}

/**
 * Revisão final do bloco 3 (M3): os itens de cada obra de `ligados` (obra → os itens das citações que a pessoa ligou a ela no
 * app, `itensLigadosNoApp`) juntos aos que o pacote liga a ela (`bib_ref`), e quantos objetos eles são (um por objeto, como a
 * seção da página da obra, `resumosDosItens`, e a contagem da lista, `obras()`).
 */
export async function objetosDasObrasComLigados(ligados: ReadonlyMap<string, readonly string[]>): Promise<Map<string, { itens: string[]; objetos: number }>> {
  const saida = new Map<string, { itens: string[]; objetos: number }>()
  if (ligados.size === 0) return saida
  const daCssl = await sqlDasCitacoesDaCssl()
  const linhas = [
    ...(await linhasPorPublicacao(
      (esq) => `SELECT DISTINCT bib_entry_id, item_id FROM ${esq}.bib_ref WHERE bib_entry_id IN ${EM_IDS} AND item_id IS NOT NULL`,
      { $ids: ids([...ligados.keys()]) },
    )),
    ...(daCssl ? await executar<L>(`SELECT DISTINCT bib_entry_id, item_id FROM (${daCssl}) WHERE bib_entry_id IN ${EM_IDS}`, { $ids: ids([...ligados.keys()]) }) : []),
  ]
  const doPacote = new Map<string, string[]>()
  for (const l of linhas) doPacote.set(s(l.bib_entry_id)!, [...(doPacote.get(s(l.bib_entry_id)!) ?? []), s(l.item_id)!])
  const porObra = [...ligados].map(([obra, itens]): [string, string[]] => [obra, [...new Set([...(doPacote.get(obra) ?? []), ...itens])]])
  const numeros = await numerosDosItens([...new Set(porObra.flatMap(([, itens]) => itens))])
  for (const [obra, itens] of porObra) {
    saida.set(obra, { itens, objetos: new Set(itens.map((i) => numeros.get(i)).filter((x) => x !== undefined)).size })
  }
  return saida
}

/** Uma obra DO PACOTE (`bib_entry`). A obra do usuário (`BIB-<aparelho>-<n>`) se lê da camada (`useObraSkc`). */
export async function obra(bibId: string): Promise<Obra | null> {
  const [l] = await executar<L>('SELECT * FROM main.bib_entry WHERE id = $id', { $id: bibId })
  if (!l) return null
  const csl = json<Record<string, unknown> | null>(l.csl_json, null)
  const citadaComo = citadaComoDe(l.short_cites)
  const daCssl = await sqlDasCitacoesDaCssl()
  const refs = [
    ...(await linhasPorPublicacao((esq) => `SELECT item_id FROM ${esq}.bib_ref WHERE bib_entry_id = $id AND item_id IS NOT NULL`, { $id: bibId })),
    ...(daCssl ? await executar<L>(`SELECT item_id FROM (${daCssl}) WHERE bib_entry_id = $id`, { $id: bibId }) : []),
  ]
  return {
    id: s(l.id)!,
    curta: primeiraCitacao(citadaComo),
    titulo: tituloDoCsl(csl),
    chicago: s(l.chicago),
    chicagoHtml: s(l.chicago_html),
    citadaComo,
    curtas: todasAsCitacoes(citadaComo),
    origem: s(l.origin),
    csl,
    objetos: await resumosDosItens([...new Set(refs.map((r) => s(r.item_id)!))], 'fonte'),
  }
}

const SQL_SITIO = (esq: string, sigla: string, onde: string, semAbb = false) => `
  SELECT '${sigla}' AS sigla, st.*, g.pt AS gl_pt, g.parent_id AS regiao_id, coalesce(pai.pt, pai.de) AS regiao_nome,
    coalesce(ac.objetos, 0) AS objetos
  FROM ${esq}.site st LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
  LEFT JOIN main.glossary_entry pai ON pai.id = g.parent_id
  LEFT JOIN (${SQL_OBJETOS_POR_SITIO(esq, semAbb)}) ac ON ac.sid = st.id
  WHERE ${onde}`

/**
 * Os objetos de cada sítio (o achado, `findspot`), numa passada só pelas asserções, agrupada por sítio (Tarefa 27). As
 * subconsultas correlacionadas de antes percorriam todas as asserções de item para cada sítio (o índice só servia ao tipo):
 * com a segunda passada do IPIAO, 2 s no navegador para abrir Sítios e o mapa. Os «do texto» não se contam aqui: o cartão do
 * mapa os conta dos objetos carregados, com os das mesclas e o livro de cada um (Tarefa 6, revisão da Tarefa 26, M3).
 */
const SQL_OBJETOS_POR_SITIO = (esq: string, semAbb = false) => `
  SELECT a.site_id AS sid, count(DISTINCT coalesce(om.object_id, a.subject_id)) AS objetos
  FROM ${esq}.assertion a LEFT JOIN main.object_member om ON om.item_id = a.subject_id
  WHERE a.subject_type = 'item' AND a.field = 'findspot' AND a.site_id IS NOT NULL${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb, 'a.subject_id')}
  GROUP BY a.site_id`

/**
 * Os objetos de cada sítio por período (o filtro de período dos Sítios, 29/11/2026): a mesma passada de `SQL_OBJETOS_POR_SITIO`,
 * agrupada também pelas duas letras do número do objeto. O que não é número (o item sem objeto) fica de fora no app.
 */
const SQL_OBJETOS_POR_SITIO_E_PERIODO = (esq: string, sigla: string, semAbb = false) => `
  SELECT '${sigla}' AS sigla, a.site_id AS sid, coalesce(om.object_id, a.subject_id) AS numero
  FROM ${esq}.assertion a LEFT JOIN main.object_member om ON om.item_id = a.subject_id
  WHERE a.subject_type = 'item' AND a.field = 'findspot' AND a.site_id IS NOT NULL${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb, 'a.subject_id')}
  GROUP BY a.site_id, coalesce(om.object_id, a.subject_id)`

/** Para cada sítio do pacote (`<SIGLA>-<n>`), quantos objetos de cada período (cada objeto uma vez por sítio, como `objetos`). */
export async function objetosDosSitiosPorPeriodo(): Promise<PorPeriodo> {
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_OBJETOS_POR_SITIO_E_PERIODO(esq, sigla, capitulos.has(sigla)))
  const mapa = new Map<string, Map<CodigoDePeriodo, number>>()
  for (const l of linhas) somar(mapa, `${s(l.sigla)}-${n(l.sid)}`, periodoDoNumero(s(l.numero) ?? ''))
  if (await temTabelaDaCssl('cssl_sitio')) {
    const daCssl = await executar<L>(
      `SELECT DISTINCT st.numero, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st
         JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.sitio_uuid = st.uuid
         JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL`,
    )
    for (const l of daCssl) somar(mapa, `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`, periodoDoNumero(s(l.objeto) ?? ''))
  }
  return mapa
}

/**
 * O nome de um sítio como as telas o mostram (auditoria de UI de 04/12/2026, N-2): o mesmo hífen em todos. Os livros usam o
 * hífen inseparável («Bet‑Shean»), a CSSL o comum («Bet-Shemesh»); lado a lado na lista, pareciam grafias diferentes. O
 * literal do livro fica como impresso.
 */
export const nomeDeSitioParaExibir = (nome: string): string => nome.replace(/[\u2010\u2011]/g, '-')

// ---------------------------------------------------------------------------
// A classe do artefato (pedido do usuário de 04/12/2026; src/banco/classes.ts)
// ---------------------------------------------------------------------------

/** A classe de um objeto do pacote e a fonte que a deu (a sigla do livro, «NUNN», ou «CSSL»), para a linha «Classe» da ficha. */
export interface ClasseComFonte {
  classe: Classe
  fonte: string
}

let classes: { motor: number; comFonte: Promise<ReadonlyMap<string, ClasseComFonte>>; mapa: Promise<ReadonlyMap<string, Classe>> } | null = null

function lerClassesGuardadas() {
  const motor = geracaoDoBanco()
  if (classes?.motor !== motor) {
    const comFonte = lerClasses()
    const entrada = { motor, comFonte, mapa: comFonte.then((m) => new Map([...m].map(([numero, c]) => [numero, c.classe]))) }
    classes = entrada
    // Uma falha não fica guardada (a próxima vez lê de novo); quem pediu a recebe por `comFonte` ou por `mapa`, e a outra, que
    // ninguém espera, não sobra como erro sem dono.
    entrada.mapa.catch(() => {
      if (classes === entrada) classes = null
    })
  }
  return classes
}

/**
 * A classe de cada objeto do pacote (número → classe; o que não tem classe fica de fora: «Sem classe»). Na ordem das fontes:
 * o tipo de artefato do livro (`item_vocab`), a série do livro em capítulos, a CSSL. Guardado enquanto o mesmo pacote está aberto.
 */
export function classesDosObjetos(): Promise<ReadonlyMap<string, Classe>> {
  return lerClassesGuardadas().mapa
}

/** A classe que o pacote dá a um objeto e a fonte dela; null: «Sem classe» no pacote. */
export async function classeDoObjetoNoPacote(numero: string): Promise<ClasseComFonte | null> {
  return (await lerClassesGuardadas().comFonte).get(numero) ?? null
}

async function lerClasses(): Promise<ReadonlyMap<string, ClasseComFonte>> {
  const mapa = new Map<string, ClasseComFonte>()
  const guardar = (numero: string | null, c: Classe | null, fonte: string) => {
    if (numero && c && !mapa.has(numero)) mapa.set(numero, { classe: c, fonte })
  }
  // 1. o tipo de artefato do livro (o primeiro do item, pela certeza)
  // um livro por vez: o que não tem a tabela (a tradução, um pacote antigo) não derruba os outros
  const vocab = (
    await Promise.all(
      (await publicacoesAbertas()).map((p) =>
        executar<L>(
          `SELECT om.object_id AS numero, iv.code AS codigo, '${p.sigla}' AS sigla FROM ${p.esquema}.item_vocab iv JOIN main.object_member om ON om.item_id = iv.item_id
            WHERE iv.list = 'artifact_type' ORDER BY om.object_id, iv.certainty DESC`,
        ).catch((): L[] => []),
      ),
    )
  ).flat()
  for (const l of vocab) guardar(s(l.numero), classeDoCodigo(s(l.codigo) ?? ''), s(l.sigla) ?? '')
  // 2. a série do livro em capítulos (a Nunn)
  const capitulos = await livrosEmCapitulos()
  const pubs = (await publicacoesAbertas()).filter((p) => capitulos.has(p.sigla))
  const series = pubs.length
    ? await executar<L>(
        pubs
          .map((p) => `SELECT om.object_id AS numero, i.series AS serie, i.heading_path AS caminho, '${p.sigla}' AS sigla FROM ${p.esquema}.item i JOIN main.object_member om ON om.item_id = i.id WHERE i.series IS NOT NULL AND i.series != ''`)
          .join(' UNION ALL '),
      ).catch((): L[] => [])
    : []
  for (const l of series) guardar(s(l.numero), classeDaSerie(s(l.serie) ?? '', s(l.caminho)), s(l.sigla) ?? '')
  // 3. a CSSL
  if (await temTabelaDaCssl('cssl_ligacao')) {
    const daCssl = await executar<L>(
      `SELECT g.objeto AS numero, r.objeto AS texto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
        WHERE g.objeto IS NOT NULL ORDER BY g.objeto, r.identificador`,
    )
    for (const l of daCssl) guardar(s(l.numero), classeDaCssl(s(l.texto)), 'CSSL')
  }
  // 4. o marfim (05/12/2026): o objeto de marfim que ficou sem classe, pelo material no campo 5 ou 11
  const deMarfim = (
    await Promise.all(
      (await publicacoesAbertas()).map((p) =>
        executar<L>(
          `SELECT DISTINCT om.object_id AS numero, '${p.sigla}' AS sigla FROM ${p.esquema}.catalog_field cf JOIN main.object_member om ON om.item_id = cf.item_id
            WHERE cf.category IN (5, 11) AND (cf.literal LIKE '%elfenbein%' OR cf.literal LIKE '%ivory%' OR cf.literal LIKE '%marfim%')`,
        ).catch((): L[] => []),
      ),
    )
  ).flat()
  for (const l of deMarfim) {
    const numero = s(l.numero)
    if (!numero) continue
    if (!mapa.has(numero)) mapa.set(numero, { classe: 'marfim', fonte: s(l.sigla) ?? '' })
  }
  return mapa
}

/** Os pares sítio → objeto do pacote (cada objeto uma vez por sítio; os da CSSL em `CSSL-<n>`), para o filtro por classe do mapa. */
export async function objetosDoPacotePorSitio(): Promise<{ sitio: string; numero: string }[]> {
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_OBJETOS_POR_SITIO_E_PERIODO(esq, sigla, capitulos.has(sigla)))
  const pares = linhas.map((l) => ({ sitio: `${s(l.sigla)}-${n(l.sid)}`, numero: s(l.numero) ?? '' }))
  if (await temTabelaDaCssl('cssl_sitio')) {
    const daCssl = await executar<L>(
      `SELECT DISTINCT st.numero, g.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st
         JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.sitio_uuid = st.uuid
         JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.item_id LIKE 'CSSL-%' AND g.objeto IS NOT NULL`,
    )
    for (const l of daCssl) pares.push({ sitio: `${PREFIXO_DO_SITIO_DA_CSSL}${n(l.numero)}`, numero: s(l.objeto) ?? '' })
  }
  return pares.filter((p) => p.numero !== '')
}

function sitioResumoDe(l: L): SitioResumo {
  return {
    id: `${s(l.sigla)}-${n(l.id)}`,
    nome: nomeDeSitioParaExibir(s(l.gl_pt) ?? s(l.literal_name)!),
    literal: s(l.literal_name)!,
    glId: s(l.name_entry_id),
    lat: n(l.lat),
    lon: n(l.lon),
    regiao: s(l.regiao_id) ? { id: s(l.regiao_id)!, nome: s(l.regiao_nome) ?? s(l.regiao_id)! } : null,
    objetos: n(l.objetos) ?? 0,
    aproximada: /^aproximada:/.test(s(l.coord_note) ?? ''),
  }
}

/** Os sítios de todas as publicações, em ordem alfabética. O id é "<SIGLA>-<n>". */
export async function sitios(): Promise<SitioResumo[]> {
  // a Abb. do livro em capítulos nunca é objeto de um sítio (decisão 106; revisão do branch da Nunn, M4)
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_SITIO(esq, sigla, '1', capitulos.has(sigla)))
  const daCssl = (await sitiosDaCssl()).map((x) => x.resumo)
  return [...linhas.map(sitioResumoDe), ...daCssl].sort((x, y) => x.nome.localeCompare(y.nome, 'pt'))
}

export async function sitio(id: string): Promise<Sitio | null> {
  if (RE_SITIO_DA_CSSL.test(id)) {
    const x = (await sitiosDaCssl()).find((y) => y.resumo.id === id)
    if (!x) return null
    const itens = (await itensDosSitiosDaCssl([id])).get(id) ?? []
    return {
      ...x.resumo,
      gradeRef: null,
      metodo: null,
      fonteDaCoordenada: x.fonte,
      notaDaCoordenada: null,
      nota: null,
      objetos: await resumosDosItens(itens, 'dada'),
    }
  }
  const partes = /^(.+)-(\d+)$/.exec(id)
  const pub = partes && (await publicacoesAbertas()).find((p) => p.sigla === partes[1])
  if (!partes || !pub) return null
  const semAbb = (await livrosEmCapitulos()).has(pub.sigla)
  const [l] = await executar<L>(SQL_SITIO(pub.esquema, pub.sigla, 'st.id = $id', semAbb), { $id: Number(partes[2]) })
  if (!l) return null
  const itens = await executar<L>(
    `SELECT DISTINCT a.subject_id AS item_id FROM ${pub.esquema}.assertion a
     WHERE a.site_id = $id AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(pub.esquema, semAbb, 'a.subject_id')}`,
    { $id: Number(partes[2]) },
  )
  const { id: idDoSitio, nome, literal, glId, lat, lon, regiao } = sitioResumoDe(l)
  return {
    id: idDoSitio,
    nome,
    literal,
    glId,
    lat,
    lon,
    regiao,
    gradeRef: s(l.grid_ref),
    metodo: s(l.coord_method) as Sitio['metodo'],
    fonteDaCoordenada: s(l.coord_source),
    notaDaCoordenada: s(l.coord_note),
    nota: s(l.note),
    objetos: await resumosDosItens(itens.map((x) => s(x.item_id)!), 'fonte'),
  }
}

/**
 * Os objetos do livro achados em cada um destes sítios (`<SIGLA>-<n>`; um `SI-…` ou um id estranho fica vazio), uma consulta
 * por publicação (`site_id IN (…)`). Cada objeto aparece uma vez, no primeiro sítio da lista em que o livro o põe (a lista vem
 * do topo para baixo: o todo, depois as partes; ou o destino, depois os absorvidos). Cada sítio pedido tem a sua entrada, na
 * ordem pedida; os objetos de cada um na ordem das fontes.
 */
export async function objetosDosSitios(idsDosSitios: readonly string[]): Promise<Map<string, ObjetoResumo[]>> {
  const saida = new Map<string, ObjetoResumo[]>(idsDosSitios.map((id) => [id, []]))
  const pubs = await publicacoesAbertas()
  const posicao = new Map<string, number>()
  idsDosSitios.forEach((id, i) => {
    if (!posicao.has(id)) posicao.set(id, i)
  })
  // item → o sítio pedido mais perto do topo em que ele está
  const sitioDoItem = new Map<string, string>()
  const capitulos = await livrosEmCapitulos()
  for (const p of pubs) {
    const numeros = idsDosSitios.flatMap((id) => {
      const partes = /^(.+)-(\d+)$/.exec(id)
      return partes && partes[1] === p.sigla ? [Number(partes[2])] : []
    })
    if (numeros.length === 0) continue
    const linhas = await executar<L>(
      `SELECT DISTINCT a.subject_id AS item_id, a.site_id FROM ${p.esquema}.assertion a
       WHERE a.site_id IN ${EM_IDS} AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(p.esquema, capitulos.has(p.sigla), 'a.subject_id')}`,
      { $ids: JSON.stringify(numeros) },
    )
    for (const l of linhas) {
      const item = s(l.item_id)!
      const sitio = `${p.sigla}-${n(l.site_id)}`
      const atual = sitioDoItem.get(item)
      if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoItem.set(item, sitio)
    }
  }
  // as peças só da CSSL nos sítios `CSSL-<n>`
  for (const [sitio, itens] of await itensDosSitiosDaCssl(idsDosSitios)) {
    for (const item of itens) {
      const atual = sitioDoItem.get(item)
      if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoItem.set(item, sitio)
    }
  }
  if (sitioDoItem.size === 0) return saida
  const resumos = await resumosDosItens([...sitioDoItem.keys()], 'fonte')
  // Um objeto de vários itens: vale o sítio mais perto do topo entre os dos itens dele.
  const sitioDoObjeto = new Map<string, string>()
  const numeros = await numerosDosItens([...sitioDoItem.keys()])
  for (const [item, sitio] of sitioDoItem) {
    const numero = numeros.get(item)!
    const atual = sitioDoObjeto.get(numero)
    if (atual === undefined || posicao.get(sitio)! < posicao.get(atual)!) sitioDoObjeto.set(numero, sitio)
  }
  for (const r of resumos) saida.get(sitioDoObjeto.get(r.numero)!)?.push(r)
  return saida
}

/**
 * Os números dos objetos do pacote achados em cada árvore de sítios, na ordem das árvores: o que `objetosDosSitios(arvore)` dá, só
 * os números (`o.numero`), para todas as árvores de uma vez (Tarefa 25b da Nunn): uma consulta por publicação e uma pelos números,
 * em vez das ~85 rodadas de achado, resumo, apelidos e números do pacote real. As árvores podem ter sítios em comum (uma parte
 * com partes é uma árvore e está na do todo): o objeto conta em cada uma em que foi achado.
 */
export async function numerosDosObjetosNasArvores(arvores: readonly (readonly string[])[]): Promise<ReadonlySet<Numero>[]> {
  const pedidos = [...new Set(arvores.flat())]
  const sitiosDoItem = new Map<string, Set<string>>()
  const capitulos = await livrosEmCapitulos()
  for (const p of await publicacoesAbertas()) {
    const numeros = pedidos.flatMap((id) => {
      const partes = /^(.+)-(\d+)$/.exec(id)
      return partes && partes[1] === p.sigla ? [Number(partes[2])] : []
    })
    if (numeros.length === 0) continue
    // o item precisa existir (como no resumo de `objetosDosSitios`)
    const linhas = await executar<L>(
      `SELECT DISTINCT a.subject_id AS item_id, a.site_id FROM ${p.esquema}.assertion a JOIN ${p.esquema}.item i ON i.id = a.subject_id
       WHERE a.site_id IN ${EM_IDS} AND a.subject_type = 'item' AND a.field = 'findspot'${SQL_FORA_AS_ABBILDUNGEN(p.esquema, capitulos.has(p.sigla), 'a.subject_id')}`,
      { $ids: JSON.stringify(numeros) },
    )
    for (const l of linhas) {
      const item = s(l.item_id)!
      const sitios = sitiosDoItem.get(item) ?? new Set<string>()
      sitios.add(`${p.sigla}-${n(l.site_id)}`)
      sitiosDoItem.set(item, sitios)
    }
  }
  for (const [sitio, itens] of await itensDosSitiosDaCssl(pedidos)) {
    for (const item of itens) sitiosDoItem.set(item, (sitiosDoItem.get(item) ?? new Set<string>()).add(sitio))
  }
  const numeros = await numerosDosItens([...sitiosDoItem.keys()])
  return arvores.map((arvore) => {
    const na = new Set(arvore)
    const saida = new Set<Numero>()
    for (const [item, sitios] of sitiosDoItem) if ([...sitios].some((x) => na.has(x))) saida.add(numeros.get(item)!)
    return saida
  })
}

/** `<polygon points="x,y x,y …"/>` → [[x, y], …]; vazio se o formato não é esse. */
export function pontosDoSeletor(selector: string): [number, number][] {
  const pontos = /points\s*=\s*"([^"]*)"/.exec(selector)?.[1]
  if (!pontos) return []
  const pares = pontos
    .trim()
    .split(/\s+/)
    .map((par) => par.split(',').map(Number))
  return pares.every((p) => p.length === 2 && p.every(Number.isFinite)) ? (pares as [number, number][]) : []
}

/** As regiões desenhadas na imagem, com o nome do elemento. */
export async function regioes(imagemId: string): Promise<Regiao[]> {
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT r.id, r.element_id, r.selector, e.label, e.label_pt FROM ${esq}.element_region r
              JOIN ${esq}.element e ON e.id = r.element_id WHERE r.image_id = $id`,
    { $id: imagemId },
  )
  return linhas
    .sort((x, y) => (n(x.id) ?? 0) - (n(y.id) ?? 0))
    .map((l) => ({
      id: n(l.id)!,
      elementoId: s(l.element_id)!,
      elemento: s(l.label_pt) ?? s(l.label)!,
      elementoDe: s(l.label)!,
      selector: s(l.selector)!,
      pontos: pontosDoSeletor(s(l.selector)!),
    }))
}

/** Uma região do pacote para a exportação W3C (Tarefa 15; src/usuario/exportar.ts). */
export interface RegiaoDoLivroParaExportar {
  sigla: string
  elementoId: string
  rotulo: string | null
  rotuloDe: string
  imagem: string
  seletor: string
}

export interface DadosDoLivroParaRegioes {
  regioes: RegiaoDoLivroParaExportar[]
  /** O tamanho em pixels (`width_px`, `height_px`: o quadro da figura antes do giro) das imagens das regiões e das pedidas. */
  tamanhos: Map<string, { largura: number; altura: number }>
  /** Os verbetes das hipóteses do livro sobre cada elemento (`EL-…` → `GL-…`, na ordem da hipótese e do termo). */
  termosDosElementos: Map<string, string[]>
  /** Os elementos pedidos (onde o usuário desenhou): a obra e os rótulos. */
  elementos: Map<string, { sigla: string; rotulo: string | null; rotuloDe: string }>
  /** Por sigla: a obra ("TESTE I"), os autores e a língua (`publication.language`). */
  publicacoes: Map<string, { obra: string; autores: string[]; lingua: string | null }>
}

/**
 * Todas as regiões desenhadas no pacote (`element_region` com o rótulo do elemento), em ordem de (sigla, elemento,
 * imagem). Sozinha: a tela Exportar só as conta.
 */
export async function regioesDoLivro(): Promise<RegiaoDoLivroParaExportar[]> {
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT '${sigla}' AS sigla, r.element_id, r.selector, r.image_id, e.label, e.label_pt
                     FROM ${esq}.element_region r JOIN ${esq}.element e ON e.id = r.element_id`,
  )
  const ordem = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return linhas
    .map((l) => ({
      sigla: s(l.sigla)!,
      elementoId: s(l.element_id)!,
      rotulo: s(l.label_pt),
      rotuloDe: s(l.label) ?? '',
      imagem: s(l.image_id)!,
      seletor: s(l.selector) ?? '',
    }))
    .sort((a, b) => ordem(a.sigla, b.sigla) || ordem(a.elementoId, b.elementoId) || ordem(a.imagem, b.imagem))
}

/**
 * O que a exportação das regiões (W3C Web Annotation) precisa do pacote: todas as regiões desenhadas, o tamanho das imagens
 * (as das regiões e as `imagens` pedidas: imagens do livro onde o usuário desenhou), os verbetes ligados aos elementos pelas
 * hipóteses do livro, os `elementos` pedidos (os do livro sobre os quais o usuário desenhou) e cada publicação.
 */
export async function regioesDoLivroParaExportar(imagens: readonly string[], elementos: readonly string[] = []): Promise<DadosDoLivroParaRegioes> {
  const regioes = await regioesDoLivro()
  const pedidas = [...new Set([...regioes.map((r) => r.imagem), ...imagens])]
  const tamanhos = new Map<string, { largura: number; altura: number }>()
  if (pedidas.length > 0) {
    const ims = await linhasPorPublicacao((esq) => `SELECT id, width_px, height_px FROM ${esq}.image WHERE id IN ${EM_IDS}`, { $ids: ids(pedidas) })
    for (const l of ims) {
      const largura = n(l.width_px)
      const altura = n(l.height_px)
      if (largura && altura && largura > 0 && altura > 0) tamanhos.set(s(l.id)!, { largura, altura })
    }
  }
  const termos = await linhasPorPublicacao(
    (esq) => `SELECT h.target_id, h.id AS hipotese, t.glossary_id, t.ordinal FROM ${esq}.hypothesis h
              JOIN ${esq}.hypothesis_term t ON t.hypothesis_id = h.id WHERE h.target_type = 'element'`,
  )
  termos.sort((a, b) => (s(a.hipotese)! < s(b.hipotese)! ? -1 : s(a.hipotese)! > s(b.hipotese)! ? 1 : (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0)))
  const termosDosElementos = new Map<string, string[]>()
  for (const l of termos) {
    const el = s(l.target_id)!
    const lista = termosDosElementos.get(el) ?? []
    if (!lista.includes(s(l.glossary_id)!)) lista.push(s(l.glossary_id)!)
    termosDosElementos.set(el, lista)
  }
  const doElemento = new Map<string, { sigla: string; rotulo: string | null; rotuloDe: string }>()
  const unicos = [...new Set(elementos)]
  if (unicos.length > 0) {
    const els = await linhasPorPublicacao((esq, sigla) => `SELECT '${sigla}' AS sigla, id, label, label_pt FROM ${esq}.element WHERE id IN ${EM_IDS}`, { $ids: ids(unicos) })
    for (const l of els) doElemento.set(s(l.id)!, { sigla: s(l.sigla)!, rotulo: s(l.label_pt), rotuloDe: s(l.label) ?? '' })
  }
  const pubs = await linhasPorPublicacao((esq) => `SELECT sigla, authors, volume, language FROM ${esq}.publication`)
  const publicacoes = new Map<string, { obra: string; autores: string[]; lingua: string | null }>()
  for (const l of pubs) {
    const autores = json<unknown[]>(l.authors, []).filter((a): a is string => typeof a === 'string' && a.trim() !== '')
    publicacoes.set(s(l.sigla)!, { obra: `${s(l.sigla) ?? ''} ${s(l.volume) ?? ''}`.trim(), autores, lingua: s(l.language)?.trim() || null })
  }
  return { regioes, tamanhos, termosDosElementos, elementos: doElemento, publicacoes }
}

/**
 * O localizador de cada objeto do pacote (CA…) no estilo do `hypothesis.locator` do pacote, para o MEDIATION (Tarefa 15):
 * "TESTE I, Nr. 3" (uma figura da introdução: "Abb."); um objeto com vários itens, os itens separados por "; ", na ordem
 * das fontes. Objetos que o pacote não conhece ficam de fora.
 */
export async function localizadoresDosObjetos(numeros: readonly string[]): Promise<Map<string, string>> {
  const saida = new Map<string, string>()
  const pedidos = [...new Set(numeros)]
  if (pedidos.length === 0) return saida
  const membrosL = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids(pedidos) })
  if (membrosL.length === 0) return saida
  const objetoDoItem = new Map(membrosL.map((l) => [s(l.item_id)!, s(l.object_id)!]))
  const itens = await linhasPorPublicacao(SQL_ITEM, { $ids: ids([...objetoDoItem.keys()]) })
  itens.sort(await comparadorDeFonte())
  const doObjeto = new Map<string, string[]>()
  for (const l of itens) {
    const obj = objetoDoItem.get(s(l.id)!)
    if (!obj) continue
    const ref = referenciaDe(l)
    doObjeto.set(obj, [...(doObjeto.get(obj) ?? []), `${ref.obra}, ${ref.abb ? 'Abb.' : 'Nr.'} ${ref.numero}${ref.sufixo ?? ''}`])
  }
  for (const [obj, lista] of doObjeto) saida.set(obj, lista.join('; '))
  return saida
}

/** Um elemento da imagem de um objeto (`element`), para "Sobre" da nova hipótese (Tarefa 10). */
export interface ElementoDoObjeto {
  id: string
  /** Em português, senão como no texto. */
  rotulo: string
  rotuloDe: string
  pai: string | null
}

/** Os elementos dos itens do objeto (os do artefato não entram: o app ainda não mostra artefatos), na ordem do id. */
export async function elementosDoObjeto(numero: string): Promise<ElementoDoObjeto[]> {
  const m = await membros(numero)
  if (!m) return []
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT id, label, label_pt, parent_id FROM ${esq}.element WHERE target_type = 'item' AND target_id IN ${EM_IDS}`,
    { $ids: ids(m.itens.map((l) => s(l.id)!)) },
  )
  return linhas
    .map((l) => ({ id: s(l.id)!, rotulo: s(l.label_pt) ?? s(l.label) ?? s(l.id)!, rotuloDe: s(l.label) ?? '', pai: s(l.parent_id) }))
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
}

/** Quantas imagens do livro o objeto tem (todas as fontes). O visualizador de uma imagem do usuário põe as dela depois destas. */
/** Os números de todos os objetos do pacote (a tabela `object`: só objetos dos livros), para a numeração SKC (Tarefa 9). */
/**
 * A tabela dos objetos do pacote como subconsulta (`id`, `period_code`): os dos livros (`main.object`) e as peças só da
 * CSSL (CSSL inteira, 30/11/2026), cujo número está na ligação ao item `CSSL-<uuid>`. Sem a CSSL, só `main.object`.
 */
export async function tabelaDosObjetos(): Promise<string> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return 'main.object'
  return `(SELECT id, period_code FROM main.object UNION SELECT objeto AS id, substr(objeto, 1, 2) AS period_code
             FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id LIKE 'CSSL-%' AND objeto IS NOT NULL)`
}

export async function numerosDosObjetos(): Promise<string[]> {
  const linhas = await executar<L>(`SELECT id FROM ${await tabelaDosObjetos()}`)
  return linhas.map((l) => s(l.id)!).filter(Boolean)
}

/**
 * As referências de origem (obra, número; decisão 39) de todos os itens dos objetos de livro dados, na ordem das fontes
 * (a do cabeçalho do Item): a parte dos livros da linha "números nas fontes" (decisão 38), para `formatarReferencias`.
 * Números sem item no pacote ficam de fora.
 */
export async function fontesDosObjetos(numeros: readonly string[]): Promise<ReferenciaDeFonte[]> {
  if (numeros.length === 0) return []
  const membros = await executar<L>(`SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS}`, { $ids: ids(numeros) })
  // Por número: sem linhas de membro, o "número" pode ser o próprio item (como em quantasImagensDoObjeto).
  const comMembros = new Set(membros.map((m) => s(m.object_id)!))
  const doItem = [...membros.map((m) => s(m.item_id)!), ...numeros.filter((nr) => !comMembros.has(nr))]
  const itens = await comApelidos(await linhasPorPublicacao(SQL_ITEM, { $ids: ids(doItem) }))
  return itens.sort(await comparadorDeFonte()).map(referenciaDe)
}

// ---------------------------------------------------------------------------
// Citações no texto do usuário (decisão 40)
// ---------------------------------------------------------------------------

/** As obras de cada publicação aberta, com o volume ("TESTE I"), como as referências de origem as escrevem. */
export async function obrasDoPacote(): Promise<string[]> {
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT DISTINCT i.publication AS sigla, coalesce(i.volume, p.volume) AS volume FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication`,
  )
  return [...new Set(linhas.map((l) => `${s(l.sigla) ?? ''} ${s(l.volume) ?? ''}`.trim()).filter(Boolean))]
}

/**
 * O objeto de cada referência de livro citada (decisão 40), pela `chaveDaFonte`: a mesma correspondência da busca exata
 * (obra com o volume, número, letra, Abb.). Uma referência sem item no pacote fica de fora. Uma consulta só, pelos números.
 */
export async function objetosDasFontes(refs: readonly Pick<ReferenciaDeFonte, 'obra' | 'numero' | 'sufixo' | 'abb'>[]): Promise<Map<string, Numero>> {
  const pedidas = new Set(refs.map((r) => chaveDaFonte(r.obra, r.numero, r.sufixo ?? '', !!r.abb)))
  const achados = new Map<string, Numero>()
  if (pedidas.size === 0) return achados
  const linhas = await linhasPorPublicacao(
    (esq) => `SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume
              FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
              WHERE i.kind IN ('catalog', 'intro_figure', 'figura') AND i.number IN (SELECT value FROM json_each($numeros))`,
    { $numeros: JSON.stringify([...new Set(refs.map((r) => r.numero))]) },
  )
  const doItem = new Map<string, string>()
  for (const l of linhas) {
    const r = referenciaDe(l)
    const chave = chaveDaFonte(r.obra, r.numero, r.sufixo ?? '', !!r.abb)
    if (pedidas.has(chave) && !doItem.has(chave)) doItem.set(chave, s(l.id)!)
  }
  const numeros = await numerosDosItens([...doItem.values()])
  for (const chave of pedidas) {
    const item = doItem.get(chave)
    if (item) achados.set(chave, numeros.get(item)!)
  }
  return achados
}

export async function quantasImagensDoObjeto(numero: string): Promise<number> {
  const membros = await executar<L>('SELECT item_id FROM main.object_member WHERE object_id = $n', { $n: numero })
  const itens = membros.length > 0 ? membros.map((m) => s(m.item_id)!) : [numero]
  const contagens = await linhasPorPublicacao((esq) => `SELECT count(*) AS n FROM ${esq}.image WHERE item_id IN ${EM_IDS}`, { $ids: ids(itens) })
  return contagens.reduce((soma, c) => soma + (n(c.n) ?? 0), 0)
}

/** Uma imagem pelo id, com o número do objeto e quantas imagens o objeto tem (o visualizador). */
export async function imagem(id: string): Promise<(Imagem & { numero: Numero; total: number }) | null> {
  const colImg = await colunasUnidas('image')
  const [linha] = await linhasPorPublicacao((esq) => `SELECT ${colImg(esq)} FROM ${esq}.image WHERE id = $id`, { $id: id })
  if (!linha) return null
  const img = imagemDe(linha)
  const numero = (await numerosDosItens([img.itemId])).get(img.itemId)!
  const membros = await executar<L>('SELECT item_id FROM main.object_member WHERE object_id = $n', { $n: numero })
  const itens = membros.length > 0 ? membros.map((m) => s(m.item_id)!) : [img.itemId]
  const contagens = await linhasPorPublicacao((esq) => `SELECT count(*) AS n FROM ${esq}.image WHERE item_id IN ${EM_IDS}`, { $ids: ids(itens) })
  return { ...img, numero, total: contagens.reduce((soma, c) => soma + (n(c.n) ?? 0), 0) }
}

// ---------------------------------------------------------------------------
// Notas SKC (Parte 2B, Tarefa 6): o que as notas precisam saber do pacote
// ---------------------------------------------------------------------------

/** O que uma nota pode ligar no pacote. */
export type TipoDeAlvoDoPacote = 'verbete' | 'obra' | 'objeto' | 'sitio' | 'grupo'

export interface AlvoDoPacote {
  ref: string
  tipo: TipoDeAlvoDoPacote
  /** Como o alvo se chama: o verbete, a citação da obra, o tipo do objeto, o sítio, o título do grupo. */
  rotulo: string
  /** Objetos: o número (CA00001), em fonte de código; null nos outros. */
  codigo: string | null
}

/**
 * Dos ids dados (`GL-…`, `BIB-…`, número de objeto em maiúsculas, `<SIGLA>-<n>` de sítio, id de grupo), os que existem
 * no pacote, com o rótulo de cada um. Um id que não está no mapa não existe: a nota o mostra como texto, sem link.
 * Uma consulta por tipo, todas em paralelo; nada é lido além do rótulo.
 */
export async function alvosDoPacote(refs: readonly string[]): Promise<Map<string, AlvoDoPacote>> {
  const unicos = [...new Set(refs)]
  const achados = new Map<string, AlvoDoPacote>()
  if (unicos.length === 0) return achados
  const p = { $ids: ids(unicos) }
  const sub = await temSubcolecoes()
  const [verbetesL, obrasL, objetosL, sitiosL, gruposL] = await Promise.all([
    executar<L>(`SELECT id, coalesce(pt, de, id) AS rotulo FROM main.glossary_entry WHERE id IN ${EM_IDS}`, p),
    executar<L>(`SELECT id, csl_json, short_cites FROM main.bib_entry WHERE id IN ${EM_IDS}`, p),
    executar<L>(`SELECT object_id, min(item_id) AS item_id FROM main.object_member WHERE object_id IN ${EM_IDS} GROUP BY object_id`, p),
    linhasPorPublicacao(
      (esq, sigla) => `SELECT '${sigla}-' || st.id AS id, coalesce(g.pt, st.literal_name) AS rotulo FROM ${esq}.site st
                       LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id WHERE '${sigla}-' || st.id IN ${EM_IDS}`,
      p,
    ),
    linhasPorPublicacao(
      (esq) => `SELECT g.id, g.title_pt, g.title_de, ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)} FROM ${esq}.author_group g WHERE g.id IN ${EM_IDS}`,
      p,
    ),
  ])
  for (const l of verbetesL) achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'verbete', rotulo: s(l.rotulo)!, codigo: null })
  for (const l of obrasL) {
    const csl = json<Record<string, unknown> | null>(l.csl_json, null)
    const rotulo = primeiraCitacao(citadaComoDe(l.short_cites)) ?? tituloDoCsl(csl) ?? s(l.id)!
    achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'obra', rotulo, codigo: null })
  }
  if (objetosL.length > 0) {
    const resumos = await resumosDosItens(objetosL.map((l) => s(l.item_id)!), 'dada')
    const tipos = new Map(resumos.map((r) => [r.numero, r.tipo]))
    for (const l of objetosL) {
      const numero = s(l.object_id)!
      achados.set(numero, { ref: numero, tipo: 'objeto', rotulo: tipos.get(numero) ?? numero, codigo: numero })
    }
  }
  for (const l of sitiosL) achados.set(s(l.id)!, { ref: s(l.id)!, tipo: 'sitio', rotulo: s(l.rotulo)!, codigo: null })
  // O rótulo do grupo como nas telas e na origem dos casos da Revisão (`rotuloDoGrupoDaLinha`).
  for (const l of gruposL) {
    const id = s(l.id)!
    achados.set(id, { ref: id, tipo: 'grupo', rotulo: rotuloDoGrupoDaLinha(l) ?? id, codigo: null })
  }
  return achados
}

/** Os trechos que descrevem o objeto (`passage_item.role = 'describes'`): o que uma nota sobre o objeto ancora. */
export async function trechosDoObjeto(numero: string): Promise<TrechoDaFonte[]> {
  const m = await membros(numero)
  if (!m) return []
  const linhas = await linhasComCaminho(
    (esq, sigla, caminho) => `SELECT p.id, p.text, ${caminho} AS heading_path, '${sigla}' AS sigla FROM ${esq}.passage_item pi
              JOIN ${esq}.passage p ON p.id = pi.passage_id WHERE pi.role = 'describes' AND pi.item_id IN ${EM_IDS}`,
    { $ids: ids(m.itens.map((l) => s(l.id)!)) },
  )
  return linhas.map(trechoDaFonteDe).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
}

/**
 * Os trechos com estes ids no pacote de agora (os que já não existem não vêm). `null` é "fonte indisponível": nenhuma
 * publicação aberta, então nada se pode dizer sobre os trechos (não é o mesmo que "os trechos saíram do pacote").
 */
export async function trechosDaFonte(trechos: readonly string[]): Promise<TrechoDaFonte[] | null> {
  if (trechos.length === 0) return []
  if ((await publicacoesAbertas()).length === 0) return null
  const linhas = await linhasComCaminho(
    (esq, sigla, caminho) => `SELECT p.id, p.text, ${caminho} AS heading_path, '${sigla}' AS sigla FROM ${esq}.passage p WHERE p.id IN ${EM_IDS}`,
    { $ids: ids([...new Set(trechos)]) },
  )
  return linhas.map(trechoDaFonteDe)
}

const trechoDaFonteDe = (l: L): TrechoDaFonte => ({ id: s(l.id)!, texto: s(l.text) ?? '', caminho: caminhoDoTrecho(l.heading_path, s(l.sigla)) })

/** Como `linhasPorPublicacao`, com a coluna do caminho de títulos de cada esquema (`colunaDoCaminho`) para a montagem. */
async function linhasComCaminho(montar: (esq: string, sigla: string, caminho: string) => string, parametros: Params = {}): Promise<L[]> {
  const pubs = await publicacoesAbertas()
  if (pubs.length === 0) return []
  const partes = await Promise.all(pubs.map(async (p) => montar(p.esquema, p.sigla, await colunaDoCaminho(p.esquema))))
  return executar<L>(partes.join('\nUNION ALL\n'), parametros)
}

/**
 * Os apelidos de cada item (`item_alias`, pacote 7+; a Nunn: «Tf. 44,12», «Gl. 12», «AI/Nr. 907»): o de prancha primeiro, depois
 * o de catálogo. Item sem apelido (ou pacote sem a tabela) fica fora do mapa.
 */
export async function apelidosDosItens(itens: readonly string[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  if (itens.length === 0) return saida
  const pubs = []
  for (const p of await publicacoesAbertas()) if (await temTabela(p.esquema, 'item_alias')) pubs.push(p)
  if (pubs.length === 0) return saida
  const linhas = await executar<L>(
    pubs.map((p) => `SELECT item_id, alias, kind FROM ${p.esquema}.item_alias WHERE item_id IN ${EM_IDS}`).join(' UNION ALL '),
    { $ids: ids(itens) },
  )
  linhas.sort((x, y) => Number(x.kind !== 'prancha') - Number(y.kind !== 'prancha') || (s(x.alias)! < s(y.alias)! ? -1 : 1))
  for (const l of linhas) saida.set(s(l.item_id)!, [...(saida.get(s(l.item_id)!) ?? []), s(l.alias)!])
  return saida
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

/**
 * Os trechos `ids` do esquema como trechos do § (o português, os termos, o caminho de títulos e as correções de leitura em
 * UTF-16), na ordem pedida; o inglês alinhado fica vazio. `pagina` converte a página do banco na impressa. Para a seção do
 * livro em capítulos (src/banco/leitura.ts).
 */
export async function trechosDoLivro(esq: string, sigla: string, idsDosTrechos: readonly string[], pagina: (p: number | null) => number | null = (p) => p): Promise<TrechoDoParagrafo[]> {
  if (idsDosTrechos.length === 0) return []
  const [linhas, correcoes] = await Promise.all([
    executar<L>(
      `SELECT p.id, p.kind, p.ordinal, p.text, p.page, p.translation_state, p.translation_stale, r.texto, r.termos, ${await colunaDoCaminho(esq)} AS heading_path
       FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id IN ${EM_IDS}`,
      { $ids: ids(idsDosTrechos) },
    ),
    correcoesDosTrechos(esq, idsDosTrechos),
  ])
  const porId = new Map(linhas.map((l) => [s(l.id)!, l]))
  return idsDosTrechos.flatMap((id) => {
    const l = porId.get(id)
    if (!l) return []
    const texto = s(l.text) ?? ''
    return [
      {
        id,
        texto,
        caminho: caminhoDoTrecho(l.heading_path, sigla),
        ordinal: n(l.ordinal) ?? 0,
        pagina: pagina(n(l.page)),
        portugues: s(l.texto),
        termos: termos(l.termos),
        estado: s(l.translation_state) as TrechoDoParagrafo['estado'],
        desatualizada: b(l.translation_stale),
        ingles: null,
        correcoes: correcoesEmUtf16(texto, correcoes.get(id) ?? []),
        correcoesDoIngles: [],
        paginaDoIngles: null,
      },
    ]
  })
}

// ---------------------------------------------------------------------------
// O livro em parágrafos (etapa 4: o GGG e a tradução inglesa, o GGIG; pacote 11)
// ---------------------------------------------------------------------------

/** O esquema tem a tabela? (`correcao_de_leitura` falta num pacote 5–10.) Uma vez por pacote aberto (`doEsquema`). */
function temTabela(esq: string, nome: string): Promise<boolean> {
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
function traducoesAbertas(): Promise<TraducaoAberta[]> {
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
async function correcoesDosTrechos(esq: string, trechos: readonly string[]): Promise<Map<string, CorrecaoDeLeitura[]>> {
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
  const interno = grupos.at(-1)
  if (!interno) return { caminho: [], grupos: [], interno: null }
  const passos = grupos.flatMap((g) => {
    const rotulo = rotuloDoGrupoDaLinha(g)
    return rotulo ? [{ id: s(g.id)!, rotulo }] : []
  })
  const obra = `${s(interno.publication) ?? ''} ${s(interno.volume) ?? ''}`.trim()
  return { caminho: [obra, ...passos.map((p) => p.rotulo)].filter(Boolean), grupos: passos, interno: { id, subcolecao: !!s(interno.parent_id) } }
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
async function primeirasFrases(esq: string, numeros: readonly number[]): Promise<Map<number, string>> {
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

/**
 * As hipóteses sustentadas pelos trechos `ids` (`hypothesis.passage_id`) do banco `esq` (segunda passada do GGG, q8), na ordem
 * dos trechos em `ids` e, em cada um, pela posição da citação. Vale para qualquer livro: o § do GGG e a seção da Nunn
 * (segunda passada da Nunn, n8; `detalheDaSecao`).
 */
export async function hipotesesDosTrechos(esq: string, idsDosTrechos: readonly string[]): Promise<Hipotese[]> {
  const linhas = await executar<L>(SQL_HIPOTESE(esq, `h.passage_id IN ${EM_IDS}`, await temNivelAutomatico()), { $ids: ids(idsDosTrechos) })
  const ordem = new Map(idsDosTrechos.map((id, i) => [id, i]))
  return linhas
    .map(hipoteseDe)
    .sort((x, y) => (ordem.get(x.passagemId!) ?? 0) - (ordem.get(y.passagemId!) ?? 0) || (x.citacaoInicio ?? Infinity) - (y.citacaoInicio ?? Infinity) || x.id.localeCompare(y.id))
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

/** «Autora – Autor 2010»: os sobrenomes do CSL, unidos como na Bibliografia comum, e o ano. */
function curtaDoCsl(csl: Record<string, unknown> | null, ano: number | null, sigla: string): string {
  const autores = Array.isArray(csl?.author) ? (csl.author as { family?: unknown; literal?: unknown }[]) : []
  const nomes = autores.map((a) => (typeof a.family === 'string' ? a.family : typeof a.literal === 'string' ? a.literal : null)).filter((x): x is string => !!x)
  const quem = nomes.length > 0 ? nomes.join(' – ') : sigla
  return ano === null ? quem : `${quem} ${ano}`
}

/**
 * O livro em parágrafos e a tradução dele como obras da Bibliografia (Tarefa 26; tela 5): uma entrada por publicação aberta que
 * é livro em parágrafos ou tradução, na ordem das publicações. O id é o da obra igual da Bibliografia comum (o mesmo título e o
 * mesmo ano no CSL; no real, o GGIG citado no GGG), ou `LIVRO-<sigla>`.
 */
export function livrosNaBibliografia(): Promise<LivroNaBibliografia[]> {
  // uma vez por pacote, como `livrosEmParagrafos` (revisão do branch, M7: cada página de obra no computador a pedia de novo)
  const motor = geracaoDoBanco()
  if (livrosNaBibliografiaGuardado?.motor === motor) return livrosNaBibliografiaGuardado.pedido
  const pedido = lerLivrosNaBibliografia()
  const entrada = { motor, pedido }
  livrosNaBibliografiaGuardado = entrada
  pedido.catch(() => {
    if (livrosNaBibliografiaGuardado === entrada) livrosNaBibliografiaGuardado = null
  })
  return pedido
}

let livrosNaBibliografiaGuardado: { motor: number; pedido: Promise<LivroNaBibliografia[]> } | null = null
aoReabrir(() => {
  livrosNaBibliografiaGuardado = null
})

async function lerLivrosNaBibliografia(): Promise<LivroNaBibliografia[]> {
  const pubs = await publicacoesAbertas()
  const livros = await livrosEmParagrafos()
  const saida: LivroNaBibliografia[] = []
  for (const p of pubs) {
    const comTraducao = await temColuna(p.esquema, 'publication', 'translation_of')
    const [l] = await executar<L>(
      `SELECT title, year, csl_json, ${comTraducao ? 'translation_of' : 'NULL AS translation_of'} FROM ${p.esquema}.publication WHERE sigla = $sigla`,
      { $sigla: p.sigla },
    )
    const traducaoDe = s(l?.translation_of)
    if (!l || (!livros.has(p.sigla) && !traducaoDe)) continue
    const esq = p.esquema
    const sub = await temSubcolecoes()
    const [contas] = await executar<L>(
      `SELECT (SELECT count(*) FROM ${esq}.author_group g WHERE g.publication = $sigla${sub ? ' AND g.parent_id IS NULL' : ''}) AS capitulos,
              (SELECT count(DISTINCT locator) FROM ${esq}.passage WHERE locator GLOB '§[0-9]*') AS paragrafos,
              (SELECT count(*) FROM ${esq}.item WHERE kind = 'figura') AS figuras`,
      { $sigla: p.sigla },
    )
    const locators = await executar<L>(`SELECT DISTINCT locator FROM ${esq}.passage WHERE locator GLOB '§[0-9]*'`)
    const numeros = locators.map((x) => numeroDoParagrafo(s(x.locator))).filter((x): x is number => x !== null)
    const csl = json<Record<string, unknown> | null>(l.csl_json, null)
    const titulo = tituloDoCsl(csl) ?? s(l.title) ?? p.sigla
    const ano = n(l.year)
    const [igual] = await executar<L>(
      `SELECT id FROM main.bib_entry
       WHERE lower(trim(json_extract(csl_json, '$.title'))) = lower(trim($titulo))
         AND json_extract(csl_json, '$.issued."date-parts"[0][0]') = $ano
       ORDER BY id LIMIT 1`,
      { $titulo: titulo, $ano: ano },
    )
    saida.push({
      sigla: p.sigla,
      obraId: s(igual?.id) ?? `LIVRO-${p.sigla}`,
      curta: curtaDoCsl(csl, ano, p.sigla),
      titulo,
      csl,
      traducaoDe,
      traducao: null,
      capitulos: n(contas?.capitulos) ?? 0,
      paragrafos: n(contas?.paragrafos) ?? 0,
      figuras: n(contas?.figuras) ?? 0,
      primeiro: numeros.length > 0 ? Math.min(...numeros) : null,
    })
  }
  for (const t of saida) {
    const original = t.traducaoDe ? saida.find((o) => o.sigla === t.traducaoDe) : undefined
    if (original) original.traducao = t.sigla
  }
  return saida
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

// ---------------------------------------------------------------------------------------------------------------------
// A hierarquia do glossário (busca hierárquica, 18/12/2026)
// ---------------------------------------------------------------------------------------------------------------------

/** O pai que vale de cada verbete (`ef`): o do pacote, ou o termo mais amplo escolhido pela pessoa (`pais`). */
const EF = (pais?: ReadonlyMap<string, string>) =>
  pais && pais.size > 0
    ? `ef(id, parent_id) AS (SELECT g.id, coalesce(j.value, g.parent_id) FROM main.glossary_entry g LEFT JOIN json_each($pais) j ON j.key = g.id)`
    : `ef(id, parent_id) AS (SELECT id, parent_id FROM main.glossary_entry)`
const paramDosPais = (pais?: ReadonlyMap<string, string>): Record<string, string> => (pais && pais.size > 0 ? { $pais: JSON.stringify(Object.fromEntries(pais)) } : {})

/**
 * Cada verbete abaixo de `ids` na hierarquia do glossário (o `parent_id` do pacote), em qualquer profundidade, com a raiz (o
 * de `ids` de que desce) e o rótulo. O UNION (e não UNION ALL) para num ciclo: cada par (raiz, verbete) entra uma vez.
 */
export async function abaixoNaHierarquia(ids: readonly string[], pais?: ReadonlyMap<string, string>): Promise<{ raiz: string; id: string; rotulo: string }[]> {
  if (ids.length === 0) return []
  // `pais`: o termo mais amplo que a pessoa escolheu no app (`termoMaisAmplo`, 19/12/2026) vale sobre o do pacote
  const linhas = await executar<L>(
    `WITH RECURSIVE ${EF(pais)},
     arv(raiz, id) AS (
       SELECT parent_id, id FROM ef WHERE parent_id IN (SELECT value FROM json_each($ids))
       UNION SELECT a.raiz, e.id FROM ef e JOIN arv a ON e.parent_id = a.id)
     SELECT a.raiz, a.id, coalesce(g.pt, g.de, g.id) AS rotulo FROM arv a JOIN main.glossary_entry g ON g.id = a.id`,
    { $ids: JSON.stringify(ids), ...paramDosPais(pais) },
  )
  return linhas.map((l) => ({ raiz: s(l.raiz)!, id: s(l.id)!, rotulo: s(l.rotulo)! }))
}

/**
 * Os objetos de cada verbete de `ids` pelas hipóteses (dos livros e da CSSL): verbete → números de objeto (o próprio item,
 * se ainda não tem número). Para contar e ordenar os termos mais específicos; a busca acha os objetos por `itensDosTermos`.
 */
export async function objetosDosTermos(ids: readonly string[]): Promise<Map<string, Set<string>>> {
  const mapa = new Map<string, Set<string>>()
  if (ids.length === 0) return mapa
  const p = { $ids: JSON.stringify(ids) }
  const dosLivros = await linhasPorPublicacao(
    (esq) => `SELECT ht.glossary_id AS gl,
        CASE WHEN h.target_type = 'item' THEN h.target_id WHEN h.target_type = 'element' AND e.target_type = 'item' THEN e.target_id END AS item_id
      FROM ${esq}.hypothesis_term ht JOIN ${esq}.hypothesis h ON h.id = ht.hypothesis_id
      LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
      WHERE ht.glossary_id IN (SELECT value FROM json_each($ids))`,
    p,
  )
  const daCssl = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT ht.glossary_id AS gl, l.item_id FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
           JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid WHERE ht.glossary_id IN (SELECT value FROM json_each($ids))`,
        p,
      )
    : []
  const linhas = [...dosLivros, ...daCssl].filter((l) => s(l.item_id))
  const itens = [...new Set(linhas.map((l) => s(l.item_id)!))]
  const objeto = new Map<string, string>()
  if (itens.length > 0) {
    for (const l of await executar<L>(`SELECT item_id, object_id FROM main.object_member WHERE item_id IN (SELECT value FROM json_each($ids))`, { $ids: JSON.stringify(itens) }))
      objeto.set(s(l.item_id)!, s(l.object_id)!)
    const soDaCssl = itens.filter((i) => i.startsWith('CSSL-') && !objeto.has(i))
    if (soDaCssl.length > 0 && (await tabelaDosObjetos()) !== 'main.object')
      for (const l of await executar<L>(`SELECT item_id, objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN (SELECT value FROM json_each($ids)) AND objeto IS NOT NULL`, {
        $ids: JSON.stringify(soDaCssl),
      }))
        objeto.set(s(l.item_id)!, s(l.objeto)!)
  }
  for (const l of linhas) {
    const gl = s(l.gl)!
    const it = s(l.item_id)!
    let c = mapa.get(gl)
    if (!c) mapa.set(gl, (c = new Set()))
    c.add(objeto.get(it) ?? it)
  }
  return mapa
}

export interface TermoMaisEspecifico {
  id: string
  rotulo: string
  /** Os objetos do termo com os dos termos abaixo dele. */
  objetos: number
  /** Quantos termos há abaixo dele. */
  abaixo: number
}

/** Os termos logo abaixo de um verbete (os filhos), cada um com os objetos dele e dos de baixo, do que tem mais objetos ao que tem menos. */
export async function termosMaisEspecificos(glId: string, pais?: ReadonlyMap<string, string>): Promise<TermoMaisEspecifico[]> {
  const filhos = (await abaixoNaHierarquia([glId], pais)).filter((x) => x.raiz === glId)
  const semInterpretacoes = (await temFacetas()) ? ` AND coalesce(g.broader_type, '') <> 'interpreta'` : ''
  const diretos = (
    await executar<L>(`WITH ${EF(pais)} SELECT e.id FROM ef e JOIN main.glossary_entry g ON g.id = e.id WHERE e.parent_id = $id${semInterpretacoes}`, {
      $id: glId,
      ...paramDosPais(pais),
    })
  ).map((l) => s(l.id)!)
  if (diretos.length === 0) return []
  const debaixo = await abaixoNaHierarquia(diretos, pais)
  const objetos = await objetosDosTermos(filhos.map((x) => x.id))
  const rotulo = new Map(filhos.map((x) => [x.id, x.rotulo] as const))
  return diretos
    .map((id) => {
      const arvore = [id, ...debaixo.filter((x) => x.raiz === id).map((x) => x.id)]
      const todos = new Set(arvore.flatMap((x) => [...(objetos.get(x) ?? [])]))
      return { id, rotulo: rotulo.get(id) ?? id, objetos: todos.size, abaixo: arvore.length - 1 }
    })
    .sort((a, b) => b.objetos - a.objetos || a.rotulo.localeCompare(b.rotulo, 'pt'))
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

/** As facetas e subfacetas do glossário, na ordem do pacote; nenhuma num pacote sem facetas. */
export async function facetasDoGlossario(): Promise<FacetaDoGlossario[]> {
  if (!(await temFacetas())) return []
  const ls = await executar<L>('SELECT code, label, parent, ordinal FROM main.glossary_facet ORDER BY ordinal')
  return ls.map((l) => ({ codigo: s(l.code)!, rotulo: s(l.label)!, pai: s(l.parent), ordem: n(l.ordinal) ?? 0 }))
}

/**
 * O lugar de um verbete do pacote no tesauro (facetas do glossário, 18/12/2026): a faceta (e a de cima), de onde ela veio, o
 * tipo da relação com o termo mais amplo, os termos acima (para a trilha), as interpretações abaixo e os relacionados
 * sugeridos pelos objetos em comum. Num pacote sem facetas: só os termos acima.
 */
export async function lugarNoTesauro(glId: string): Promise<LugarNoTesauro> {
  const comFacetas = await temFacetas()
  const acima = await executar<L>(
    `WITH RECURSIVE sobe(id, nivel) AS (
       SELECT parent_id, 1 FROM main.glossary_entry WHERE id = $id AND parent_id IS NOT NULL
       UNION SELECT g.parent_id, s.nivel + 1 FROM main.glossary_entry g JOIN sobe s ON g.id = s.id WHERE g.parent_id IS NOT NULL AND s.nivel < 12)
     SELECT s.id, coalesce(g.pt, g.de, g.id) AS rotulo FROM sobe s JOIN main.glossary_entry g ON g.id = s.id ORDER BY s.nivel DESC`,
    { $id: glId },
  )
  const ancestrais = acima.map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)! }))
  if (!comFacetas) return { faceta: null, origem: null, relacao: null, ancestrais, interpretacoes: [], sugeridos: [], ligadosNoPacote: [] }
  const [eu] = await executar<L>(
    `SELECT g.facet, g.facet_source, g.broader_type, f.label, f.parent, fp.label AS label_de_cima
       FROM main.glossary_entry g LEFT JOIN main.glossary_facet f ON f.code = g.facet LEFT JOIN main.glossary_facet fp ON fp.code = f.parent
      WHERE g.id = $id`,
    { $id: glId },
  )
  const codigo = s(eu?.facet)
  const faceta = codigo
    ? { codigo, rotulo: s(eu?.label) ?? codigo, acima: s(eu?.parent) ? { codigo: s(eu?.parent)!, rotulo: s(eu?.label_de_cima) ?? s(eu?.parent)! } : null }
    : null
  const filhos = await executar<L>(`SELECT id, coalesce(pt, de, id) AS rotulo FROM main.glossary_entry WHERE parent_id = $id AND broader_type = 'interpreta'`, { $id: glId })
  const temRelacionados = n((await executar<L>("SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'glossary_related'"))[0]?.n) === 1
  const rel = temRelacionados
    ? await executar<L>(
        `SELECT CASE WHEN r.a = $id THEN r.b ELSE r.a END AS id, coalesce(g.pt, g.de, g.id) AS rotulo, r.objetos, r.origem
           FROM main.glossary_related r JOIN main.glossary_entry g ON g.id = CASE WHEN r.a = $id THEN r.b ELSE r.a END
          WHERE r.a = $id OR r.b = $id ORDER BY r.objetos DESC, rotulo`,
        { $id: glId },
      )
    : []
  const objetos = await objetosDosTermos(filhos.map((l) => s(l.id)!))
  const interpretacoes: TermoComObjetos[] = filhos
    .map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: objetos.get(s(l.id)!)?.size ?? 0 }))
    .sort((a, b) => b.objetos - a.objetos || a.rotulo.localeCompare(b.rotulo, 'pt'))
  return {
    faceta,
    origem: s(eu?.facet_source) as OrigemDaFaceta | null,
    relacao: s(eu?.broader_type) as RelacaoComPai | null,
    ancestrais,
    interpretacoes,
    sugeridos: rel.filter((l) => s(l.origem) !== 'usuario').map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: n(l.objetos) ?? 0 })),
    ligadosNoPacote: rel.filter((l) => s(l.origem) === 'usuario').map((l) => ({ id: s(l.id)!, rotulo: s(l.rotulo)!, objetos: n(l.objetos) ?? 0 })),
  }
}
