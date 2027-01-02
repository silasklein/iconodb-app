/**
 * «Textos que a citam», na página de uma obra (aprovado em 25/12/2026, 14:56): as passagens dos livros abertos que citam a obra (`bib_ref` com o trecho), por livro e
 * capítulo, na ordem do livro. A descrição da entrada do catálogo fica de fora: quem a cita é a peça, que já está em «Objetos que a citam»; e a lista «Referências», que
 * só repete a obra.
 */
import { livroComVolume, PUBLICACOES_SKC, rotuloDoLivro } from '../leitura/rotulos'
import { type L, linhasPorPublicacao, n, s } from './consultas/base'
import { livrosEmParagrafos } from './consultas/paragrafos'
import { rotaDoTrecho } from './leitura'
import { caminhoDoParagrafo, numeroDoParagrafo, rotuloDoParagrafo } from './paragrafos'

export interface LugarQueCita {
  /** «p. 13», «nota 17», «§ 102, nota 120». */
  rotulo: string
  rota: string
}

export interface TextoQueCita {
  chave: string
  /** «SKC 2025a», «Nunn», «YAV I», «GGG». */
  livro: string
  /** O capítulo (nas publicações dele, a obra), em português quando o livro o tem; null sem capítulos. */
  titulo: string | null
  lugares: LugarQueCita[]
}

const NOTA = /-nota-(\d+)$/
/** O localizador de um livro em volumes: «I.S.25» (o volume e a página impressa), «II-K18.4» (o volume e o capítulo). */
const EM_VOLUMES = /^([IVX]+)[.-](?:S\.(\d+))?/
/** «2024c. The Devoured Code»: a obra dele leva o ano na frente do título; o ano vai para junto da sigla. */
const COM_ANO = /^(\d{4}[a-z]?)\. (.+)$/

const caminho = (json: unknown): string[] => {
  try {
    const c: unknown = JSON.parse(String(json))
    return Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Os capítulos de cada livro (os grupos de cima), pelo caminho de títulos: `sigla|volume|capítulo` → o título. */
async function capitulos(): Promise<Map<string, string>> {
  const linhas = await linhasPorPublicacao((esq) => `SELECT publication, volume, path, title_pt, title_de FROM ${esq}.author_group WHERE parent_id IS NULL`, {})
  return new Map(linhas.map((l) => [`${s(l.publication)}|${s(l.volume) ?? ''}|${caminho(l.path).at(-1) ?? ''}`, s(l.title_pt) ?? s(l.title_de) ?? '']))
}

export async function textosDaObra(bibId: string): Promise<TextoQueCita[]> {
  // o `rowid` do trecho é a ordem do livro (o pacote os grava em ordem): a ordem de leitura inteira custa a ler, e aqui não faz falta
  const linhas: L[] = await linhasPorPublicacao(
    (esq) => `SELECT p.id, p.publication AS sigla, p.locator, p.page, p.heading_path, p.rowid AS ordem FROM ${esq}.passage p
      WHERE p.id IN (SELECT r.passage_id FROM ${esq}.bib_ref r WHERE r.bib_entry_id = $id) AND p.kind <> 'catalog_description' AND p.id NOT LIKE '%-referencias-txt-%'`,
    { $id: bibId },
  )
  if (linhas.length === 0) return []
  const [emParagrafos, capitulo] = await Promise.all([livrosEmParagrafos(), capitulos()])
  // as publicações dele primeiro; em cada livro, a ordem dele
  const livros = [PUBLICACOES_SKC, ...new Set(linhas.map((l) => s(l.sigla)!))]
  const emOrdem = linhas.map((l) => ({ l, livro: livros.indexOf(s(l.sigla)!), ordem: n(l.ordem) ?? 0 })).sort((a, b) => a.livro - b.livro || a.ordem - b.ordem)
  const textos = new Map<string, TextoQueCita>()
  for (const { l } of emOrdem) {
    const id = s(l.id)!
    const sigla = s(l.sigla)!
    const nota = NOTA.exec(id)?.[1]
    const [, volume = '', impressa] = EM_VOLUMES.exec(s(l.locator) ?? '') ?? []
    const cap = caminho(l.heading_path).map((t) => capitulo.get(`${sigla}|${volume}|${t}`)).find((x) => x) ?? null
    const [, ano, obra] = COM_ANO.exec(cap ?? '') ?? []
    const livro = ano ? `${rotuloDoLivro(sigla)} ${ano}` : livroComVolume(sigla, volume)
    const titulo = obra ?? cap
    const paragrafo = emParagrafos.has(sigla) ? numeroDoParagrafo(s(l.locator)) : null
    const pagina = impressa ?? n(l.page)
    const rotulo = paragrafo !== null ? `${rotuloDoParagrafo(paragrafo)}${nota ? `, nota ${nota}` : ''}` : nota ? `nota ${nota}` : pagina ? `p. ${pagina}` : 'no texto'
    const rota = paragrafo !== null ? caminhoDoParagrafo(sigla, paragrafo) : rotaDoTrecho(sigla, id)
    const chave = `${livro}|${titulo ?? ''}`
    const texto = textos.get(chave) ?? { chave, livro, titulo, lugares: [] }
    if (!texto.lugares.some((x) => x.rotulo === rotulo)) texto.lugares.push({ rotulo, rota })
    textos.set(chave, texto)
  }
  return [...textos.values()]
}
