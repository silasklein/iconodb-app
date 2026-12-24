/**
 * Os capítulos do livro do usuário que são a versão nova de um artigo dele (pedido de 24/12/2026, 17:16: «can you make notes to
 * show the differences?»): o texto que se lê é o do livro, e um sinal «≠» abre o que o artigo diz de outro modo. O pacote traz as
 * diferenças (`diferenca`, no banco da publicação), já escolhidas à mão, com as posições em UTF-16 do texto guardado; a versão
 * (`versao_nova`: o capítulo, o artigo e o que mudou no geral) e, parágrafo a parágrafo, o do livro que diz o mesmo
 * (`trecho_novo`). Um pacote sem as tabelas fica como antes.
 */
import { executar, publicacoesAbertas } from '../banco/cliente'
import { temTabela } from '../banco/consultas/base'

export interface DiferencaDoArtigo {
  /** «2021b»: o artigo. */
  artigo: string
  inicio: number
  fim: number
  /** As palavras do livro; '' quando só o artigo diz. */
  livro: string
  /** As palavras do artigo; '' quando só o livro diz. */
  texto: string
  /** O trecho do artigo em que está. */
  de: string
  /** No artigo está numa nota. */
  numaNota: boolean
}

/** Um artigo de que um capítulo do livro é a versão nova, com o que mudou no geral. */
export interface ArtigoDoCapitulo {
  artigo: string
  titulo: string
  grupo: string
  geral: string[]
}

/** O que a página de uma seção diz da outra versão: no livro, os artigos de que o capítulo veio; no artigo, o capítulo do livro. */
export type VersaoDaSecao =
  | { tipo: 'nova'; artigos: ArtigoDoCapitulo[] }
  | { tipo: 'antiga'; obra: string; titulo: string; grupo: string; trecho: string | null }

type L = Record<string, string | number | null>
const ids = (lista: readonly string[]) => JSON.stringify(lista)
const EM_IDS = '(SELECT value FROM json_each($ids))'

/** As diferenças destes trechos (e dos grupos deles, para os títulos), por id, na ordem do texto. */
export async function diferencasDe(esq: string, de: readonly string[]): Promise<Map<string, DiferencaDoArtigo[]>> {
  const saida = new Map<string, DiferencaDoArtigo[]>()
  if (de.length === 0 || !(await temTabela(esq, 'diferenca'))) return saida
  for (const l of await executar<L>(`SELECT em, artigo, inicio, fim, livro, texto, de, nota FROM ${esq}.diferenca WHERE em IN ${EM_IDS} ORDER BY em, ordinal`, { $ids: ids(de) })) {
    const em = String(l.em)
    const d: DiferencaDoArtigo = { artigo: String(l.artigo), inicio: Number(l.inicio), fim: Number(l.fim), livro: String(l.livro), texto: String(l.texto), de: String(l.de), numaNota: Number(l.nota) === 1 }
    saida.set(em, [...(saida.get(em) ?? []), d])
  }
  return saida
}

/** «GR-KLEIN-2025b-118» e «GR-KLEIN-2021b» → «2025b», «2021b». */
const obraDoGrupo = (id: string): string => id.split('-')[2] ?? ''

/**
 * A outra versão do que a seção diz: `grupos` são os do caminho dela; `trechos`, os do texto. A nova só na 1ª seção do capítulo
 * (`primeiraDe`: o grupo do capítulo de que ela é a 1ª); a antiga em todas as seções do artigo que o livro repete.
 */
export async function versaoDaSecao(esq: string, grupos: readonly string[], trechos: readonly string[], ehAPrimeiraDe: (grupo: string) => boolean): Promise<VersaoDaSecao | null> {
  if (grupos.length === 0 || !(await temTabela(esq, 'versao_nova'))) return null
  // um capítulo pode ser a versão nova de mais de um artigo (`ordinal`: a ordem deles)
  const linhas = await executar<L>(
    `SELECT v.grupo, v.artigo, v.grupo_do_artigo, v.geral, g.title_de AS titulo, a.title_de AS titulo_do_artigo FROM ${esq}.versao_nova v
     JOIN ${esq}.author_group g ON g.id = v.grupo JOIN ${esq}.author_group a ON a.id = v.grupo_do_artigo
     WHERE v.grupo IN ${EM_IDS} OR v.grupo_do_artigo IN ${EM_IDS} ORDER BY v.grupo, v.ordinal`,
    { $ids: ids(grupos) },
  )
  const v = linhas[0]
  if (!v) return null
  if (grupos.includes(String(v.grupo)))
    return ehAPrimeiraDe(String(v.grupo))
      ? {
          tipo: 'nova',
          artigos: linhas
            .filter((l) => l.grupo === v.grupo)
            .map((l) => ({ artigo: String(l.artigo), titulo: String(l.titulo_do_artigo).replace(/^\d{4}[a-z]?\. /, ''), grupo: String(l.grupo_do_artigo), geral: JSON.parse(String(l.geral)) as string[] })),
        }
      : null
  // na ordem em que o texto os traz (`trechos`), o 1º que o livro repete
  const novos = new Map((await executar<L>(`SELECT trecho, novo FROM ${esq}.trecho_novo WHERE trecho IN ${EM_IDS} ORDER BY novo DESC`, { $ids: ids(trechos) })).map((l) => [String(l.trecho), String(l.novo)]))
  const primeiro = trechos.find((t) => novos.has(t))
  return { tipo: 'antiga', obra: obraDoGrupo(String(v.grupo)), titulo: String(v.titulo), grupo: String(v.grupo), trecho: primeiro ? novos.get(primeiro)! : null }
}

/** Uma leitura do artigo que a página da peça não repete: a do livro diz o mesmo, com as diferenças marcadas lá. */
export interface VersaoAntiga {
  /** «2023d». */
  artigo: string
  trecho: string
  /** As figuras do artigo que ele lê, na peça. */
  itens?: string[]
}

/**
 * Na página da peça, o parágrafo do livro no lugar do parágrafo do artigo que diz o mesmo (24/12/2026, 17:16: o texto que se lê é o do
 * livro). `trechos`: os da peça. Devolve, do parágrafo do livro, os do artigo que saem. Sem o do livro na peça, o do artigo fica.
 */
export async function trocadosPeloLivro(trechos: readonly string[]): Promise<Map<string, VersaoAntiga[]>> {
  const saida = new Map<string, VersaoAntiga[]>()
  if (trechos.length === 0) return saida
  const daPeca = new Set(trechos)
  const jaSaiu = new Set<string>()
  for (const pub of await publicacoesAbertas()) {
    if (!(await temTabela(pub.esquema, 'trecho_novo'))) continue
    for (const l of await executar<L>(`SELECT trecho, novo FROM ${pub.esquema}.trecho_novo WHERE trecho IN ${EM_IDS} ORDER BY trecho, novo`, { $ids: ids(trechos) })) {
      const [trecho, novo] = [String(l.trecho), String(l.novo)]
      if (!daPeca.has(novo) || jaSaiu.has(trecho)) continue
      jaSaiu.add(trecho)
      saida.set(novo, [...(saida.get(novo) ?? []), { artigo: obraDoGrupo(trecho), trecho }])
    }
  }
  return saida
}
