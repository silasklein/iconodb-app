/** As regiões das imagens e os elementos. (Uma parte de src/banco/consultas.ts, por onde as telas a importam.) */
import { ESQUEMA_DA_CSSL } from '../arquivos'
import { executar } from '../cliente'
import type { ReferenciaDeFonte } from '../referencias'
import type { Imagem, Numero, Regiao } from '../tipos'
import {
  colunasUnidas,
  comApelidos,
  comparadorDeFonte,
  EM_IDS,
  ids,
  imagemDe,
  json,
  type L,
  linhasPorPublicacao,
  n,
  referenciaDe,
  s,
  temTabelaDaCssl,
} from './base'
import { membros } from './item'
import { numerosDosItens, SQL_ITEM } from './resumos'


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
