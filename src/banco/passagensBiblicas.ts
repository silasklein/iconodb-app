/**
 * «Passagens bíblicas» (aprovado em 25/12/2026, 21:47): onde os livros citam a Bíblia, por livro, capítulo e versículo. O pacote traz a lista pronta, na ordem em que se
 * mostra (`passagem_biblica`, `iconodb.biblia`): o rótulo é o do app («104,2b.14s»).
 *
 * As Bíblias não numeram do mesmo modo (observação dele de 25/12/2026, 22:43): o índice segue o texto massorético, e ao lado vão o número na ARA (as protestantes não contam o
 * título do salmo), o capítulo na Septuaginta, que as católicas seguiam nos Salmos (`biblia_lxx`), e o número que o livro imprime, quando é outro.
 */
import { livroComVolume, rotuloDoLivro } from '../leitura/rotulos'
import { executar } from './cliente'
import { EM_IDS, ids, type L, linhasPorPublicacao, n, s } from './consultas/base'
import { itensDeAgora } from './consultas/cssl'
import { livrosEmParagrafos } from './consultas/paragrafos'
import { resumosDosItens } from './consultas/resumos'
import { rotaDoTrecho } from './leitura'
import { caminhoDoParagrafo, numeroDoParagrafo, rotuloDoParagrafo } from './paragrafos'
import type { ObjetoResumo } from './tipos'

/** As partes da Bíblia, na ordem do cânon da ARA, com os deuterocanônicos à parte. */
export const PARTES: { nome: string; livros: string[] }[] = [
  { nome: 'Pentateuco', livros: 'Gn Êx Lv Nm Dt'.split(' ') },
  { nome: 'Livros históricos', livros: 'Js Jz Rt 1Sm 2Sm 1Rs 2Rs 1Cr 2Cr Ed Ne Et'.split(' ') },
  { nome: 'Livros poéticos', livros: 'Jó Sl Pv Ec Ct'.split(' ') },
  { nome: 'Profetas', livros: 'Is Jr Lm Ez Dn Os Jl Am Ob Jn Mq Na Hc Sf Ag Zc Ml'.split(' ') },
  { nome: 'Deuterocanônicos', livros: 'Tb Jt 1Mc 2Mc Sb Eclo Br'.split(' ') },
  { nome: 'Novo Testamento', livros: 'Mt Mc Lc Jo At Rm 1Co 2Co Gl Ef Fp Cl 1Ts 2Ts 1Tm 2Tm Tt Fm Hb Tg 1Pe 2Pe 1Jo 2Jo 3Jo Jd Ap'.split(' ') },
]
const NOMES: Record<string, string> = {
  Gn: 'Gênesis', Êx: 'Êxodo', Lv: 'Levítico', Nm: 'Números', Dt: 'Deuteronômio', Js: 'Josué', Jz: 'Juízes', Rt: 'Rute', '1Sm': '1 Samuel', '2Sm': '2 Samuel',
  '1Rs': '1 Reis', '2Rs': '2 Reis', '1Cr': '1 Crônicas', '2Cr': '2 Crônicas', Ed: 'Esdras', Ne: 'Neemias', Et: 'Ester', Jó: 'Jó', Sl: 'Salmos', Pv: 'Provérbios',
  Ec: 'Eclesiastes', Ct: 'Cântico dos Cânticos', Is: 'Isaías', Jr: 'Jeremias', Lm: 'Lamentações', Ez: 'Ezequiel', Dn: 'Daniel', Os: 'Oseias', Jl: 'Joel', Am: 'Amós',
  Ob: 'Obadias', Jn: 'Jonas', Mq: 'Miqueias', Na: 'Naum', Hc: 'Habacuque', Sf: 'Sofonias', Ag: 'Ageu', Zc: 'Zacarias', Ml: 'Malaquias', Tb: 'Tobias', Jt: 'Judite',
  '1Mc': '1 Macabeus', '2Mc': '2 Macabeus', Sb: 'Sabedoria', Eclo: 'Eclesiástico', Br: 'Baruque', Mt: 'Mateus', Mc: 'Marcos', Lc: 'Lucas', Jo: 'João', At: 'Atos',
  Rm: 'Romanos', '1Co': '1 Coríntios', '2Co': '2 Coríntios', Gl: 'Gálatas', Ef: 'Efésios', Fp: 'Filipenses', Cl: 'Colossenses', '1Ts': '1 Tessalonicenses',
  '2Ts': '2 Tessalonicenses', '1Tm': '1 Timóteo', '2Tm': '2 Timóteo', Tt: 'Tito', Fm: 'Filemom', Hb: 'Hebreus', Tg: 'Tiago', '1Pe': '1 Pedro', '2Pe': '2 Pedro',
  '1Jo': '1 João', '2Jo': '2 João', '3Jo': '3 João', Jd: 'Judas', Ap: 'Apocalipse',
}
export const nomeDoLivroBiblico = (livro: string) => NOMES[livro] ?? livro
const ORDEM = new Map(PARTES.flatMap((p) => p.livros).map((l, i) => [l, i] as const))
/** O lugar do livro na ordem da Bíblia. */
export const ordemDoLivroBiblico = (livro: string) => ORDEM.get(livro) ?? 99
/** «Salmo 104», «1 Samuel 9». */
export const nomeDoCapitulo = (livro: string, capitulo: number) => `${livro === 'Sl' ? 'Salmo' : nomeDoLivroBiblico(livro)} ${capitulo}`

/** O filtro (pedido dele de 25/12/2026, 22:16): tudo, só o que fala de uma peça que está no app (a legenda dela também), ou só o resto. */
export type Filtro = 'todas' | 'objetos' | 'gerais'
const SO: Record<Filtro, string> = { todas: '', objetos: ' AND objetos = 1', gerais: ' AND objetos = 0' }

/** Os capítulos citados de cada livro, com quantos trechos os citam; null num pacote de antes da lista. A passagem que atravessa capítulos («9–10») conta em cada um. */
export async function capitulosCitados(filtro: Filtro = 'todas'): Promise<Map<string, Map<number, number>> | null> {
  const [t] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'passagem_biblica'`)
  if (!n(t?.n)) return null
  const linhas = await executar<L>(`SELECT livro, capitulo, capitulo_fim, trecho FROM main.passagem_biblica WHERE true${SO[filtro]}`)
  const trechos = new Map<string, Map<number, Set<string>>>()
  for (const l of linhas) {
    const doLivro = trechos.get(s(l.livro)!) ?? new Map<number, Set<string>>()
    for (let c = n(l.capitulo)!; c <= n(l.capitulo_fim)!; c++) doLivro.set(c, (doLivro.get(c) ?? new Set<string>()).add(s(l.trecho)!))
    trechos.set(s(l.livro)!, doLivro)
  }
  return new Map([...trechos].map(([livro, caps]) => [livro, new Map([...caps].sort(([a], [b]) => a - b).map(([c, x]) => [c, x.size]))]))
}

/** O capítulo na Septuaginta, onde é outro (os Salmos e Jeremias): «104» → «103», «116» → «114–115». */
export async function capitulosNaSeptuaginta(livro: string): Promise<Map<number, string>> {
  const linhas = await executar<L>('SELECT capitulo, lxx FROM main.biblia_lxx WHERE livro = $l', { $l: livro })
  return new Map(linhas.map((l) => [n(l.capitulo)!, s(l.lxx)!]))
}

export interface LugarBiblico {
  /** «p. 317», «§ 102», «nota 431», «nº 1859», «Lachish 227». */
  rotulo: string
  rota: string
  /** O número da passagem como o livro o imprime, quando não é o do índice: «12,4». */
  impresso: string | null
}
export interface LivroQueCita {
  /** «SKC 2019», «IPIAO III», «Keel», «CSSL». */
  livro: string
  lugares: LugarBiblico[]
}
export interface VersosCitados {
  rotulo: string
  /** A mesma passagem na numeração da ARA, quando é outra: «18,2». */
  ara: string | null
  livros: LivroQueCita[]
}
export interface FiguraDoVerso {
  rotulo: string
  ara: string | null
  objeto: ObjetoResumo
}

/** O localizador de um livro em volumes: «I.S.25» (o volume e a página impressa), «II-K18.4» (o volume e o capítulo). */
const EM_VOLUMES = /^([IVX]+)[.-](?:S\.(\d+))?/

/** O que cita o capítulo: as figuras cuja legenda traz a passagem, e os textos, por passagem e por livro, na ordem da Bíblia. */
export async function lugaresDoCapitulo(livro: string, capitulo: number, filtro: Filtro = 'todas'): Promise<{ versos: VersosCitados[]; figuras: FiguraDoVerso[] }> {
  const refs = await executar<L>(
    `SELECT rotulo, ara, impresso, sigla, trecho, item, nome FROM main.passagem_biblica WHERE livro = $l AND capitulo <= $c AND capitulo_fim >= $c${SO[filtro]} ORDER BY id`,
    { $l: livro, $c: capitulo },
  )
  const trechos = { $ids: ids([...new Set(refs.filter((r) => !r.item).map((r) => s(r.trecho)!))]) }
  const [linhas, descritas, emParagrafos] = await Promise.all([
    linhasPorPublicacao((esq) => `SELECT id, publication AS sigla, kind, locator, page FROM ${esq}.passage WHERE id IN ${EM_IDS}`, trechos),
    linhasPorPublicacao(
      (esq) => `SELECT pi.passage_id, pi.item_id FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
        WHERE pi.passage_id IN ${EM_IDS} AND pi.role = 'describes' AND p.kind IN ('caption', 'catalog_description')`,
      trechos,
    ),
    livrosEmParagrafos(),
  ])
  const trecho = new Map(linhas.map((l) => [s(l.id)!, l]))
  const pecas = new Map<string, string[]>()
  for (const l of descritas) pecas.set(s(l.passage_id)!, [...(pecas.get(s(l.passage_id)!) ?? []), s(l.item_id)!])
  const dasLegendas = [...pecas].flatMap(([id, itens]) => (s(trecho.get(id)?.kind) === 'caption' ? itens : []))
  const [deAgora, lidos] = await Promise.all([itensDeAgora(dasLegendas), resumosDosItens(dasLegendas, 'dada')])
  const resumos = new Map(lidos.map((o) => [o.itemId, o]))

  const figuras: FiguraDoVerso[] = []
  const porRotulo = new Map<string, Map<string, LugarBiblico[]>>()
  const ara = new Map(refs.map((r) => [s(r.rotulo)!, s(r.ara)]))
  const por = (rotulo: string, deQue: string, lugar: LugarBiblico) => {
    const livros = porRotulo.get(rotulo) ?? new Map<string, LugarBiblico[]>()
    const lugares = livros.get(deQue) ?? []
    if (!lugares.some((x) => x.rotulo === lugar.rotulo)) lugares.push(lugar)
    porRotulo.set(rotulo, livros.set(deQue, lugares))
  }
  for (const r of refs) {
    const id = s(r.trecho)!
    const rotulo = s(r.rotulo)!
    const sigla = s(r.sigla)!
    const impresso = s(r.impresso)
    if (r.item) {
      // a CSSL: a descrição da peça, ou a introdução do sítio
      const rota = `/${id.startsWith('INTRO-') ? 'sitio' : 'item'}/${encodeURIComponent(s(r.item)!)}`
      por(rotulo, rotuloDoLivro(sigla), { rotulo: s(r.nome) ?? s(r.item)!, rota, impresso })
      continue
    }
    const l = trecho.get(id)
    if (!l) continue // o livro não está neste aparelho
    const locator = s(l.locator) ?? ''
    const itens = pecas.get(id) ?? []
    if (s(l.kind) === 'caption' && itens.length > 0) {
      for (const i of itens) {
        const objeto = resumos.get(deAgora.get(i) ?? i)
        if (objeto && !figuras.some((f) => f.rotulo === rotulo && f.objeto.numero === objeto.numero)) figuras.push({ rotulo, ara: ara.get(rotulo) ?? null, objeto })
      }
      continue
    }
    if (s(l.kind) === 'catalog_description' && itens[0]) {
      por(rotulo, rotuloDoLivro(sigla), { rotulo: `nº ${locator.replace(/^0+/, '')}`, rota: `/item/${encodeURIComponent(itens[0])}`, impresso })
      continue
    }
    const paragrafo = emParagrafos.has(sigla) ? numeroDoParagrafo(locator) : null
    const [, volume, impressa] = EM_VOLUMES.exec(locator) ?? []
    const ano = /^KC(\d{4}[a-z]?)/.exec(locator)?.[1]
    const nota = /-nota-(\d+)$/.exec(id)?.[1]
    const pagina = impressa ?? n(l.page)
    por(rotulo, ano ? `${rotuloDoLivro(sigla)} ${ano}` : livroComVolume(sigla, volume ?? ''), {
      rotulo: paragrafo !== null ? rotuloDoParagrafo(paragrafo) : nota ? `nota ${nota}` : pagina ? `p. ${pagina}` : 'no texto',
      rota: paragrafo !== null ? caminhoDoParagrafo(sigla, paragrafo) : rotaDoTrecho(sigla, id),
      impresso,
    })
  }
  return {
    versos: [...porRotulo].map(([rotulo, livros]) => ({ rotulo, ara: ara.get(rotulo) ?? null, livros: [...livros].map(([deQue, lugares]) => ({ livro: deQue, lugares: lugares.sort(emOrdem) })) })),
    figuras,
  }
}

const numero = (x: LugarBiblico) => Number(/\d+$/.exec(x.rotulo)?.[0] ?? 0)
/** As páginas em ordem, e depois as notas; os nomes da CSSL, pelo sítio e pelo número. */
const emOrdem = (a: LugarBiblico, b: LugarBiblico) =>
  Number(a.rotulo.startsWith('nota ')) - Number(b.rotulo.startsWith('nota ')) || a.rotulo.replace(/\d+$/, '').localeCompare(b.rotulo.replace(/\d+$/, ''), 'pt') || numero(a) - numero(b)
