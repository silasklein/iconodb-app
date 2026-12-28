/** As hipóteses: das peças, dos trechos e da CSSL. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar } from '../cliente'
import { LINGUA_PADRAO, linguaDaObra, normalizarLingua } from '../linguas'
import { type Hipotese, type HipotesesPorNivel, NIVEIS, type Termo } from '../tipos'
import { EM_IDS, esquemasComTipo, ids, json, type L, linhasPorPublicacao, n, type Params, s, SQL_PECAS_DO_TIPO, temFacetas, temNivelAutomatico, temTabelaDaCssl, termos } from './base'


// ---------------------------------------------------------------------------
// Hipóteses
// ---------------------------------------------------------------------------

/**
 * O item a que a hipótese pertence: o próprio alvo (`item`) ou o item do elemento (`element`
 * com `element.target_type = 'item'`). Hipóteses e elementos com `target_type = 'artifact'`
 * ainda não se ligam a item nenhum (não há tabela de artefatos no pacote): ficam fora do item,
 * dos grupos e dos objetos do verbete, e só aparecem por `hipotese(id)`.
 */
export const ALVO_ITEM = `CASE WHEN h.target_type = 'element' AND e.target_type = 'item' THEN e.target_id WHEN h.target_type = 'item' THEN h.target_id END`

/**
 * Segunda passada da CSSL (03/12/2026): as hipóteses das descrições da CSSL ficam no `cssl.sqlite` com os nomes e as colunas
 * das tabelas do livro, mais `hypothesis.uuid` (o registro). O item e o número do objeto vêm do registro, pela `cssl_ligacao`
 * (o primeiro item ligado: o do livro, ou o `CSSL-<uuid>` da peça só da CSSL).
 */
export const ITEM_DA_HIPOTESE_DA_CSSL = `(SELECT l.item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l WHERE l.uuid = h.uuid ORDER BY l.rowid LIMIT 1)`
const NUMERO_DA_HIPOTESE_DA_CSSL = `(SELECT l.objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l WHERE l.uuid = h.uuid AND l.objeto IS NOT NULL ORDER BY l.rowid LIMIT 1)`

/** O termo que só diz o que está na imagem (um ser, um objeto, uma postura, uma cena, o nome de um deus), e não o que ela revela: ver `complementoDaHipotese`. */
const FIGURA = (comFacetas: boolean) => !comFacetas ? `g.kind = 'name'` : `(g.kind = 'name' OR substr(g.facet, 1, instr(g.facet || '.', '.') - 1) IN ('seres', 'posturas', 'cenas', 'objetos', 'natureza', 'escrita'))`

const SQL_HIPOTESE = (esq: string, onde: string, nivelAuto: boolean, facetas: boolean, daCssl = false, comTipo = false) => `
  SELECT h.id, h.target_type, h.target_id, h.level, ${nivelAuto ? 'h.level_auto' : 'NULL'} AS level_auto, h.modality, h.publication, h.locator, h.passage_id,
    h.quote, h.quote_start, h.quote_end, h.cited_from_item, h.verification, h.religiosity,
    e.label AS el_label, e.label_pt AS el_label_pt,
    ${daCssl ? `(SELECT r.iconografia_lingua FROM ${ESQUEMA_DA_CSSL}.cssl_registro r WHERE r.uuid = h.uuid)` : 'NULL'} AS lingua_citacao,
    ${daCssl ? 'NULL' : `(SELECT pl.language FROM ${esq}.passage pl WHERE pl.id = h.passage_id)`} AS lingua_do_trecho,
    ${daCssl ? NUMERO_DA_HIPOTESE_DA_CSSL : 'om.object_id'} AS alvo_numero, ${daCssl ? ITEM_DA_HIPOTESE_DA_CSSL : ALVO_ITEM} AS alvo_item,
    a.unit_id, a.gl_id, a.pt_start, a.pt_end, a.metodo,
    ${comTipo ? `(SELECT json_array(tp.group_id, coalesce(tg.title_pt, tg.title_de), (SELECT count(*) FROM (${SQL_PECAS_DO_TIPO(esq)} WHERE dt.hypothesis_id = h.id)))
       FROM ${esq}.hipotese_do_tipo tp JOIN ${esq}.author_group tg ON tg.id = tp.group_id WHERE tp.hypothesis_id = h.id)` : 'NULL'} AS do_tipo,
    CASE WHEN a.metodo = 'frase' THEN substr(${daCssl
      ? `(SELECT t.texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = h.uuid AND t.campo = 'iconografia')`
      : `(SELECT r.texto FROM ${esq}.unit_pt_render r WHERE r.unit_id = a.unit_id)`}, a.pt_start + 1, a.pt_end - a.pt_start) END AS citacao_pt,
    (SELECT json_group_array(json_array(x.glossary_id, x.pt, x.de, x.figura, x.cena)) FROM (
       SELECT ht.glossary_id, coalesce(g.pt_text, g.pt) AS pt, g.de, ${FIGURA(facetas)} AS figura, ${facetas ? `g.facet = 'cenas'` : 'NULL'} AS cena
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
  const doTipo = json<[string, string, number] | null>(l.do_tipo, null)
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
    termos: json<[string, string | null, string | null, number | null, number | null][]>(l.termos_json, []).map(([glId, pt, de, figura, cena]) => ({ glId, pt, de, ...(figura ? { figura: true as const } : {}), ...(cena ? { cena: true as const } : {}) })),
    autores: json<[string, string][]>(l.autores_json, []).map(([nome, papel]) => ({ nome, papel: papel as Hipotese['autores'][number]['papel'] })),
    verificacao: s(l.verification) as Hipotese['verificacao'],
    religiosidade: s(l.religiosity) as Hipotese['religiosidade'],
    ancora: l.metodo
      ? { unidade: s(l.unit_id)!, metodo: s(l.metodo) as 'termo' | 'frase', glId: s(l.gl_id), inicio: n(l.pt_start), fim: n(l.pt_end) }
      : null,
    ...(doTipo ? { doTipo: { grupo: doTipo[0], titulo: doTipo[1], pecas: doTipo[2] } } : {}),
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
export async function hipotesesDaCsslOnde(onde: string | ((esq: string) => string), parametros: Params): Promise<Hipotese[]> {
  if (!(await temHipotesesDaCssl())) return []
  const condicao = typeof onde === 'string' ? onde : onde(ESQUEMA_DA_CSSL)
  return (await executar<L>(SQL_HIPOTESE(ESQUEMA_DA_CSSL, condicao, false, await temFacetas(), true), parametros)).map(hipoteseDe)
}

/** As hipóteses dos livros que satisfazem `onde`; com `cssl`, também as da CSSL (a mesma condição no esquema dela). */
export async function hipotesesOnde(onde: string | ((esq: string) => string), parametros: Params, opcoes: { cssl?: boolean } = {}): Promise<Hipotese[]> {
  const condicao = typeof onde === 'string' ? () => onde : onde
  const [auto, facetas, comTipo] = await Promise.all([temNivelAutomatico(), temFacetas(), esquemasComTipo()])
  const [dosLivros, daCssl] = await Promise.all([
    linhasPorPublicacao((esq) => SQL_HIPOTESE(esq, condicao(esq), auto, facetas, false, comTipo.has(esq)), parametros),
    opcoes.cssl ? hipotesesDaCsslOnde(onde, parametros) : Promise.resolve([]),
  ])
  return ordenarHipoteses([...dosLivros.map(hipoteseDe), ...daCssl])
}

/** As peças das hipóteses sobre um tipo inteiro que satisfazem `onde` (sobre `dt`, `gt`): pares (hipótese, item); [] sem elas. */
export async function pecasDosTipos(onde: string | ((esq: string) => string), parametros: Params): Promise<{ hipotese: string; item: string }[]> {
  const comTipo = await esquemasComTipo()
  if (comTipo.size === 0) return []
  const linhas = await executar<L>([...comTipo].map((esq) => `${SQL_PECAS_DO_TIPO(esq)} WHERE ${typeof onde === 'string' ? onde : onde(esq)}`).join('\nUNION ALL\n'), parametros)
  return linhas.map((l) => ({ hipotese: s(l.hypothesis_id)!, item: s(l.item_id)! }))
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

/**
 * As hipóteses sustentadas pelos trechos `ids` (`hypothesis.passage_id`) do banco `esq` (segunda passada do GGG, q8), na ordem
 * dos trechos em `ids` e, em cada um, pela posição da citação. Vale para qualquer livro: o § do GGG e a seção da Nunn
 * (segunda passada da Nunn, n8; `detalheDaSecao`).
 */
export async function hipotesesDosTrechos(esq: string, idsDosTrechos: readonly string[]): Promise<Hipotese[]> {
  const linhas = await executar<L>(SQL_HIPOTESE(esq, `h.passage_id IN ${EM_IDS}`, await temNivelAutomatico(), await temFacetas()), { $ids: ids(idsDosTrechos) })
  const ordem = new Map(idsDosTrechos.map((id, i) => [id, i]))
  return linhas
    .map(hipoteseDe)
    .sort((x, y) => (ordem.get(x.passagemId!) ?? 0) - (ordem.get(y.passagemId!) ?? 0) || (x.citacaoInicio ?? Infinity) - (y.citacaoInicio ?? Infinity) || x.id.localeCompare(y.id))
}
