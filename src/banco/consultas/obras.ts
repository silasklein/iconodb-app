/** A bibliografia. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas } from '../cliente'
import { numeroDoParagrafo } from '../paragrafos'
import type { LivroNaBibliografia, Obra, ObraResumo } from '../tipos'
import { EM_IDS, ids, json, type L, linhasPorPublicacao, n, porPublicacao, s, temColuna, temSubcolecoes } from './base'
import { citadaComoDe } from './glossario'
import { livrosEmParagrafos } from './paragrafos'
import { numerosDosItens, resumosDosItens } from './resumos'
import { tabelaDoComum } from './sitios'

export const primeiraCitacao = (c: Record<string, string[]>) => Object.values(c).flat()[0] ?? null
const todasAsCitacoes = (c: Record<string, string[]>) => [...new Set(Object.values(c).flat())]
/**
 * O nome curto da obra: o da primeira citação. O Keel cita pelas primeiras palavras do título («Yadin, Solomon’s City Wall»): aí valem o autor e o ano,
 * como nas outras obras («Yadin 1958», «Blackman e Apted 1914–1953», «Nelson et al. 1930»).
 */
export function curtaDaObra(citadaComo: Record<string, string[]>, csl: Record<string, unknown> | null): string | null {
  const primeira = primeiraCitacao(citadaComo)
  if (primeira === null || !/, /.test(primeira) || /\d{4}/.test(primeira)) return primeira
  const pessoas = (['author', 'editor'] as const).map((k) => csl?.[k]).find((x): x is { family?: string; literal?: string }[] => Array.isArray(x) && x.length > 0) ?? []
  const nomes = pessoas.flatMap((p) => p.family ?? [])
  const anos = ((csl?.issued as { 'date-parts'?: unknown[][] } | undefined)?.['date-parts'] ?? []).flatMap((d) => (typeof d[0] === 'number' ? [d[0]] : []))
  if (nomes.length === 0 || anos.length === 0) return primeira
  const quem = nomes.length > 3 || pessoas.some((p) => p.literal === 'et al.') ? `${nomes[0]} et al.` : nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0]
  return `${quem} ${anos.join('–')}`
}
export const tituloDoCsl = (csl: Record<string, unknown> | null) => (csl && typeof csl.title === 'string' ? csl.title : null)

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
      return { id: s(l.id)!, curta: curtaDaObra(citadaComo, csl), titulo: tituloDoCsl(csl), origem: s(l.origin), objetos: n(l.objetos) ?? 0, curtas: todasAsCitacoes(citadaComo), csl }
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
    curta: curtaDaObra(citadaComo, csl),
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

/** Onde o app tem a obra para ler (`obra_no_app`, 29/12/2026): o livro, pelo volume dele, ou um capítulo. */
export interface ObraNoApp {
  sigla: string
  volume: string
  /** O capítulo, com o título dele como nas Coleções; null: o livro inteiro. */
  capitulo: { id: string; titulo: string } | null
}

/** A obra da bibliografia que é um livro do app ou um capítulo dele; null: não é, ou o pacote não traz a tabela. */
export async function obraNoApp(id: string): Promise<ObraNoApp | null> {
  if (!(await tabelaDoComum('obra_no_app'))) return null
  const abertas = new Map((await publicacoesAbertas()).map((p) => [p.sigla, p.esquema]))
  // o capítulo antes do livro: é o lugar mais certo
  for (const l of await executar<L>('SELECT sigla, volume, grupo FROM main.obra_no_app WHERE bib_id = $id ORDER BY grupo IS NULL, sigla, volume', { $id: id })) {
    const sigla = s(l.sigla)!
    const esquema = abertas.get(sigla)
    if (!esquema) continue
    const grupo = s(l.grupo)
    if (!grupo) return { sigla, volume: s(l.volume) ?? '', capitulo: null }
    const [g] = await executar<L>(`SELECT coalesce(title_pt, title_de) AS titulo FROM ${esquema}.author_group WHERE id = $grupo`, { $grupo: grupo })
    if (g) return { sigla, volume: s(l.volume) ?? '', capitulo: { id: grupo, titulo: s(g.titulo) ?? '' } }
  }
  return null
}

/** As páginas que o PDF do livro não tem (`pagina_que_falta`, 1/1/2027), na ordem do livro. */
export interface PaginaQueFalta {
  /** «29», «404–405». */
  paginas: string
  oQue: string
  trecho: string | null
  peca: string | null
}

/** As do volume; nenhuma quando o pacote não traz a tabela. */
export async function paginasQueFaltam(sigla: string, volume: string): Promise<PaginaQueFalta[]> {
  if (!(await tabelaDoComum('pagina_que_falta'))) return []
  const linhas = await executar<L>('SELECT paginas, o_que, trecho, peca FROM main.pagina_que_falta WHERE sigla = $sigla AND volume = $volume ORDER BY ordem', { $sigla: sigla, $volume: volume })
  return linhas.map((l) => ({ paginas: s(l.paginas)!, oQue: s(l.o_que)!, trecho: s(l.trecho), peca: s(l.peca) }))
}
