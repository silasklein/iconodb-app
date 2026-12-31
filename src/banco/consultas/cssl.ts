/** A CSSL como obra: os sítios, os grupos e as peças que só ela tem. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { LIVROS_DE_AUTOR, PUBLICACOES_SKC } from '../../leitura/rotulos'
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { motivosPrincipais } from '../certeza'
import { aoReabrir, executar, geracaoDoBanco } from '../cliente'
import { normalizarLingua } from '../linguas'
import type { Grupo, GrupoDetalhe, Modalidade, ModoDeExibicao, Numero, ObjetoResumo, SitioResumo } from '../tipos'
import { EM_IDS, ids, json, type L, n, primeiraFrase, s, temFacetas, temTabelaDaCssl } from './base'
import { numerosEmOrdem } from './grupos'
import { temHipotesesDaCssl } from './hipoteses'
import { nomeDeSitioParaExibir } from './sitios'


/** O item de uma peça que só está na CSSL: `CSSL-<uuid>` (o registro). */
export const PREFIXO_DO_ITEM_DA_CSSL = 'CSSL-'
/**
 * As peças das coleções da CSSL: as que só ela tem e as que, além dela, só leem os artigos do usuário, o Keel ou outro livro de autor, postos depois dela (a
 * ligação aponta então para o item deles, `KLEIN-…`, `KEEL-…`; SKC 3, 24/12/2026). Outro livro que lê uma peça não a tira do sítio dela na CSSL.
 */
export const DAS_COLECOES_DA_CSSL = `(${['CSSL', PUBLICACOES_SKC, ...LIVROS_DE_AUTOR].map((sigla) => `g.item_id LIKE '${sigla}-%'`).join(' OR ')})`
/**
 * O item de agora de cada `CSSL-<uuid>` pedido: ele próprio ou, quando um livro posto depois também traz a peça, o item do livro. O
 * endereço antigo (um link, uma coleção do usuário) continua a abrir a peça. O id que a CSSL não conhece fica como veio.
 */
export async function itensDeAgora(itens: readonly string[]): Promise<Map<string, string>> {
  const mapa = new Map(itens.map((i) => [i, i]))
  const daCssl = itens.filter((i) => i.startsWith(PREFIXO_DO_ITEM_DA_CSSL))
  if (daCssl.length === 0 || !(await temTabelaDaCssl('cssl_ligacao'))) return mapa
  const linhas = await executar<L>(`SELECT uuid, min(item_id) AS item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE uuid IN ${EM_IDS} GROUP BY uuid`, {
    $ids: ids(daCssl.map((i) => i.slice(PREFIXO_DO_ITEM_DA_CSSL.length))),
  })
  for (const l of linhas) if (s(l.item_id)) mapa.set(PREFIXO_DO_ITEM_DA_CSSL + s(l.uuid)!, s(l.item_id)!)
  return mapa
}

/** O nome do registro («Atlit 22») de cada `CSSL-<uuid>` pedido que é uma peça do app; os outros não entram. */
export async function nomesNaCssl(itens: readonly string[]): Promise<Map<string, string>> {
  const daCssl = itens.filter((i) => i.startsWith(PREFIXO_DO_ITEM_DA_CSSL))
  if (daCssl.length === 0 || !(await temTabelaDaCssl('cssl_ligacao'))) return new Map()
  const linhas = await executar<L>(
    `SELECT DISTINCT r.uuid, r.identificador FROM ${ESQUEMA_DA_CSSL}.cssl_registro r JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao g ON g.uuid = r.uuid AND g.objeto IS NOT NULL WHERE r.uuid IN ${EM_IDS}`,
    { $ids: ids(daCssl.map((i) => i.slice(PREFIXO_DO_ITEM_DA_CSSL.length))) },
  )
  return new Map(linhas.map((l) => [PREFIXO_DO_ITEM_DA_CSSL + s(l.uuid)!, s(l.identificador)!]))
}
/** O id do grupo de um sítio da CSSL nas Coleções: `CSSL-SITIO-<uuid do sítio>`. */
export const PREFIXO_DO_GRUPO_DA_CSSL = 'CSSL-SITIO-'
/** O sítio da CSSL na tela Sítios e no mapa: `CSSL-<número do registro de sítios>` (a tabela `cssl_sitio`). */
export const PREFIXO_DO_SITIO_DA_CSSL = 'CSSL-'
export const RE_SITIO_DA_CSSL = /^CSSL-(\d+)$/

interface SitioDaCssl {
  resumo: SitioResumo
  uuid: string
  fonte: string | null
  /** O mesmo sítio num livro do pacote (`IPIAO-<n>`…), aonde o app o leva como uma mescla do pacote; null se só a CSSL o tem. */
  alvo: string | null
}

/** Os sítios da CSSL (`cssl_sitio`), com a contagem das peças só da CSSL de cada um. [] sem a tabela. */
export async function sitiosDaCssl(): Promise<SitioDaCssl[]> {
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
export async function itensDosSitiosDaCssl(ids: readonly string[]): Promise<Map<string, string[]>> {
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
 * termo em português, a certeza de cada uma e se ele é uma cena. Quem escolhe é `motivosPrincipais` (22/12/2026): nunca uma
 * questionada, e a cena antes das figuras dela (28/12/2026).
 */
const SQL_MOTIVOS_DA_CSSL = (facetas: boolean) => `(SELECT json_group_array(json_array(coalesce(ge.pt, ge.de), h.modality, ${facetas ? `ge.facet = 'cenas'` : 'NULL'}) ORDER BY coalesce(h.quote_start, 1e9), h.id, ht.ordinal)
     FROM ${ESQUEMA_DA_CSSL}.hypothesis h
     JOIN ${ESQUEMA_DA_CSSL}.hypothesis_term ht ON ht.hypothesis_id = h.id JOIN main.glossary_entry ge ON ge.id = ht.glossary_id
    WHERE h.uuid = r.uuid AND h.level = 'iconographic' AND h.modality <> 'questioned')`

const SQL_RESUMO_DA_CSSL = (onde: string, comSitios: boolean, comMotivo = false, facetas = false) => `
  SELECT g.item_id AS item_id, g.objeto AS numero, r.identificador AS identificador, r.sitio AS sitio, r.objeto AS objeto,
         ${comSitios ? `(SELECT st.numero FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st WHERE st.uuid = r.sitio_uuid)` : 'NULL'} AS sitio_numero,
         ${comMotivo ? SQL_MOTIVOS_DA_CSSL(facetas) : 'NULL'} AS motivos,
         (SELECT texto FROM ${ESQUEMA_DA_CSSL}.cssl_texto_pt t WHERE t.uuid = r.uuid AND t.campo = 'objeto') AS objeto_pt,
         (SELECT thumb_path FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS miniatura,
         (SELECT display_mode FROM ${ESQUEMA_DA_CSSL}.cssl_imagem i WHERE i.uuid = r.uuid ORDER BY ordinal LIMIT 1) AS modo
    FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
   WHERE ${DAS_COLECOES_DA_CSSL} AND g.objeto IS NOT NULL AND ${onde}`

const motivosDaCssl = (l: L): Pick<ObjetoResumo, 'motivos'> => {
  const motivos = motivosPrincipais(json<[string | null, Modalidade | null, number | null][]>(l.motivos, []).map(([texto, certeza, cena]) => ({ texto, certeza, cena: !!cena })))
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
export async function resumosDaCssl(itens: readonly string[]): Promise<ObjetoResumo[]> {
  if (itens.length === 0 || !(await temTabelaDaCssl('cssl_ligacao'))) return []
  const linhas = await executar<L>(SQL_RESUMO_DA_CSSL(`g.item_id IN ${EM_IDS}`, await temTabelaDaCssl('cssl_sitio'), await temHipotesesDaCssl(), await temFacetas()), { $ids: ids(itens) })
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
        WHERE ${DAS_COLECOES_DA_CSSL} AND g.objeto IS NOT NULL`,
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
    capa: x.capa ? { miniatura: s(x.capa.l.thumb_path)!, display_mode: s(x.capa.l.display_mode) as ModoDeExibicao | null, peca: true, item: x.capa.objeto, numero: x.capa.objeto } : null,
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
export function gruposDaCsslGuardados(): Promise<Grupo[]> {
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
export async function itensDoGrupoDaCssl(id: string): Promise<string[]> {
  if (!(await temTabelaDaCssl('cssl_ligacao'))) return []
  const linhas = await executar<L>(
    `SELECT g.item_id AS item_id, r.identificador AS identificador
       FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
      WHERE ${DAS_COLECOES_DA_CSSL} AND g.objeto IS NOT NULL AND r.sitio_uuid = $sitio`,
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
export async function grupoDaCssl(id: string): Promise<GrupoDetalhe | null> {
  const g = (await gruposDaCssl()).find((x) => x.id === id)
  if (!g) return null
  const itens = await resumosDaCssl(await itensDoGrupoDaCssl(id))
  const { subcolecoes: _s, ...resto } = g
  void _s
  return { ...resto, introducao: [], itens, subcolecoes: [], pai: null, posicao: null, anterior: null, proxima: null, paragrafosDaSecao: [] }
}
