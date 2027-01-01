/** Os grupos das Coleções, as subcoleções, a introdução e os vizinhos. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { abreviarReferencia } from '../../leitura/abreviaturas'
import { rotuloDoLivro } from '../../leitura/rotulos'
import { rotuloDaSubcolecao, tituloDoGrupo } from '../../ui/tituloDoGrupo'
import { paralelosDaSecao, versaoDaSecao } from '../../leitura/versaoNova'
import { capitulosAninhados, citadasNoTexto } from '../capitulosAninhados'
import { rotaDoTrecho } from '../rotasDaLeitura'
import { capitulosDeTexto, type TextoDoGrupo } from '../capitulosDeTexto'
import { executar, publicacoesAbertas } from '../cliente'
import { linguaDaObra } from '../linguas'
import { numeroDoParagrafo } from '../paragrafos'
import type {
  AbbildungDoGrupo,
  ContextoDeNavegacao,
  Grupo,
  GrupoDetalhe,
  IntervaloDeParagrafos,
  ModoDeExibicao,
  Numero,
  SubcolecaoResumo,
  TextoDaIntroducao,
  Vizinhos,
} from '../tipos'
import { apelidosDosItens } from './alvos'
import { EM_IDS, esquemasComTipo, ids, json, type L, linhasPorPublicacao, livrosEmCapitulos, n, s, temColuna, temSubcolecoes, termos } from './base'
import { grupoDaCssl, gruposDaCsslGuardados, itensDoGrupoDaCssl, PREFIXO_DO_GRUPO_DA_CSSL } from './cssl'
import { ALVO_ITEM } from './hipoteses'
import { primeirasFrases } from './paragrafos'
import { numerosDosItens, resumosDosItens } from './resumos'


/**
 * As colunas de um grupo da autora que dizem se é subcoleção (`g.parent_id`), o `g.numero` e quantas subcoleções ele tem
 * (`subcolecoes`), lidas de `g`; num pacote 5–8 (`sub` falso), nulas e 0, sem citar colunas que não existem.
 */
export const SQL_COLUNAS_DA_SUBCOLECAO = (esq: string, sub: boolean) =>
  sub
    ? `g.parent_id, g.numero, (SELECT count(*) FROM ${esq}.author_group f WHERE f.parent_id = g.id) AS subcolecoes`
    : 'NULL AS parent_id, NULL AS numero, 0 AS subcolecoes'

/**
 * O rótulo de um grupo da autora numa linha com `title_pt`, `title_de` e as colunas de `SQL_COLUNAS_DA_SUBCOLECAO`, igual na
 * origem dos casos da Revisão, no rótulo das notas e no caminho do § e da leitura: a subcoleção com o seu número antes
 * (`rotuloDaSubcolecao`: «1.2–1.3 <título>», «1. <título>»); o grupo de cima por `tituloDoGrupo` («1. <título>» com
 * subcoleções, decisão 81). null sem título.
 */
export function rotuloDoGrupoDaLinha(l: L): string | null {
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
export const SQL_FORA_AS_ABBILDUNGEN = (esq: string, semAbb: boolean, coluna = 'gi.item_id') =>
  // pela chave do item (um SEARCH por linha), não uma varredura de `item` (consultas.planos.test.ts)
  semAbb ? ` AND NOT EXISTS (SELECT 1 FROM ${esq}.item ab WHERE ab.id = ${coluna} AND ab.kind = 'intro_figure')` : ''

const SQL_OBJETOS_DO_GRUPO = (esq: string, semAbb = false) => `(SELECT count(DISTINCT coalesce(om.object_id, gi.item_id)) FROM ${esq}.author_group_item gi
       LEFT JOIN main.object_member om ON om.item_id = gi.item_id WHERE gi.group_id = g.id${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb)})`

const SQL_GRUPO = (esq: string, onde: string, sub: boolean, semAbb = false, comTipo = false) => `
  SELECT g.id, g.publication, g.volume, g.ordinal, g.path, g.title_de, g.title_pt, g.period_pt, g.intro_passage_id,
    ${SQL_COLUNAS_DA_SUBCOLECAO(esq, sub)},
    ${SQL_OBJETOS_DO_GRUPO(esq, semAbb)} AS objetos,
    (SELECT count(*) FROM ${esq}.author_group_item gi JOIN ${esq}.image im ON im.item_id = gi.item_id
     WHERE gi.group_id = g.id${SQL_FORA_AS_ABBILDUNGEN(esq, semAbb)}) AS imagens,
    coalesce(hip.n, 0) AS hipoteses,
    -- a capa é a de uma peça (revisão do branch da Nunn, M5); no livro em capítulos, o capítulo sem peça mostra a primeira
    -- figura dele (pedido do usuário de 18/12/2026: os capítulos de KATZ, MAQ, MAQ II e YAV ficavam sem imagem). A figura
    -- não entra nas contagens. O desenho de linha vem antes da fotografia (regra do usuário de 23/12 e 31/12/2026).
    (SELECT json_array(im.thumb_path, im.display_mode, coalesce(it.kind, '') <> 'intro_figure', gi.item_id,
      (SELECT om.object_id FROM main.object_member om WHERE om.item_id = gi.item_id)) FROM ${esq}.author_group_item gi
       JOIN ${esq}.image im ON im.item_id = gi.item_id
       LEFT JOIN ${esq}.item it ON it.id = gi.item_id
     WHERE gi.group_id = g.id AND im.thumb_path IS NOT NULL
     ORDER BY (coalesce(it.kind, '') = 'intro_figure'), (coalesce(im.display_mode, 'traco') <> 'traco'), gi.ordinal, im.ordinal LIMIT 1) AS capa
  FROM ${esq}.author_group g
  LEFT JOIN (${SQL_HIPOTESES_POR_GRUPO(esq, comTipo)}) hip ON hip.gid = g.id
  WHERE ${onde}`

/**
 * As hipóteses de cada grupo (as do item e as dos elementos dele), numa passada só pelas hipóteses, agrupada por grupo (Tarefa
 * 27). A subconsulta correlacionada de antes varria `hypothesis` inteira para cada grupo: com as 18 mil hipóteses do IPIAO na
 * segunda passada, 7 s no navegador para abrir as Coleções. Cada hipótese conta uma vez por grupo (o item é único no grupo).
 */
const SQL_HIPOTESES_POR_GRUPO = (esq: string, comTipo: boolean) =>
  comTipo
    ? // a que é sobre um tipo inteiro conta na seção do tipo e nas de cima, e não na da peça que é o alvo dela
      `
  SELECT gid, count(*) AS n FROM (
    SELECT gi.group_id AS gid FROM ${esq}.hypothesis h
      LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
      JOIN ${esq}.author_group_item gi ON gi.item_id = ${ALVO_ITEM}
      WHERE h.id NOT IN (SELECT hypothesis_id FROM ${esq}.hipotese_do_tipo)
    UNION ALL
    SELECT gid FROM (
      WITH RECURSIVE acima(hipotese, gid) AS (
        SELECT hypothesis_id, group_id FROM ${esq}.hipotese_do_tipo
        UNION SELECT a.hipotese, g.parent_id FROM acima a JOIN ${esq}.author_group g ON g.id = a.gid WHERE g.parent_id IS NOT NULL)
      SELECT gid FROM acima)
  ) GROUP BY gid`
    : `
  SELECT gi.group_id AS gid, count(*) AS n FROM ${esq}.hypothesis h
    LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id
    JOIN ${esq}.author_group_item gi ON gi.item_id = ${ALVO_ITEM}
  GROUP BY gi.group_id`

/** O que as telas mostram do capítulo de texto (sem a lista das peças). */
const resumoDoTexto = (t: TextoDoGrupo | undefined) => (t ? { texto: { paginas: t.paginas, citadas: t.citadas } } : {})

function grupoDe(l: L): Grupo {
  const capa = json<[string, string | null, number?, string?, (string | null)?] | null>(l.capa, null)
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
    capa: capa ? { miniatura: capa[0], display_mode: capa[1] as ModoDeExibicao | null, peca: capa[2] !== 0, item: capa[3] ?? null, ...(capa[4] ? { numero: capa[4] } : {}) } : null,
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
  const comTipo = await esquemasComTipo()
  const linhas = await linhasPorPublicacao((esq, sigla) => SQL_GRUPO(esq, onde, sub, capitulos.has(sigla), comTipo.has(esq)), { $pub: publicacao ?? null })
  const [doLivro, emCapitulos, leituras, textos, autores] = await Promise.all([
    paragrafosDosGrupos(linhas.map((l) => s(l.id)!)),
    livrosEmCapitulos(),
    sub ? leiturasDeCima(capitulos, publicacao) : Promise.resolve(new Map<string, string>()),
    sub ? capitulosDeTexto(capitulos) : Promise.resolve(new Map<string, TextoDoGrupo>()),
    autoresDosCapitulos(),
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
        ...(peca?.miniatura && !g.capa ? { capa: { miniatura: peca.miniatura, display_mode: peca.display_mode, peca: true, item: peca.itemId, numero: peca.numero } } : {}),
        ...resumoDoTexto(t),
        paragrafos: intervaloDe(doLivro.get(g.id)?.todos),
        ...(emCapitulos.has(g.publicacao) ? { emCapitulos: true as const } : {}),
        ...(leituras.has(g.id) ? { leitura: leituras.get(g.id)! } : {}),
        ...quemEscreveu(autores, l),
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
  return texto.replace(/^\s*(?:Mapa?\s*\d+(?:\.\d+)*[a-z]?|Abb\.\s*\d+[a-z]?|P[lr]\.\s*[IVXLCDM\d]+[a-z]?|[Ff]ig\.\s*\d+(?:\.\d+)*[a-z]?)\s*[:.–—-]?\s*/, '').trim() || texto.trim()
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
        rotulo: `${rotuloDoLivro(sigla)} ${abreviarReferencia(apelidos.get(s(l.id)!)?.[0] ?? `fig. ${n(l.number) ?? 0}${s(l.suffix) ?? ''}`)}`,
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

/** O primeiro trecho do texto da seção, e se ela é só texto: sem seção dentro e sem peça (a peça pode ser do catálogo, com a entrada dela). */
const SQL_DO_TEXTO = (esq: string) => `(SELECT ap.passage_id FROM ${esq}.author_group_passage ap JOIN ${esq}.passage p ON p.id = ap.passage_id
        WHERE ap.group_id = g.id AND p.kind IN ('running_text', 'period_overview') AND p.locator NOT GLOB '§[0-9]*' ORDER BY ap.ordinal LIMIT 1) AS comeco,
    NOT EXISTS (SELECT 1 FROM ${esq}.author_group f WHERE f.parent_id = g.id)
      AND NOT EXISTS (SELECT 1 FROM ${esq}.author_group_item gi JOIN ${esq}.item i ON i.id = gi.item_id WHERE gi.group_id = g.id AND i.kind <> 'intro_figure') AS so_texto`

/** A rota do texto da seção só de texto; a que é só um título («2 A iconografia…», com o texto na 2.1) leva ao da seguinte. */
function leituraDaSecao(linhas: readonly L[], i: number): { leitura?: string } {
  const l = linhas[i]!
  if (!n(l.so_texto)) return {}
  const comeco = s(l.comeco) ?? s(linhas[i + 1]?.comeco)
  return comeco ? { leitura: rotaDoTrecho(s(l.sigla)!, comeco) } : {}
}

/**
 * Os títulos de cima da obra que são só texto → a rota do texto (relato do usuário, 26/12/2026: tocar num título de Uehlinger ou de Leith
 * abria uma tela sem texto): os que não têm seção dentro nem peça e, no artigo, que não tem seções dentro de seções (Uehlinger 1999, Leith
 * 2000), também os que leem peças, que ficam ao lado do texto. O capítulo com peças de um livro com seções continua com a página dele.
 */
async function leiturasDeCima(capitulos: ReadonlySet<string>, publicacao?: string): Promise<Map<string, string>> {
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT g.id, g.volume, g.ordinal, '${sigla}' AS sigla, ${SQL_DO_TEXTO(esq)},
                ${capitulos.has(sigla) ? '1' : '0'} AND NOT EXISTS (SELECT 1 FROM ${esq}.author_group d WHERE d.volume = g.volume AND d.parent_id IS NOT NULL) AS artigo
              FROM ${esq}.author_group g WHERE g.parent_id IS NULL AND ($pub IS NULL OR g.publication = $pub)`,
    { $pub: publicacao ?? null },
  )
  const saida = new Map<string, string>()
  const daObra = (l: L) => `${s(l.sigla)}\n${s(l.volume) ?? ''}`
  const emOrdem = [...linhas].sort((x, y) => daObra(x).localeCompare(daObra(y)) || (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
  emOrdem.forEach((l, i) => {
    const comeco = s(l.comeco)
    // a que é só um título leva ao texto da seguinte, que é da mesma obra
    const seguinte = emOrdem[i + 1] && daObra(emOrdem[i + 1]!) === daObra(l) ? emOrdem.slice(i, i + 2) : [l]
    const leitura = n(l.artigo) && comeco ? rotaDoTrecho(s(l.sigla)!, comeco) : leituraDaSecao(seguinte, 0).leitura
    if (leitura) saida.set(s(l.id)!, leitura)
  })
  return saida
}

/** «Schroer, Silvia» e «Lippke, Florian» → «Silvia Schroer e Florian Lippke». */
const porExtenso = (nomes: readonly string[]) => {
  const naOrdem = nomes.map((x) => x.split(', ').reverse().join(' '))
  return naOrdem.length > 1 ? `${naOrdem.slice(0, -1).join(', ')} e ${naOrdem[naOrdem.length - 1]!}` : (naOrdem[0] ?? '')
}

/** Os autores de cada capítulo dos volumes de vários autores (`volume.section_authors`): «publicação, volume, número do capítulo» → os nomes. */
async function autoresDosCapitulos(): Promise<Map<string, string>> {
  const pubs = []
  for (const p of await publicacoesAbertas()) if (await temColuna(p.esquema, 'volume', 'section_authors')) pubs.push(p) // um pacote antigo não tem a tabela
  if (pubs.length === 0) return new Map()
  const linhas = await executar<L>(
    pubs.map((p) => `SELECT publication, volume, section_authors FROM ${p.esquema}.volume WHERE json_array_length(coalesce(section_authors, '[]')) > 0`).join(' UNION ALL '),
  )
  return new Map(
    linhas.flatMap((l) =>
      json<{ secao: string; autores: string[] }[]>(l.section_authors, []).map((x): [string, string] => [`${s(l.publication)}\n${s(l.volume)}\n${x.secao}`, porExtenso(x.autores)]),
    ),
  )
}
const quemEscreveu = (autores: ReadonlyMap<string, string>, l: L): { autores?: string } => {
  const nomes = s(l.numero) && autores.get(`${s(l.publication)}\n${s(l.volume)}\n${s(l.numero)}`)
  return nomes ? { autores: nomes } : {}
}

/** As subcoleções do grupo `pai`, na ordem do sumário. [] num pacote 5–8. */
async function subcolecoesDe(pai: string): Promise<SubcolecaoResumo[]> {
  if (!(await temSubcolecoes())) return []
  const capitulos = await livrosEmCapitulos()
  const linhas = await linhasPorPublicacao(
    (esq, sigla) => `SELECT g.id, g.numero, g.title_pt, g.title_de, g.ordinal, ${SQL_OBJETOS_DO_GRUPO(esq, capitulos.has(sigla))} AS objetos, '${sigla}' AS sigla,
                ${SQL_DO_TEXTO(esq)}
              FROM ${esq}.author_group g WHERE g.parent_id = $pai`,
    { $pai: pai },
  )
  const doPai = linhas.map((l) => s(l.id)!)
  const [doLivro, doCatalogo, aninhados] = await Promise.all([paragrafosDosGrupos(doPai), capitulosDeTexto(capitulos, doPai), aninhadosDe(capitulos, doPai)])
  const textos = new Map([...doCatalogo, ...aninhados])
  return linhas
    .sort((x, y) => (n(x.ordinal) ?? 0) - (n(y.ordinal) ?? 0))
    .map((l, i, emOrdem) => ({
      ...resumoDoTexto(textos.get(s(l.id)!)),
      id: s(l.id)!,
      numero: s(l.numero) ?? '',
      titulo: s(l.title_pt) ?? s(l.title_de)!,
      tituloDe: s(l.title_de)!,
      // o capítulo de um livro do usuário conta as peças das seções dele
      objetos: aninhados.get(s(l.id)!)?.citadas ?? n(l.objetos) ?? 0,
      paragrafos: intervaloDe(doLivro.get(s(l.id)!)?.todos),
      ...leituraDaSecao(emOrdem, i),
    }))
}

/** Os capítulos e as seções em três níveis (o livro do usuário), entre os grupos pedidos, nos livros em capítulos abertos. */
async function aninhadosDe(emCapitulos: ReadonlySet<string>, grupos: readonly string[]): Promise<Map<string, TextoDoGrupo>> {
  const saida = new Map<string, TextoDoGrupo>()
  if (grupos.length === 0) return saida
  for (const pub of await publicacoesAbertas()) if (emCapitulos.has(pub.sigla)) for (const [id, t] of await capitulosAninhados(pub.esquema, grupos)) saida.set(id, t)
  return saida
}

/** O grupo ou a subcoleção: a introdução (todos os trechos), os objetos e, numa subcoleção, o pai, a posição e as vizinhas. */
export async function grupo(id: string): Promise<GrupoDetalhe | null> {
  if (id.startsWith(PREFIXO_DO_GRUPO_DA_CSSL)) return grupoDaCssl(id)
  const sub = await temSubcolecoes()
  const emCapitulos = await livrosEmCapitulos()
  const comTipo = await esquemasComTipo()
  const [l] = await linhasPorPublicacao((esq, sigla) => SQL_GRUPO(esq, 'g.id = $id', sub, emCapitulos.has(sigla), comTipo.has(esq)), { $id: id })
  if (!l) return null
  const doLivro = (await paragrafosDosGrupos([id])).get(id)
  const capitulos = emCapitulos.has(s(l.publication)!)
  const g = { ...grupoDe(l), paragrafos: intervaloDe(doLivro?.todos), ...(capitulos ? { emCapitulos: true as const } : {}), ...quemEscreveu(await autoresDosCapitulos(), l) }
  const proprios = [...(doLivro?.proprios ?? [])].sort((x, y) => x - y)
  const esquema = (await publicacoesAbertas()).find((p) => p.sigla === g.publicacao)?.esquema
  const texto = !sub || g.paragrafos
    ? undefined
    : capitulos
      ? esquema
        ? (await capitulosAninhados(esquema, [id], true)).get(id)
        : undefined
      : g.objetos === 0
        ? (await capitulosDeTexto(emCapitulos, [id])).get(id)
        : undefined
  // sem peça própria, as que o texto cita (29/12/2026): o capítulo só de texto e a seção do livro em parágrafos, que não passam por `texto`
  const soCitadas = !texto && esquema && g.objetos === 0 ? (await citadasNoTexto(esquema, [id])).map((l) => s(l.item_id)!) : []
  const versao = capitulos && esquema ? await versaoDaSecao(esquema, [id], [], () => true) : null
  const paralelos = capitulos && esquema ? await paralelosDaSecao(esquema, [id], () => true) : []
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
    ...(texto || soCitadas.length > 0 ? { citadas: await resumosDosItens(texto?.itens ?? soCitadas, 'dada') } : {}),
    introducao,
    itens,
    subcolecoes,
    pai: p ? { id: s(p.id)!, titulo: s(p.title_pt) ?? s(p.title_de)!, tituloDe: s(p.title_de)!, numero: s(p.numero), subcolecoes: irmas.length } : null,
    posicao: i >= 0 ? { n: i + 1, total: irmas.length } : null,
    anterior: i > 0 ? irmas[i - 1]! : null,
    proxima: i >= 0 ? (irmas[i + 1] ?? null) : null,
    paragrafosDaSecao: proprios.map((numero) => ({ numero, frase: frases.get(numero) ?? null })),
    ...(capitulos ? { abbildungen } : {}),
    ...(versao ? { versao } : {}),
    ...(paralelos.length > 0 ? { paralelos } : {}),
  }
}

/** Os números, sem repetição, de uma lista de números ou ids de item. */
export async function numerosEmOrdem(lista: readonly string[]): Promise<Numero[]> {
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
