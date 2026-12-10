/**
 * A língua do ORIGINAL de cada obra (10/12/2026): o app foi escrito com o alemão dos livros na cabeça («Mostrar o alemão»,
 * `lang="de"`), mas a MAQ (Muller 2002) é em francês e a KATZ (Katz 2016) em inglês. A língua vem do dado — a
 * `publication.language` de cada pub-<SIGLA>.sqlite (lida ao abrir o banco, src/banco/nucleo.ts) ou a `passage.language`
 * do trecho — e o alemão vale só quando o dado não diz nada (os pacotes de antes, a camada do usuário).
 *
 * Nas telas, a coluna do original continua com a chave interna `'de'` (src/paragrafo/pecas.tsx, `Lingua`) e as âncoras das
 * hipóteses SKC continuam gravando `lingua: "de"` para «o texto do livro» (src/hipoteses/modelo.ts): só o que se mostra
 * (o nome da língua, a sigla da aba, o atributo `lang`) passa a ser o da obra.
 */

/** A língua que vale quando o dado não diz: o alemão dos livros de antes. */
export const LINGUA_PADRAO = 'de'

/** Os nomes em português (minúsculos, todos masculinos: «o alemão», «o francês»). Uma língua fora da lista mostra o código. */
const NOMES: Readonly<Record<string, string>> = {
  de: 'alemão',
  en: 'inglês',
  fr: 'francês',
  it: 'italiano',
  es: 'espanhol',
  nl: 'holandês',
  la: 'latim',
  he: 'hebraico',
  ar: 'árabe',
  pt: 'português',
}

/**
 * O código da língua, normalizado: minúsculo, só a língua («fr-FR» → «fr», « EN » → «en»); vazio, null ou fora do formato →
 * o padrão (`LINGUA_PADRAO`).
 */
export function normalizarLingua(codigo: unknown): string {
  if (typeof codigo !== 'string') return LINGUA_PADRAO
  const l = codigo.trim().toLowerCase().split(/[-_]/)[0] ?? ''
  return /^[a-z]{2,3}$/.test(l) ? l : LINGUA_PADRAO
}

/** «alemão», «francês», «inglês»; a língua desconhecida, o código. */
export const nomeDaLingua = (codigo: unknown): string => {
  const l = normalizarLingua(codigo)
  return NOMES[l] ?? l
}

/** «Alemão», «Francês» (o cabeçalho da coluna e o nome da região). */
export const nomeDaLinguaMaiusculo = (codigo: unknown): string => {
  const nome = nomeDaLingua(codigo)
  return nome.charAt(0).toUpperCase() + nome.slice(1)
}

/** «o alemão», «o francês» (todos os nomes da lista são masculinos). */
export const comArtigo = (codigo: unknown): string => `o ${nomeDaLingua(codigo)}`

/** A sigla da aba no celular: «DE», «FR», «EN». */
export const siglaDaLingua = (codigo: unknown): string => normalizarLingua(codigo).toUpperCase()

// ---------------------------------------------------------------------------
// As línguas das obras do pacote aberto
// ---------------------------------------------------------------------------

let porObra = new Map<string, string>()

/**
 * Guarda as línguas das obras do pacote que acabou de abrir (src/banco/cliente.ts, a cada abertura). Uma obra sem
 * `publication.language` fica de fora (vale o padrão).
 */
export function registrarLinguasDasObras(publicacoes: readonly { sigla: string; lingua?: string | null }[]): void {
  porObra = new Map(publicacoes.flatMap((p) => (p.lingua ? [[p.sigla, normalizarLingua(p.lingua)] as const] : [])))
}

/**
 * A língua do original da obra (`publication.language`), já conhecida: as telas só desenham depois que o banco abriu, e ele
 * registra as línguas ao abrir. Sigla desconhecida (a camada do usuário, a CSSL, um pacote sem a coluna): o padrão.
 */
export const linguaDaObra = (sigla: string | null | undefined): string => (sigla ? porObra.get(sigla) : undefined) ?? LINGUA_PADRAO

/** A sigla da obra de um id do pacote: o trecho «PA-MAQ-001-cat-1» → «MAQ»; o item «KATZ-2.001» → «KATZ»; null sem ela. */
export function siglaDoId(id: string | null | undefined): string | null {
  if (!id) return null
  const partes = id.split('-')
  const sigla = partes[0] === 'PA' || partes[0] === 'TI' ? partes[1] : partes[0]
  return sigla && porObra.has(sigla) ? sigla : null
}

/** A língua do original de um trecho (`PA-<SIGLA>-…`) ou de um item (`<SIGLA>-…`) pela obra dele; sem obra conhecida, o padrão. */
export const linguaDoId = (id: string | null | undefined): string => linguaDaObra(siglaDoId(id))
