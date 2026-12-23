/** Um título do livro na língua escolhida: o português, ou o original (com `lang`, a língua da obra). */
export interface TituloDoLivro {
  texto: string
  lang?: string
}

/** O que `tituloDoGrupo` lê de um grupo: `subcolecoes` é a contagem (`Grupo`) ou a lista (`GrupoDetalhe`). */
export interface GrupoComTitulo {
  titulo: string
  tituloDe: string
  /** No grupo de cima, o número do título do livro ('1'), só quando tem subcoleções (schema 9, decisão 81). */
  numero?: string | null
  /** Não nulo numa subcoleção: é só por ele que a subcoleção se distingue do grupo de cima. */
  paiId?: string | null
  subcolecoes?: number | readonly unknown[]
}

/** O texto já começa pelo número («1. Testtiere …», o título alemão do livro): não repete. */
const comecaPeloNumero = (texto: string, numero: string) => new RegExp(`^${numero.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[.\\s]`).test(texto)

/** O capítulo com número romano («I», «III.A»; o IPIAO): leva o número sempre, com ou sem seções. */
const CAPITULO_ROMANO = /^[IVXLC]+(\.[A-Z])?$/

/** O capítulo que o livro numera por escrito («Capítulo 1: A história…», «Chapter One: Introduction»): o número não se repete antes. */
const CAPITULO_POR_ESCRITO = /^(capítulo|chapter|chapitre|kapitel)\s/i

/**
 * O título de um grupo de cima onde ele aparece: a linha das Coleções, o `h1` do grupo (nos dois tamanhos e no grupo
 * dividido), a «Posição no grupo» do objeto, o caminho do «No livro», o «‹ grupo» da subcoleção, a origem dos casos da
 * Revisão e o rótulo do grupo nas notas. Decisão 81 (a1 = B): o grupo com subcoleções leva o número do livro antes do
 * título («1. Animais de teste e figuras de prova»); o grupo sem subcoleções, ou sem `numero` (pacote 5–8), só o
 * título. Numa subcoleção (`paiId`) não põe número: ela o mostra à parte.
 * «Sem número» vale para o português: em alemão o título é o que o livro imprime, e o de um grupo de cima (com ou sem
 * subcoleções) já começa por «N.»; nesse caso nada se acrescenta.
 */
export function tituloDoGrupo(g: GrupoComTitulo, idioma: 'pt' | 'de' = 'pt', lingua: string = 'de'): TituloDoLivro {
  const titulo = idioma === 'de' ? g.tituloDe : g.titulo
  const quantas = typeof g.subcolecoes === 'number' ? g.subcolecoes : (g.subcolecoes?.length ?? 0)
  const numero = g.numero?.trim().replace(/\.$/, '')
  const texto = !g.paiId && numero && (quantas > 0 || CAPITULO_ROMANO.test(numero)) && !comecaPeloNumero(titulo, numero) && !CAPITULO_POR_ESCRITO.test(titulo) ? `${numero}${numero.includes('.') ? '' : '.'} ${titulo}` : titulo
  // `idioma` 'de' é «o original» (a chave de sempre); `lingua`, a língua dele (o francês da MAQ, o inglês da KATZ)
  return idioma === 'de' ? { texto, lang: lingua } : { texto }
}

/**
 * O rótulo de uma subcoleção (ou da seção do livro em parágrafos) onde ela aparece no caminho: o «No livro» do objeto e o
 * caminho da página do § e da leitura (Tarefa 6, revisão da Tarefa 25, 4: antes eram duas regras, «1 Selos…» e «1. Selos…»).
 * O número simples (arábico ou romano) leva o ponto («1. Selos de prova»); o composto e a faixa, não («1.2–1.3 Figuras…»).
 * O título que já começa pelo número (o alemão impresso, «1. Testsiegel») fica como está.
 */
export function rotuloDaSubcolecao(numero: string | null | undefined, titulo: string): string {
  const n = numero?.trim().replace(/\.$/, '')
  if (!n) return titulo
  // o número da Nunn (Tarefa 23 da Nunn): a letra («B. Os tipos») e o composto de letra, romano e arábico, como o livro
  // imprime («A. I. 1. O primeiro grupo»). O título já numerado é o que começa pela letra e o ponto («A. Die …»): o artigo
  // português «A» não é número («A fabricação» → «A. A fabricação»).
  if (NUMERO_DA_NUNN.test(n)) {
    const impresso = numeroComoImpresso(n)
    return titulo.startsWith(`${impresso}.`) || titulo.startsWith(`${n}.`) ? titulo : `${impresso}. ${titulo}`
  }
  if (comecaPeloNumero(titulo, n)) return titulo
  return /^[\dIVXLC]+$/i.test(n) ? `${n}. ${titulo}` : `${n} ${titulo}`
}

/** O número de subcoleção da Nunn: uma letra maiúscula, e depois, com pontos, o romano e o arábico («B», «A.I.1»). */
const NUMERO_DA_NUNN = /^[A-Z](\.[IVXLC]+)?(\.\d+)?$/

/** «A.I.1» → «A. I. 1» (como «B. III. 2» no título do passo); o número que não é desse formato fica como está. */
export const numeroComoImpresso = (numero: string): string => (NUMERO_DA_NUNN.test(numero) ? numero.split('.').join('. ') : numero)
