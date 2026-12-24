import type { TrechoDoParagrafo } from '../banco/tipos'
import { temQuadro } from '../ui/quadro'

/**
 * O parágrafo que a virada da página corta (passo 4 do plano geral, 23/12/2026): o processamento guarda um trecho por bloco
 * impresso, e o parágrafo que continua na página seguinte (ou depois de uma figura) vira dois trechos. A leitura mostra os dois
 * num parágrafo só; os trechos, os ids, as notas e as citações continuam os mesmos.
 *
 * Decide-se pelo texto do livro (o original), para as duas línguas terem as mesmas linhas:
 * - o primeiro não termina uma frase, e o segundo começa em minúscula; ou
 * - o primeiro para numa palavra que pede a seguinte («les maquettes de», «au milieu du»), e o segundo vem de outra página.
 * Ficam como estão os quadros, os itens («a) …», «- …»), as listas de abreviaturas («ouv. : …») e as linhas curtas.
 */

/** Um parágrafo cortado enche a linha impressa: o mais curto é um título, um item ou uma entrada de lista. */
const LINHA_CHEIA = 60
/** Depois de dois-pontos, só o texto comprido continua a frase; o curto é o primeiro item de uma lista. */
const DEPOIS_DE_DOIS_PONTOS = 40

/** As palavras que nunca fecham uma frase (francês, inglês, alemão). */
const PEDE_A_SEGUINTE =
  /(?:^|[\s('’«“])(?:à|au|aux|avec|ce|ces|cette|chez|comme|dans|de|des|dont|du|en|entre|et|la|le|les|leur|leurs|mais|ne|ou|où|par|pour|qu|que|qui|sa|sans|se|ses|son|sous|sur|un|une|vers|a|an|and|as|at|by|for|from|in|into|its|of|on|or|than|that|the|their|to|which|with|als|am|an|auf|aus|bei|bis|das|dem|den|der|des|die|ein|eine|einem|einen|einer|eines|für|im|ist|mit|nach|oder|über|und|unter|vom|von|vor|wie|zu|zum|zur)$/iu

/** O fim do trecho sem as chamadas de nota. */
const semChamadas = (texto: string) => texto.trimEnd().replace(/[\s⁰¹²³⁴⁵⁶⁷⁸⁹]+$/u, '')

/** «a) », «(ii) », «2. », «b. », «- », «• »: um item, que começa a própria linha («d. h.» não). */
const ITEM = /^\s*(?:\(?(?:[a-z]\d?|[ivx]{1,5})\)|\d+[.)]|[-–•*]|[a-h]\.(?!\s?\p{L}\.))\s/iu
/** «[equação …: imagem no original, p. 65]»: o aviso no lugar do que não é texto fica na própria linha. */
const AVISO = /^\s*\[[^\]]+\]\s*$/u
/** «ouv. : rangée», «dim. = …»: uma entrada de lista de abreviaturas. */
const ABREVIATURA = /^\s*[^\s:=]{1,16}(?:\s[^\s:=]{1,16})?\s?[:=]\s/u

export function continuaNoSeguinte(a: Pick<TrechoDoParagrafo, 'texto' | 'pagina' | 'portugues'>, b: Pick<TrechoDoParagrafo, 'texto' | 'pagina' | 'portugues'>): boolean {
  if ((a.portugues === null) !== (b.portugues === null)) return false
  if (temQuadro(a.texto) || temQuadro(b.texto) || ITEM.test(b.texto) || ABREVIATURA.test(b.texto) || AVISO.test(a.texto) || AVISO.test(b.texto)) return false
  const fim = semChamadas(a.texto)
  if (fim.length < LINHA_CHEIA || /[.!?;…]["”’»)\]]*$/u.test(fim)) return false
  const minuscula = /^\s*[«“"'‘(]*\p{Ll}/u.test(b.texto)
  if (/:$/u.test(fim)) return minuscula && b.texto.length >= DEPOIS_DE_DOIS_PONTOS
  if (minuscula) return true
  return a.pagina !== null && b.pagina !== null && b.pagina > a.pagina && PEDE_A_SEGUINTE.test(fim)
}

/** Os trechos da seção, um grupo por parágrafo da leitura (quase sempre de um só). */
export function paragrafosDaLeitura<T extends Pick<TrechoDoParagrafo, 'texto' | 'pagina' | 'portugues'>>(trechos: readonly T[]): T[][] {
  const grupos: T[][] = []
  for (const t of trechos) {
    const ultimo = grupos.at(-1)
    if (ultimo && continuaNoSeguinte(ultimo.at(-1)!, t)) ultimo.push(t)
    else grupos.push([t])
  }
  return grupos
}
