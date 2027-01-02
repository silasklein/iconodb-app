/**
 * De um livro a outro, e de volta (passo 2 do plano geral, aprovado em 23/12/2026):
 * - `citacoesDosTrechos`: as citações que os trechos (e os campos do catálogo) fazem às peças dos outros livros pelo número que
 *   elas têm lá («Muller 2002, nºs 178–182»), da tabela `citacao_de_peca` do comum; `comCitacoesDePecas` as põe no texto;
 * - `lugaresQueCitam`: «Citada em»: as descrições de outras peças e as introduções que citam a peça, no livro dela e nos outros.
 * Um pacote sem a tabela fica só com as menções de cada livro.
 */
import { acharLinks } from '../item/links'
import { comTracoCurto, linkDoIntervalo, objetoDoLink, semRepetir, type PecaDoIntervalo } from '../item/intervalos'
import type { LinkNoTexto } from '../item/trechos'
import { ROTULO_DO_CAMPO, rotuloDoLivro } from '../leitura/rotulos'
import { executar, publicacoesAbertas } from './cliente'
import { livrosEmCapitulos, livrosEmParagrafos, numerosDosItens, origensDosItens, tabelaDoComum } from './consultas'
import { nomesNaCssl } from './consultas/cssl'
import { linksDaSecao } from '../leitura/linksDaSecao'
import { lugarDoTrecho, referenciasDosTrechos } from './leitura'
import { caminhoDoParagrafo, dividirEmFrases, numeroDoParagrafo, rotuloDoParagrafo } from './paragrafos'

type L = Record<string, unknown>
const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
const ids = (lista: readonly string[]) => JSON.stringify(lista)
const EM_IDS = '(SELECT value FROM json_each($ids))'

/** Uma citação à peça (ou às peças) de outro livro: `antes` + `trecho` é o texto como está na unidade; o link é o `trecho`. */
export interface CitacaoDePeca {
  antes: string
  trecho: string
  /** O livro citado, como o app o chama («MAQ», «Nunn»). */
  livro: string
  /** As peças, sem repetir o objeto, com o número delas lá («178», «CAT28», «Tf. 65,266»). */
  pecas: PecaDoIntervalo[]
  /** O número que o próprio livro imprime errado («Tf. 58,176», que é a Tf. 57,176): o texto fica, e o link vai à peça certa. */
  erroDoLivro?: boolean
}

/** «IPIAO II: 442» → «442»; «Nunn Tf. 9,1» → «Tf. 9,1»; «YAV I CAT28» → «CAT28». */
const numeroNaOrigem = (origem: string) => /(?:: |\s)((?:Abb\. |Tf\. |Gl\. |fig\. |pr\. |nº )?[A-Z]*\d\S*)$/.exec(origem)?.[1] ?? origem

/** O `ordinal` do número que o próprio livro imprime errado (Nunn). */
const ERRO_DO_LIVRO = 900
/** As citações pela publicação em que a peça saiu («Lamon/Shipton 1939: Pl. 67,34», «Keel 1997: 20f No 1»; 30/12/2026): 800–899 e de 1000 em diante. A peça pode ser do próprio livro. */
const PELA_PUBLICACAO = 'c.ordinal BETWEEN 800 AND 899 OR c.ordinal >= 1000'

const itensDe = (l: L): string[] => JSON.parse(s(l.itens) ?? '[]') as string[]

/** As citações de cada unidade (trecho ou campo do catálogo) às peças dos outros livros, no original e no português. */
export async function citacoesDosTrechos(unidades: readonly string[]): Promise<Map<string, CitacaoDePeca[]>> {
  const saida = new Map<string, CitacaoDePeca[]>()
  if (unidades.length === 0 || !(await tabelaDoComum('citacao_de_peca'))) return saida
  const linhas = await executar<L>(`SELECT unidade, ordinal, de, para, antes, trecho, itens FROM main.citacao_de_peca WHERE unidade IN ${EM_IDS} ORDER BY unidade, versao, ordinal`, { $ids: ids(unidades) })
  if (linhas.length === 0) return saida
  const itens = [...new Set(linhas.flatMap(itensDe))]
  const [objetos, origens, naCssl] = await Promise.all([numerosDosItens(itens), origensDosItens(itens), nomesNaCssl(itens)])
  const nome = (i: string) => (origens.has(i) ? numeroNaOrigem(origens.get(i)!) : naCssl.get(i))
  for (const l of linhas) {
    // a peça de um livro que não está no pacote não tem para onde ir; a que só a CSSL tem leva o nome do registro («Atlit 22»)
    const pecas = semRepetir(itensDe(l).flatMap((i) => (nome(i) !== undefined ? [{ objeto: objetos.get(i)!, rotulo: nome(i)! }] : [])))
    if (pecas.length === 0) continue
    const unidade = s(l.unidade)!
    const lista = saida.get(unidade) ?? []
    lista.push({ antes: s(l.antes)!, trecho: s(l.trecho)!, livro: rotuloDoLivro(s(l.para)!), pecas, ...(s(l.de) === s(l.para) && n(l.ordinal) === ERRO_DO_LIVRO ? { erroDoLivro: true } : {}) })
    saida.set(unidade, lista)
  }
  return saida
}

/**
 * O que vem antes da citação é o que a unidade tem ali? Um paralelo mostrado à parte («Keel 1997: 20f No 1») começa no meio do campo: o começo dele tem de ser o fim do
 * que o banco guardou («…; Keel 1997: 20f »), inteiro e com o nome da obra (30/12/2026: sem isto, os primeiros números de cada paralelo ficavam sem link).
 */
const vemDepois = (texto: string, inicio: number, antes: string): boolean =>
  inicio >= antes.length
    ? texto.startsWith(antes, inicio - antes.length)
    : inicio >= 6 && antes.endsWith(texto.slice(0, inicio)) && !/[\p{L}\p{Nd}]/u.test(antes[antes.length - inicio - 1]!)

/** Um número só, como o do catálogo («25», «14a»). */
const SO_NUMERO = /^\d+[a-z]?$/

/** Os links do texto com os das citações às peças dos outros livros: a obra («Muller 2002») continua a levar à bibliografia. */
export function comCitacoesDePecas(texto: string, links: readonly LinkNoTexto[], citacoes: readonly CitacaoDePeca[] | undefined): LinkNoTexto[] {
  if (!citacoes || citacoes.length === 0) return [...links]
  const novas: LinkNoTexto[] = []
  for (const c of citacoes) {
    for (let inicio = texto.indexOf(c.trecho); inicio >= 0; inicio = texto.indexOf(c.trecho, inicio + c.trecho.length)) {
      if (!vemDepois(texto, inicio, c.antes)) continue
      // o número do catálogo abre o texto («25 Escaravelho, 664–525»): o mesmo número mais adiante é outra coisa
      if (c.antes === '' && inicio > 0 && SO_NUMERO.test(c.trecho)) continue
      const fim = inicio + c.trecho.length
      // «n° 17» não é o começo de «n° 178»; o que outra versão da citação já ligou não se repete
      if (/[\p{L}\p{Nd}]/u.test(texto[fim] ?? '') || novas.some((x) => inicio < x.fim && x.inicio < fim)) continue
      const titulo = c.erroDoLivro ? `${c.livro}: ${c.pecas[0]!.rotulo} (o livro imprime ${comTracoCurto(c.trecho)})` : c.livro === 'CSSL' && c.pecas.length === 1 ? `CSSL ${c.pecas[0]!.rotulo}` : `${c.livro}: ${comTracoCurto(c.trecho)}`
      novas.push(
        c.pecas.length > 1
          ? { ...linkDoIntervalo(inicio, fim, { titulo, pecas: c.pecas }), deFora: true }
          : { inicio, fim, destino: `/item/${encodeURIComponent(c.pecas[0]!.objeto)}`, rotulo: `Abrir ${c.pecas[0]!.objeto}, ${titulo}`, deFora: true },
      )
    }
  }
  const antigos = links.flatMap((l) => {
    const x = novas.filter((c) => l.inicio < c.fim && c.inicio < l.fim).sort((a, b) => a.inicio - b.inicio)[0]
    if (!x) return [l]
    // a obra inteira era o link («Muller 2002, n° 36»): fica até a peça
    const fim = l.inicio + texto.slice(l.inicio, Math.max(l.inicio, x.inicio)).replace(/[\s,;:(]+$/, '').length
    return fim > l.inicio ? [{ ...l, fim }] : []
  })
  return [...antigos, ...novas].sort((a, b) => a.inicio - b.inicio)
}

/** Um lugar que cita a peça («Citada em»): a descrição de outra peça, uma introdução, uma seção ou um campo do catálogo. */
export interface LugarQueCita {
  /** «IPIAO II: 442», «IPIAO II · p. 49», «MAQ II · 4. II. 1». */
  titulo: string
  /** O que o lugar é: «Descrição da peça», «Introdução ao período», «Nota», «Paralelos». */
  tipo: string
  frase: string
  lingua: 'pt' | 'original'
  sigla: string
  /** Onde, na frase, a peça é citada; null se o número não foi achado nela. */
  destaque: { inicio: number; fim: number } | null
  rota: string
}

const ROTULO_DO_TIPO: Record<string, string> = {
  catalog_description: 'Descrição da peça',
  period_overview: 'Introdução ao período',
  running_text: 'Texto',
  footnote: 'Nota',
  caption: 'Legenda',
}

/** A frase do texto em que está [inicio, fim), com a posição nela. */
function fraseEm(texto: string, inicio: number, fim: number): { frase: string; destaque: { inicio: number; fim: number } } {
  let pos = 0
  for (const linha of texto.split(/\n+/)) {
    const comeco = texto.indexOf(linha, pos)
    pos = comeco + linha.length
    if (inicio >= pos) continue
    let em = comeco
    for (const frase of dividirEmFrases(linha)) {
      const i = texto.indexOf(frase, em)
      em = i + frase.length
      if (inicio >= i && fim <= em) return { frase, destaque: { inicio: inicio - i, fim: fim - i } }
    }
    break
  }
  return { frase: texto, destaque: { inicio, fim } }
}

/** Numa lista de obras (o campo dos paralelos), só a obra que cita a peça: de «;» a «;». */
function obraEm(texto: string, inicio: number, fim: number): { frase: string; destaque: { inicio: number; fim: number } } {
  const de = Math.max(texto.lastIndexOf(';', inicio - 1), texto.lastIndexOf('\n', inicio - 1)) + 1
  const ate = /[;\n]/.exec(texto.slice(fim))
  const cru = texto.slice(de, ate ? fim + ate.index : texto.length)
  const recuo = cru.length - cru.trimStart().length
  return { frase: cru.trim(), destaque: { inicio: inicio - de - recuo, fim: fim - de - recuo } }
}

const cita = (l: LinkNoTexto, objeto: string) => objetoDoLink(l.destino) === objeto || (l.intervalo?.pecas.some((p) => p.objeto === objeto) ?? false)

/**
 * Os lugares que citam a peça (os itens do objeto `objeto`), um por lugar, na ordem dos livros e das páginas: no livro dela, as
 * descrições das outras peças e, no catálogo (o IPIAO), as introduções (o livro em parágrafos e o em capítulos as têm em
 * «Discutida em»); nos outros livros, onde eles a citam pelo número que tem no dela. O que o próprio objeto diz de si não conta.
 */
export async function lugaresQueCitam(objeto: string, itens: readonly string[]): Promise<LugarQueCita[]> {
  if (itens.length === 0) return []
  const [pubs, capitulos, paragrafos, comTabela] = await Promise.all([publicacoesAbertas(), livrosEmCapitulos(), livrosEmParagrafos(), tabelaDoComum('citacao_de_peca')])
  // o que já está entre as leituras da peça (`trecho_lido`) não se repete aqui; a frase do campo dos paralelos vale pelo campo
  const lidos = (await tabelaDoComum('trecho_lido')) ? await executar<L>(`SELECT passage_id FROM main.trecho_lido WHERE item_id IN ${EM_IDS}`, { $ids: ids(itens) }) : []
  const jaLidos = new Set(lidos.flatMap((l) => [s(l.passage_id)!, s(l.passage_id)!.replace(/^PA-(.+)-par-\d+$/, '$1#8')]))
  const deFora = new Map<string, L[]>()
  if (comTabela)
    for (const l of await executar<L>(
      `SELECT c.unidade, c.versao, c.de, c.antes, c.trecho FROM main.citacao_de_peca c WHERE (c.de <> c.para OR ${PELA_PUBLICACAO}) AND EXISTS (SELECT 1 FROM json_each(c.itens) j WHERE j.value IN ${EM_IDS}) ORDER BY c.unidade, c.versao DESC, c.ordinal`,
      { $ids: ids(itens) },
    )) {
      if (jaLidos.has(s(l.unidade)!) || /-par-\d+$/.test(s(l.unidade)!)) continue
      const lista = deFora.get(s(l.de)!) ?? []
      lista.push(l)
      deFora.set(s(l.de)!, lista)
    }

  const saida: LugarQueCita[] = []
  for (const pub of pubs) {
    const esq = pub.esquema
    const proprio = capitulos.has(pub.sigla) || paragrafos.has(pub.sigla) ? "p.kind = 'catalog_description'" : '1'
    const citados = deFora.get(pub.sigla) ?? []
    const unidades = [...new Set(citados.map((l) => s(l.unidade)!))]
    const trechos = await executar<L>(
      `SELECT p.id, p.kind, p.locator, p.page, p.ordinal, p.text, r.texto,
         (SELECT d.item_id FROM ${esq}.passage_item d WHERE d.passage_id = p.id AND d.role = 'describes' LIMIT 1) AS descreve
       FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
       WHERE p.id IN ${EM_IDS} OR (${proprio} AND p.id IN (SELECT pi.passage_id FROM ${esq}.passage_item pi WHERE pi.role = 'mentions' AND pi.item_id IN (SELECT value FROM json_each($itens))))`,
      { $ids: ids(unidades), $itens: ids(itens) },
    )
    const campos = unidades.length
      ? await executar<L>(
          `SELECT cf.unit_id AS id, 'campo' AS kind, cf.category, cf.literal AS text, r.texto, cf.item_id AS descreve
           FROM ${esq}.catalog_field cf LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = cf.unit_id WHERE cf.unit_id IN ${EM_IDS}`,
          { $ids: ids(unidades) },
        )
      : []
    const linhas = [...trechos, ...campos]
    if (linhas.length === 0) continue
    // as peças que cada trecho cita (para achar o número no texto), e a que ele descreve
    const mencoes = await executar<L>(`SELECT passage_id, item_id FROM ${esq}.passage_item WHERE role = 'mentions' AND passage_id IN ${EM_IDS}`, { $ids: ids(trechos.map((l) => s(l.id)!)) })
    const descritos = linhas.flatMap((l) => (s(l.descreve) ? [s(l.descreve)!] : []))
    const todos = [...new Set([...mencoes.map((l) => s(l.item_id)!), ...descritos])]
    const [objetos, origens, itensPub] = await Promise.all([
      numerosDosItens(todos),
      origensDosItens(todos),
      executar<L>(`SELECT id, number, suffix, volume FROM ${esq}.item WHERE id IN ${EM_IDS}`, { $ids: ids(descritos) }),
    ])
    // no livro em capítulos, cada série é citada do seu jeito («nº 182», «CAT28»); no catálogo, pelo número
    const referencias = capitulos.has(pub.sigla) ? await referenciasDosTrechos(esq, trechos.map((l) => s(l.id)!)) : []
    const ordemDoItem = new Map(itensPub.map((l) => [s(l.id)!, n(l.number) ?? 0]))
    const daqui: { lugar: LugarQueCita; ordem: [number, number, number] }[] = []
    for (const l of linhas) {
      const id = s(l.id)!
      const descreve = s(l.descreve)
      if ((descreve && objetos.get(descreve) === objeto) || jaLidos.has(id)) continue
      const campo = l.kind === 'campo'
      const paragrafo = numeroDoParagrafo(s(l.locator))
      const onde = descreve
        ? { titulo: origens.get(descreve) ?? descreve, rota: `/item/${encodeURIComponent(objetos.get(descreve)!)}` }
        : paragrafo
          ? { titulo: `${rotuloDoLivro(pub.sigla)} · ${rotuloDoParagrafo(paragrafo)}`, rota: caminhoDoParagrafo(pub.sigla, paragrafo) }
          : await lugarDoTrecho(pub.sigla, id, n(l.page))
      if (!onde) continue
      const remissoes = mencoes.filter((m) => m.passage_id === id).map((m) => ({ itemId: s(m.item_id)!, numero: objetos.get(s(m.item_id)!)!, origem: origens.get(s(m.item_id)!) ?? null }))
      const achado = ([[s(l.texto), 'pt'], [s(l.text), 'original']] as const).flatMap(([texto, lingua]) => {
        if (!texto) return []
        const fora = citados.filter((c) => c.unidade === id && texto.includes(`${s(c.antes)}${s(c.trecho)}`))[0]
        const em = fora ? texto.indexOf(`${s(fora.antes)}${s(fora.trecho)}`) + s(fora.antes)!.length : -1
        const link = fora
          ? { inicio: em, fim: em + s(fora.trecho)!.length }
          : remissoes.length > 0
            ? [...linksDaSecao(texto, referencias, [], { trechoId: id }), ...acharLinks(texto, [], { fonte: origens.get(itens.find((i) => origens.has(i)) ?? '') ?? '', itemId: '', bibliografia: [], remissoes })].find((x) => cita(x, objeto))
            : undefined
        return link ? [{ ...(campo ? obraEm : fraseEm)(texto, link.inicio, link.fim), lingua }] : []
      })[0]
      const texto = s(l.texto) ?? s(l.text) ?? ''
      const { frase, destaque, lingua } = achado ?? { frase: dividirEmFrases(texto)[0] ?? texto, destaque: null, lingua: s(l.texto) ? ('pt' as const) : ('original' as const) }
      const tipo = campo ? (ROTULO_DO_CAMPO[n(l.category) ?? -1] ?? 'Campo') : (ROTULO_DO_TIPO[s(l.kind)!] ?? 'Texto')
      daqui.push({
        lugar: { titulo: onde.titulo, tipo, frase, lingua, sigla: pub.sigla, destaque, rota: onde.rota },
        ordem: descreve ? [0, ordemDoItem.get(descreve) ?? 0, 0] : [1, n(l.page) ?? 0, n(l.ordinal) ?? 0],
      })
    }
    daqui.sort((a, b) => a.ordem[0] - b.ordem[0] || a.ordem[1] - b.ordem[1] || a.ordem[2] - b.ordem[2])
    const vistos = new Set<string>()
    for (const { lugar } of daqui) {
      if (vistos.has(lugar.titulo)) continue
      vistos.add(lugar.titulo)
      saida.push(lugar)
    }
  }
  return saida
}
