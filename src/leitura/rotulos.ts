/**
 * As etiquetas do tipo do passo da leitura de uma obra de catálogo (plano «O IPIAO lido no formato do §»): junto do título e
 * no pé da página de leitura (Tarefa 4) e na linha da página de introdução achada pela busca (Tarefa 5, desenho 3).
 */
import type { TipoDeTexto } from './ordem'

export const ROTULO_DO_TIPO: Record<TipoDeTexto | 'entrada' | 'nota', string> = {
  'introducao-geral': 'Introdução geral',
  panorama: 'Panorama do período',
  grupo: 'Introdução do grupo',
  subcolecao: 'Introdução da subcoleção',
  capitulo: 'Capítulo',
  secao: 'Seção',
  apendice: 'Apêndice',
  entrada: 'Entrada do catálogo',
  nota: 'Nota',
}

/** O nome de cada campo do catálogo, pela categoria dele. */
export const ROTULO_DO_CAMPO: Record<number, string> = {
  0: 'Aparato',
  3: 'Sítio e achado',
  4: 'Datação',
  5: 'Descrição',
  6: 'Medidas',
  7: 'Acervo e publicação',
  8: 'Paralelos',
  9: 'Peso',
  10: 'Estado de conservação',
  11: 'Material',
  12: 'Exemplares',
}

/**
 * O nome do livro onde uma pessoa o lê (Tarefa 23 da Nunn): os títulos, a trilha e as linhas da fonte da leitura. A Nunn é
 * «Nunn», como nas telas aprovadas, não a sigla `NUNN`; o MAQ II (Muller 2016) é «MAQ II», com espaço (pedido do usuário,
 * 17/12/2026), não a sigla `MAQII`; os outros livros são a sigla (no pacote sintético, o `TESTEN` faz as
 * vezes da Nunn e fica `TESTEN`). Os livros só de Othmar Keel são «Keel» (pedido do usuário, 24/12/2026), cada um um volume, pelo ano.
 */
const NOME_DO_LIVRO: Record<string, string> = {
  NUNN: 'Nunn',
  KEEL: 'Keel',
  MAQII: 'MAQ II',
  KLEIN: 'SKC',
  UEHLINGER: 'Uehlinger',
  LEITH: 'Leith',
  WYSSMANN: 'Wyssmann',
  FREVEL: 'Frevel et al.',
  ERLICH: 'Erlich',
  MESHORER: 'Meshorer & Qedar',
  HERRMANN: 'Herrmann',
}

/** As publicações do próprio usuário no pacote (cada uma é um capítulo): aparecem como «SKC» (pedido dele, 23/12/2026), na aba SKC. */
export const PUBLICACOES_SKC = 'KLEIN'

/**
 * Os livros de um autor (ou de um volume organizado), em que cada obra é um volume, pelo ano: Keel (24/12/2026) e as obras dos períodos
 * persa e helenístico (26/12/2026).
 */
export const LIVROS_DE_AUTOR: readonly string[] = ['KEEL', 'UEHLINGER', 'LEITH', 'WYSSMANN', 'FREVEL', 'ERLICH', 'MESHORER', 'HERRMANN']

/** Num livro por autor, cada volume é uma obra separada («Leith 1997», «Leith 2000»): as setas da leitura não passam de uma para a outra. */
export const outraObraDoAutor = (sigla: string, de: string, para: string): boolean => de !== para && LIVROS_DE_AUTOR.includes(sigla)

/** Os livros em que a linha «Tipo» da ficha traz, depois do tipo, o que o autor diz do objeto («Escaraboide, vidro azulado. Sem linha de borda; …»; 26/12/2026). */
export const comObjetoNoTipo = (sigla: unknown): boolean => typeof sigla === 'string' && sigla !== 'KEEL' && LIVROS_DE_AUTOR.includes(sigla)

/**
 * Os livros em que as figuras citadas vêm todas marcadas do pacote (`citacao_de_peca`): no Keel, o número em itálico, sem «Abb.», nas
 * três línguas; em Uehlinger, o número em negrito. O texto deles não é lido à procura de «fig. 4».
 */
export const FIGURAS_MARCADAS: ReadonlySet<string> = new Set(LIVROS_DE_AUTOR)

export const rotuloDoLivro = (sigla: string): string => NOME_DO_LIVRO[sigla] ?? sigla

/** A marca de um livro na ficha: a sigla; nas publicações do usuário, «SKC», e não «KLEIN»; nos livros de um autor, o nome dele. */
export const marcaDoLivro = (sigla: string): string => (sigla === PUBLICACOES_SKC || LIVROS_DE_AUTOR.includes(sigla) ? rotuloDoLivro(sigla) : sigla)

/** O número de um sítio ou de uma figura como se lê na tela, com o nome do livro: «SKC-91», e não «KLEIN-91» (24/12/2026). */
export const numeroNaTela = (id: string): string => id.replace(/^[A-Z]+(?=-)/, rotuloDoLivro)

/**
 * O livro de que uma publicação do pacote é um volume (pedido do usuário, 23/12/2026, 22:03): o MAQ II (Muller 2016) tem banco
 * próprio, mas nas Coleções é o segundo volume da MAQ. As outras são o seu próprio livro.
 */
const VOLUME_DE: Record<string, { livro: string; volume: string }> = { MAQ: { livro: 'MAQ', volume: 'I' }, MAQII: { livro: 'MAQ', volume: 'II' } }
export const livroDaPublicacao = (sigla: string): string => VOLUME_DE[sigla]?.livro ?? sigla
/** O número do volume no seletor da página da obra: «I», «II». */
export const volumeNoLivro = (sigla: string, volume: string): string => volume || (VOLUME_DE[sigla]?.volume ?? '')

/** O «nº», a «fig.» e a «p.» não se separam do número no fim da linha: «Uehlinger 1999, nº 2» quebra depois da vírgula (26/12/2026). */
export const semQuebraNoNumero = (rotulo: string): string => rotulo.replace(/\b(nº|figs?\.|Abb\.|Tf\.|pp?\.) (?=[A-Z]?\d)/g, '$1\u00a0')

/** O título embaixo do número do passo não o repete: «WD 7» e, embaixo, «Jovem grego nu com clâmide», e não «WD 7. Jovem grego…» (26/12/2026). */
export function semORotulo(titulo: string, rotulo: string): string {
  const numero = `${rotulo.replace(/\u00a0/g, ' ')}. `
  return titulo.replace(/\u00a0/g, ' ').startsWith(numero) ? titulo.slice(numero.length) : titulo
}
