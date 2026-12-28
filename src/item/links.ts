import { abreviarReferencia } from '../leitura/abreviaturas'
import type { ReferenciaBibliografica, Remissao } from '../banco/tipos'
import { ateEmOrdem, comTracoCurto, dentroDe, fimPorExtenso, linkDoIntervalo, numeroELetra, semRepetir, TRACO_DE_INTERVALO } from './intervalos'
import type { LinkNoTexto } from './trechos'

/** Um trecho já ocupado (termo ou âncora), em UTF-16. */
export interface Ocupado {
  inicio: number
  fim: number
}

interface Contexto {
  /** O rótulo da leitura ("TESTE I: 1"): a remissão só vale dentro da mesma obra (em qualquer volume dela). */
  fonte: string
  /** O item da leitura: só as referências bibliográficas dele (ou sem item) entram. */
  itemId: string
  bibliografia: readonly ReferenciaBibliografica[]
  remissoes: readonly Remissao[]
}

/**
 * O número do catálogo de uma origem ("TESTE I: 2" → "2"); null se não for um número ("TESTE I: Abb. 1"). A origem é a
 * que o APP gera (`origemDe`, decisão 39); a forma antiga ("TESTE I, 2") continua aceita. O texto do livro não passa
 * por aqui: nele se procura só o número (veja `prioridadeDaRemissao`).
 */
export function numeroDoCatalogo(origem: string | null): string | null {
  if (!origem) return null
  // o rótulo impresso do livro em capítulos: só o do catálogo («Nunn Gl. 12») é número; a prancha e a Abb., não
  const m = ROTULO_IMPRESSO.test(origem) ? /\sGl\.\s*(\d+[a-z]?)$/.exec(origem) : /[,:]\s*(\d+[a-z]?)$/.exec(origem)
  return m ? m[1]! : null
}

/**
 * O rótulo impresso do livro em capítulos (Tarefa 24a da Nunn): «Nunn Gl. 12», «Nunn Tf. 9,1», «Nunn Abb. 1». Só quando o livro
 * vem sem «:» nem «,» antes do apelido: «TESTE I: Abb. 1» é a origem da obra de catálogo (decisão 39), não um rótulo impresso.
 */
const ROTULO_IMPRESSO = /^([^:,]+?)\s(?:Gl\.|Tf\.|Abb\.|pr\.|fig\.)\s*\S+$/

/** "TESTE I: 2" (ou "TESTE I, 2") → "TESTE I" (a obra e o volume); «Nunn Gl. 12» → «Nunn». */
const obraDe = (origem: string) => ROTULO_IMPRESSO.exec(origem)?.[1] ?? origem.replace(/[,:]\s*[^,:]*$/, '')

/**
 * A obra sem o volume («IPIAO IV» → «IPIAO»; «GGG» e «Nunn» ficam). A numeração do catálogo é única na obra, de um volume ao
 * outro (o id do item é `<SIGLA>-<número>`): a descrição do IPIAO IV remete ao 125 do volume I (pedido do usuário, 04/12/2026).
 */
const obraSemVolume = (origem: string) => obraDe(origem).replace(/\s+[IVXLC]+$/, '')

const LETRA_OU_NUMERO = /[\p{L}\p{N}]/u

/** O code point que termina em `i` (o anterior à posição), respeitando pares de surrogates. */
function anteriorA(texto: string, i: number): string {
  if (i <= 0) return ''
  const c = texto.charCodeAt(i - 1)
  if (c >= 0xdc00 && c <= 0xdfff && i >= 2) {
    const h = texto.charCodeAt(i - 2)
    if (h >= 0xd800 && h <= 0xdbff) return texto.slice(i - 2, i)
  }
  return texto[i - 1]!
}
const seguinteA = (texto: string, i: number): string => (i >= texto.length ? '' : String.fromCodePoint(texto.codePointAt(i)!))

/** Fronteira de palavra: nem letra nem algarismo colado antes ou depois. */
const emFronteira = (texto: string, inicio: number, fim: number) =>
  !LETRA_OU_NUMERO.test(anteriorA(texto, inicio)) && !LETRA_OU_NUMERO.test(seguinteA(texto, fim))

// os hifens e traços: o comum, o inseparável (U+2011, «343‑344» na tradução), o de figura e o meia-risca
const SEPARADOR = String.raw`(?:[.,\u2010\u2011\u2012–-]|\be\b|\bund\b|\bou\b)`
const CHAMADA = String.raw`\b(?:cf|vgl|cp)\.`
/** Antes do número: "(", ";" ou "cf."/"vgl.", e no máximo outros números da lista. */
const ANTES = new RegExp(String.raw`(\(|;|${CHAMADA})\s*(?:\d+[a-z]?\s*${SEPARADOR}\s*)*$`, 'i')
/** Depois de um número chamado por "cf.": a lista, e então ")", ";", fim de frase, vírgula ou o fim do texto. */
const DEPOIS_DA_CHAMADA = new RegExp(String.raw`^(?:\s*${SEPARADOR}\s*\d+[a-z]?)*\s*(?:[);]|\.(?:\s|$)|,\s|$)`, 'i')
/** Depois de um número entre parênteses: só a lista (";" incluído), até ")" ou ";". */
const DEPOIS_NO_PARENTESE = new RegExp(String.raw`^(?:\s*(?:${SEPARADOR}|;)\s*\d+[a-z]?)*\s*[);]`, 'i')
/** A mesma lista, fechada por ")". */
const FECHA_COM_PARENTESE = new RegExp(String.raw`^(?:\s*(?:${SEPARADOR}|;)\s*\d+[a-z]?)*\s*\)`, 'i')
/** O catálogo do próprio livro, pelo nome («Kat.-Nr. 93–101», o KAM), sem ano nem «:» antes (o catálogo de outra obra). */
const DO_PROPRIO_CATALOGO = new RegExp(String.raw`(?:^|[^:\d\s][\s,(]*|\()(?:Kat\.-?\s?Nr\.|nº de cat\.)\s*(?:\d+[a-z]?\s*${SEPARADOR}\s*)*$`, 'i')
/** O começo de um parêntese aberto como remissão: números (talvez depois de "cf."), separados também por ";". */
const ABERTO_COMO_REMISSAO = new RegExp(String.raw`^\s*(?:${CHAMADA}\s*)?(?:\d+[a-z]?\s*(?:${SEPARADOR}|;)\s*)*$`, 'i')

/** Onde abre o parêntese em que `pos` está; -1 fora de parênteses. */
function aberturaDoParentese(texto: string, pos: number): number {
  let nivel = 0
  for (let i = pos - 1; i >= 0; i--) {
    const c = texto[i]
    if (c === ')') nivel += 1
    else if (c === '(') {
      if (nivel === 0) return i
      nivel -= 1
    }
  }
  return -1
}

/**
 * Quanto um número no texto parece uma remissão: 0 = não é; 2 = chamado por "cf."/"vgl." ou numa
 * lista entre parênteses fechada por ")"; 1 = numa lista entre parênteses que segue com ";".
 * - "(" abre a lista só se vier direto antes dos números;
 * - ";" só continua uma lista se o parêntese foi aberto como remissão ("(12; 5)", "(cf. 2; 5)"),
 *   e não "(Abb. 3; 4)" nem "(Taf. 12; 5)";
 * - entre parênteses a lista acaba em ")" ou ";": "(3. fase)" não é remissão.
 */
function prioridadeDaRemissao(texto: string, inicio: number, fim: number): number {
  const antes = texto.slice(0, inicio)
  if (DO_PROPRIO_CATALOGO.test(antes)) return 2
  const m = ANTES.exec(antes)
  if (!m) return remissaoDepoisDePalavras(texto, inicio, fim)
  const depois = texto.slice(fim)
  const abertura = m[1]!
  if (abertura !== '(' && abertura !== ';') return DEPOIS_DA_CHAMADA.test(depois) ? 2 : 0
  if (abertura === ';') {
    const abre = aberturaDoParentese(texto, inicio)
    if (abre < 0 || !ABERTO_COMO_REMISSAO.test(texto.slice(abre + 1, inicio))) return 0
  }
  if (!DEPOIS_NO_PARENTESE.test(depois)) return 0
  return FECHA_COM_PARENTESE.test(depois) ? 2 : 1
}

/** Antes do número, uma abreviatura que o faz figura, prancha ou página («Abb. 3», «Taf. 12», «p. 40»): não é remissão. */
const ABREVIATURA_ANTES = /(?:\b(?:Abb|Taf|Tf|Figs?|Pls?|prs?|S|p|pp|Nr|No|n)\.|\bnºs?)\s*$/i

/**
 * O número no fim de um parêntese aberto por «cf.»/«vgl.» com palavras no meio: «(cf. os grifos em 356)» (pedido do usuário,
 * 04/12/2026). Só o primeiro número do parêntese (e os da lista dele), sem abreviatura antes, e a lista fecha com ")" ou ";".
 * Nota 1, abaixo do «cf. 356)» direto.
 */
function remissaoDepoisDePalavras(texto: string, inicio: number, fim: number): number {
  const abre = aberturaDoParentese(texto, inicio)
  if (abre < 0) return 0
  const dentro = texto.slice(abre + 1, inicio)
  const chamada = new RegExp(String.raw`^\s*${CHAMADA}\s*`, 'i').exec(dentro)
  if (!chamada) return 0
  // as palavras entre a chamada e o número: sem algarismos, salvo a lista de números logo antes («em 1378-1380»)
  const meio = dentro.slice(chamada[0].length).replace(new RegExp(String.raw`(?:\d+[a-z]?\s*${SEPARADOR}\s*)+$`, 'i'), '')
  if (/\d/.test(meio) || /[()]/.test(meio) || ABREVIATURA_ANTES.test(meio)) return 0
  return DEPOIS_NO_PARENTESE.test(texto.slice(fim)) ? 1 : 0
}

/** Depois do número, uma era ou uma unidade («3500 aEC», «12 cm»): não é remissão. */
const ERA_OU_UNIDADE_DEPOIS = /^\s*(?:aEC|EC|dEC|a\.\s?C|d\.\s?C|v\.\s?Chr|n\.\s?Chr|%|cm|mm|m|km|g|kg)\b/i
/** Na frase, a palavra que chama o número («como em 218», «que 173», «a cena de 188», «sobre 129»). */
const PALAVRA_ANTES = /(?:^|[^\p{L}])(?:em|de|da|do|das|dos|a|à|ao|aos|que|como|sobre|com|ver|veja|e|ou|já|também|abaixo|acima|in|bei|mit|wie|zu|und|von|auch|schon)[,]?\s+$/iu

/**
 * O número citado na frase ou no resto de uma lista de remissões (pedido do usuário de 04/12/2026): «como em 218», «que 173»,
 * «(275.316.330 e muitas outras)». Só vale para os números que o livro marca como remissão (em negrito no original: a menção
 * do trecho, `passage_item 'mentions'`), e com nota 0,5, abaixo das formas de remissão (entre parênteses ou depois de «cf.»).
 * - Dentro de um parêntese, só se ele foi aberto como remissão (números, talvez depois de «cf.»): «(Abb. 3; 4)» não.
 * - Fora de parênteses, só depois de uma palavra que chama o número («em 1860»: o IPIAO vai até 1974; como o número é uma
 *   menção do trecho, um ano igual a ele no mesmo texto é raro, e a ocorrência na forma de remissão vence).
 * - Nunca a figura, a prancha e a página («Abb. 3», «p. 40»), a página depois do ano («Keel 2004: 148»), o decimal («2,467»)
 *   e o número com era ou unidade («3500 aEC», «12 cm»).
 */
function numeroNaFrase(texto: string, inicio: number, fim: number): number {
  const antes = texto.slice(Math.max(0, inicio - 16), inicio)
  const depois = texto.slice(fim, fim + 12)
  if (ABREVIATURA_ANTES.test(antes) || /:\s*$/.test(antes) || /\d,$/.test(antes) || /^,\d/.test(depois) || ERA_OU_UNIDADE_DEPOIS.test(depois)) return 0
  // o número logo depois de outro da lista («380.551», «286-288», «327.336»)
  const depoisDeOutro = new RegExp(String.raw`\d[a-z]?\s*${SEPARADOR}\s*$`, 'i').test(antes)
  const abre = aberturaDoParentese(texto, inicio)
  if (abre >= 0) {
    const dentro = texto.slice(abre + 1, inicio)
    // aberto como remissão, e o número numa lista: depois de outro número, ou com outro logo depois («(3. fase)» não)
    const emLista = /\d/.test(dentro) || new RegExp(String.raw`^\s*${SEPARADOR}\s*\d`, 'i').test(depois)
    if (ABERTO_COMO_REMISSAO.test(dentro) && emLista) return 0.5
    // o primeiro número do parêntese, seguido de palavra: «(16 e, sobre …)», «(cf. 465 e, sobre …)», «(1448 com …)»
    if (ABERTO_COMO_REMISSAO.test(dentro) && /^\s+\p{Ll}/u.test(depois)) return 0.5
    // depois de «;», no parêntese de uma citação: «(Kaelin 2004: Kap.2.3 e 2.4.2; 147)», «(Keel 1984: 57f; 445-446)»;
    // não no de uma figura ou prancha («(Abb. 3; 4)», «(Taf. 12; 5)»)
    if (/;\s*$/.test(antes) && !/\b(?:Abb|Taf|Tf|Figs?|Pls?|prs?)\./i.test(dentro) && DEPOIS_NO_PARENTESE.test(texto.slice(fim))) return 0.5
    // depois de palavras («(sobre Tuéris, 286-288)», «(como já a deusa em 425)», «(cf. abaixo, sobre 129)»): a lista do
    // número fecha o parêntese ou vai até «;»; «(Abb. 3; 4)» e «(Taf. 12; 5)» não (o «;» depois de um número não chama)
    const chamado = PALAVRA_ANTES.test(antes) || /\p{L}[.,]?\s+$/u.test(antes) || depoisDeOutro
    const listaSegue = DEPOIS_NO_PARENTESE.test(texto.slice(fim)) || new RegExp(String.raw`^(?:\s*${SEPARADOR}\s*\d+[a-z]?)*\s+\p{Ll}`, 'iu').test(texto.slice(fim))
    return chamado && listaSegue ? 0.5 : 0
  }
  if (depoisDeOutro) return 0.5
  return PALAVRA_ANTES.test(antes) ? 0.5 : 0
}

/**
 * Dois números com um traço no meio, sem outro algarismo colado («437-441», «1378-80»); não «2-3,5» nem «1990-1995:». O ponto antes
 * é o da lista («(425.437.439-440)»), e quem diz se é uma remissão é a nota do primeiro número.
 */
const INTERVALO = new RegExp(String.raw`(?<![\p{L}\p{N}]|\d[,:])(\d{1,4}[a-z]?)\s*${TRACO_DE_INTERVALO}\s*(\d{1,4}[a-z]?)(?![\p{L}\p{Nd}]|[,:]\d)`, 'gu')

/**
 * Os links do texto que o banco não grava como trechos (R14), achados na hora de desenhar:
 *
 * - cada referência bibliográfica resolvida do item (`bruto`, senão `curta`) → `/obra/<obraId>`,
 *   na primeira ocorrência livre em fronteira de palavra ("Autor 1995" não casa em "Autor 1995a");
 * - cada remissão com número no pacote → `/item/<número>`, onde o número do catálogo dela aparece
 *   como remissão na mesma obra (veja `prioridadeDaRemissao`), preferindo "cf." ou ")" a ";".
 *
 * - cada intervalo com as duas pontas entre as remissões («437–441»; o fim pode vir abreviado, «1378–80») → um link só, que
 *   abre a folha com as peças dele (as remissões do meio também estão entre as do texto), em toda ocorrência que pareça
 *   remissão (passo 2 do plano geral, 23/12/2026).
 *
 * Nenhum link cobre um trecho ocupado (termo ou âncora) nem outro link. Os que não se acham
 * aparecem só nas seções Relações e Bibliografia. Posições em UTF-16; saem em ordem.
 */
export function acharLinks(texto: string, ocupados: readonly Ocupado[], ctx: Contexto): LinkNoTexto[] {
  const tomados: Ocupado[] = ocupados.filter((o) => Number.isFinite(o.inicio) && Number.isFinite(o.fim) && o.inicio < o.fim)
  const livre = (inicio: number, fim: number) => tomados.every((o) => fim <= o.inicio || inicio >= o.fim)
  const links: LinkNoTexto[] = []

  /** A melhor ocorrência livre de `alvo` (a de maior nota; empate: a primeira); -1 sem nenhuma. */
  const melhor = (alvo: string, nota: (inicio: number, fim: number) => number): number => {
    let achado = -1
    let maior = 0
    for (let i = texto.indexOf(alvo); i >= 0; i = texto.indexOf(alvo, i + 1)) {
      const f = i + alvo.length
      if (!livre(i, f) || !emFronteira(texto, i, f)) continue
      const n = nota(i, f)
      if (n > maior) {
        maior = n
        achado = i
      }
    }
    return achado
  }
  const tomar = (inicio: number, fim: number, destino: string, rotulo: string) => {
    tomados.push({ inicio, fim })
    links.push({ inicio, fim, destino, rotulo })
  }

  for (const r of ctx.bibliografia) {
    if (!r.resolvida || !r.obraId || (r.itemId !== null && r.itemId !== ctx.itemId)) continue
    // no português, a citação traz as abreviaturas da casa («Taf. 9» → «pr. 9»)
    for (const forma of new Set([r.bruto, r.bruto && abreviarReferencia(r.bruto), r.curta])) {
      if (!forma) continue
      const i = melhor(forma, () => 1)
      if (i < 0) continue
      tomar(i, i + forma.length, `/obra/${encodeURIComponent(r.obraId)}`, `${forma}, na bibliografia`)
      break
    }
  }

  const obra = obraSemVolume(ctx.fonte)
  const doCatalogo = ctx.remissoes.flatMap((r) => {
    const x = numeroELetra(numeroDoCatalogo(r.origem) ?? '')
    return x && r.numero && obraSemVolume(r.origem!) === obra ? [{ x, objeto: r.numero, origem: r.origem! }] : []
  })
  if (doCatalogo.length > 1)
    for (const m of texto.matchAll(INTERVALO)) {
      const de = numeroELetra(m[1]!)!
      const fim = numeroELetra(m[2]!)!
      const ate = [fimPorExtenso(de[0], String(fim[0])), fim[1]] as [number, string]
      const [i, f] = [m.index, m.index + m[0].length]
      const conhecida = (x: readonly [number, string]) => doCatalogo.some((r) => r.x[0] === x[0] && (x[1] === '' || r.x[1] === x[1]))
      if (de[0] === ate[0] || !ateEmOrdem(de, ate) || !conhecida(de) || !conhecida(ate) || !livre(i, f)) continue
      if (!(prioridadeDaRemissao(texto, i, i + m[1]!.length) || numeroNaFrase(texto, i, i + m[1]!.length))) continue
      const dele = doCatalogo.filter((r) => dentroDe(r.x, de, ate)).sort((a, b) => a.x[0] - b.x[0] || (a.x[1] < b.x[1] ? -1 : 1))
      const pecas = semRepetir(dele.map((r) => ({ objeto: r.objeto, rotulo: `${r.x[0]}${r.x[1]}` })))
      if (pecas.length < 2) continue
      tomados.push({ inicio: i, fim: f })
      links.push(linkDoIntervalo(i, f, { titulo: `${obraDe(dele[0]!.origem)}: ${comTracoCurto(m[0])}`, pecas }))
    }
  for (const r of ctx.remissoes) {
    const numero = numeroDoCatalogo(r.origem)
    if (!r.numero || !numero || obraSemVolume(r.origem!) !== obra) continue
    const i = melhor(numero, (i, f) => prioridadeDaRemissao(texto, i, f) || numeroNaFrase(texto, i, f))
    if (i >= 0) tomar(i, i + numero.length, `/item/${encodeURIComponent(r.numero)}`, `Abrir ${r.numero}, ${r.origem}`)
  }

  return links.sort((x, y) => x.inicio - y.inicio)
}
