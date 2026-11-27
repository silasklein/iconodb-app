/**
 * Quais arquivos do manifesto viram esquemas do banco. Puro (sem sqlite-wasm): também serve à
 * conferência do pacote antes da troca (src/pacote/manifesto.ts), no thread principal.
 */
import type { Manifesto } from '../pacote/manifesto'
import type { PublicacaoAberta } from './protocolo'

export const ESQUEMA_DA_BUSCA = 'busca'
/** A CSSL (`nucleo/cssl.sqlite`, opcional): o esquema `cssl` (src/cssl/consultas.ts). */
export const ESQUEMA_DA_CSSL = 'cssl'

/** `pub_<SIGLA>`. A sigla entra no SQL como identificador: só letras, dígitos e `_`. */
export function esquemaDaPublicacao(sigla: string): string {
  if (!/^[A-Za-z0-9_]+$/.test(sigla)) throw new Error(`Sigla de publicação inválida no pacote: ${sigla}`)
  return `pub_${sigla}`
}

/** Um arquivo do núcleo que vira um esquema do banco. */
export interface ArquivoDoBanco {
  /** Caminho no pacote ("nucleo/comum.sqlite"). */
  caminho: string
  /** Nome no pool ("/comum.sqlite"). */
  nome: string
  sha256: string
  bytes: number
  esquema: string
}

/**
 * O tipo de um livro para a ordem dos livros (Etapa 4, Tarefa 27, regra (a) do controlador): o catálogo (o IPIAO), o livro em
 * parágrafos (o GGG: trechos `§N`, sem `translation_of`), o livro em capítulos (a Nunn: `LIVRO_EM_CAPITULOS`) e a tradução (o
 * GGIG: `publication.translation_of`). O livro em capítulos vai com os em parágrafos, depois deles e antes das traduções
 * (decisão do controlador de 22/11 na Nunn: IPIAO → GGG → Nunn → GGIG).
 */
export type TipoDoLivro = 'catalogo' | 'paragrafos' | 'capitulos' | 'traducao'
const ORDEM_DO_TIPO: Record<TipoDoLivro, number> = { catalogo: 0, paragrafos: 1, capitulos: 2, traducao: 3 }

/**
 * O livro em capítulos (a Nunn; Tarefa 22 da Nunn), quando não é tradução nem livro em parágrafos: tem texto corrido fora das
 * páginas de introdução (`<vol>.S.<p>`, o IPIAO) e dos §§ (`§N`, o GGG). O localizador dele é o caminho de títulos
 * («K4.B.III.2», «ANH.<sítio>»). A condição sobre a tabela `passage`, para o `EXISTS` de quem pergunta.
 */
export const LIVRO_EM_CAPITULOS = "kind = 'running_text' AND locator NOT GLOB '*.S.*' AND locator NOT GLOB '§*'"

/**
 * A ordem dos livros em todo o app (um só lugar: `publicacoesAbertas()` a devolve assim): os catálogos, depois os livros em
 * parágrafos, depois as traduções; dentro de cada grupo, a ordem do manifesto (que o pipeline grava pelo nome). Ela faz as
 * abas das Coleções, o «No livro», a linha das fontes («IPIAO II: 454 · GGG: 3b»), os itens do objeto (e com eles o lugar da
 * ficha do objeto unido), as Leituras e o «Discutida em».
 */
export function ordenarPorTipoDeLivro<T>(pubs: readonly T[], tipo: (p: T) => TipoDoLivro): T[] {
  return pubs
    .map((p, i) => ({ p, i, o: ORDEM_DO_TIPO[tipo(p)] }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map((x) => x.p)
}

/** Os arquivos do banco no manifesto: comum (main), um por publicação, a busca e, se houver, a CSSL. */
export function arquivosDoBanco(manifesto: Manifesto): { arquivos: ArquivoDoBanco[]; publicacoes: PublicacaoAberta[] } {
  const arquivo = (caminho: string, esquema: string): ArquivoDoBanco | null => {
    const a = manifesto.arquivos[caminho]
    return a ? { caminho, nome: `/${caminho.slice(caminho.lastIndexOf('/') + 1)}`, sha256: a.sha256, bytes: a.bytes, esquema } : null
  }
  const comum = arquivo('nucleo/comum.sqlite', 'main')
  if (!comum) throw new Error('O pacote não tem nucleo/comum.sqlite.')
  const arquivos = [comum]
  const publicacoes: PublicacaoAberta[] = []
  for (const { sigla } of manifesto.publicacoes) {
    const esquema = esquemaDaPublicacao(sigla)
    const pub = arquivo(`nucleo/pub-${sigla}.sqlite`, esquema)
    if (!pub || publicacoes.some((p) => p.esquema.toLowerCase() === esquema.toLowerCase())) continue
    arquivos.push(pub)
    publicacoes.push({ sigla, esquema })
  }
  const busca = arquivo('nucleo/busca.sqlite', ESQUEMA_DA_BUSCA)
  if (busca) arquivos.push(busca)
  // A CSSL é opcional: o pacote sem ela abre como sempre, e as consultas dela dão listas vazias.
  const cssl = arquivo('nucleo/cssl.sqlite', ESQUEMA_DA_CSSL)
  if (cssl) arquivos.push(cssl)
  return { arquivos, publicacoes }
}

