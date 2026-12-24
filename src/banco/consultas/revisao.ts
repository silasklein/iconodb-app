/** As contagens do Início e as filas da Revisão. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas } from '../cliente'
import type { Contagens } from '../tipos'
import { comApelidos, EM_IDS, ids, type L, linhasPorPublicacao, n, origemDe, porPublicacao, s, temSubcolecoes } from './base'
import { rotuloDoGrupoDaLinha, SQL_COLUNAS_DA_SUBCOLECAO } from './grupos'
import { ALVO_ITEM, temHipotesesDaCssl } from './hipoteses'
import { tabelaDosObjetos } from './regioes'
import { numerosDosItens, SQL_ITEM } from './resumos'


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
