/**
 * Os links do texto da seção do livro em capítulos (a Nunn; Tarefa 23 da Nunn, tela 1), achados na hora de desenhar, como
 * os da página do § e da leitura do IPIAO. Só ligam as peças que o trecho cita (`passage_item 'mentions'`; «Tf.» de outro livro
 * não tem menção e fica texto). Cada livro cita as peças pelo nome da série dela (os apelidos):
 * - «Tf. 9,1» pela prancha, e «Nr. 12» o selo do catálogo G (a Nunn); «fig. 3.25» (Katz); «nº 45» (Muller); «CAT44» (Yavneh);
 * - na lista («Nr. 12, 13a», «nºs 45, 46 e 51», «CAT36, 38–42»), cada número à sua peça; o intervalo («Tf. 9,1–2», «figs. 4.4–4.7»,
 *   «nºs 95 a 98») é um link só, que abre a folha com todas (passo 2 do plano geral, 23/12/2026);
 * - os outros apelidos como impressos («AI/Nr. 907», «pl. VII»);
 * - «Abb. 1» à figura de introdução (série vazia), pela regra das figuras do § (`linksDasFiguras`);
 * - a remissão a outro livro (`passage_ref`, com rota), como impressa («Autorin 2021, 6»), ao § ou ao passo de destino; e a do
 *   livro às próprias seções («cf. §4.3.2.3», nas publicações do usuário).
 * E as medidas da entrada (campo 6): a escala da prancha que o processamento junta a elas sai à parte. Posições em UTF-16.
 */
import { abreviarReferencia } from './abreviaturas'
import type { ReferenciaDaSecao } from '../banco/tipos'
import { ateEmOrdem, comTracoCurto, dentroDe, fimPorExtenso, linkDoIntervalo, semRepetir, TRACO_DE_INTERVALO } from '../item/intervalos'
import type { LinkNoTexto } from '../item/trechos'
import { linksDasFiguras } from '../telas/textoDoParagrafo'

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A rota da peça (o objeto dela). */
const rotaDaPeca = (r: ReferenciaDaSecao) => `/item/${encodeURIComponent(r.objeto)}`

/** Uma remissão da seção a outro livro: a citação como impressa e a rota do destino (null: o pacote não tem o destino). */
export interface RemissaoNoTexto {
  bruto: string
  rota: string | null
}

/**
 * Uma série de números com que um livro cita as peças: a chave antes do primeiro número, e o que vem antes do número da peça
 * em cada um («3.» em «3.25», «9,» em «9,1»; vazio em «45»). `nome` monta o número como o livro o escreve («Tf. 9,1»).
 */
interface Serie {
  chave: string
  /** O separador entre o grupo (o capítulo, a prancha) e o número; null: o número é simples. */
  grupo: '.' | ',' | null
  /** O apelido da peça → [grupo, número, letra]; null se não for desta série. */
  ler: (r: ReferenciaDaSecao, apelido: string) => [string, number, string] | null
  /** O número vale para a seção inteira, e não só no trecho que o banco diz citar a peça (a MAQ, que cita as peças a cada passo). */
  daSecaoToda?: true
  /** Os números do catálogo G (a Nunn), que valem também sem apelido. */
  catalogo?: true
  nome: (grupo: string, resto: string) => string
}
const doApelido = (re: RegExp, comGrupo: boolean) => (_: ReferenciaDaSecao, apelido: string): [string, number, string] | null => {
  const m = re.exec(apelido)
  return m ? (comGrupo ? [m[1]!, Number(m[2]), m[3] ?? ''] : ['', Number(m[1]), m[2] ?? '']) : null
}
const SERIES: readonly Serie[] = [
  { chave: String.raw`(?:Tf|[Pp]rs?)\.\s*`, grupo: ',', ler: doApelido(/^Tf\. (\d+),(\d+)([a-z]?)$/, true), nome: (g, x) => `pr. ${g},${x}` },
  { chave: String.raw`(?:Nr\.|nºs?)\s*`, grupo: null, ler: (r) => (r.serie === 'G' ? ['', r.numero, r.sufixo] : null), nome: (_, x) => `nº ${x}`, catalogo: true },
  // «2026a, fig. 11.3»: as publicações do usuário (SKC), com o ano do artigo no apelido
  { chave: String.raw`[Ff]igs?\.\s*`, grupo: '.', ler: doApelido(/^(?:\d{4}[a-z]?, )?fig\. (\d+)\.(\d+)([a-z]?)$/, true), nome: (g, x) => `fig. ${g}.${x}` },
  { chave: String.raw`[Ff]igs?\.\s*`, grupo: null, ler: doApelido(/^(?:\d{4}[a-z]?, )?fig\. (\d+)([a-z]?)$/, false), nome: (_, x) => `fig. ${x}` },
  { chave: String.raw`(?:[Nn]\s?[º°oᵒ]\s?[sˢ]?\.?|[Nn]os\.?|[Nn][uú]meros?|[Nn]um[ée]ros?|[Cc]at(?:al)?\.(?:\s*[Nn][º°oᵒ]\s?[sˢ]?\.?)?)\s*|^(?=\d+(?:\s*;\s*\d+){2})`, grupo: null, ler: doApelido(/^(\d+)([a-z]?)$/, false), nome: (_, x) => `nº ${x}`, daSecaoToda: true },
  { chave: String.raw`CAT\s?`, grupo: null, ler: doApelido(/^CAT(\d+)([a-z]?)$/, false), nome: (_, x) => `CAT${x}` },
]

const TRACO = new RegExp(String.raw`^\s*(?:${TRACO_DE_INTERVALO}|\b(?:à|a|to|bis)\b)\s*`, 'u')
/**
 * O que separa dois números da lista: a vírgula, o «;», «e», «et», com uma palavra de dúvida ou de ênfase no meio («46, talvez 47»,
 * «e sobretudo 157»); depois do número, o «bis» e um parêntese curto dele («21 (B-4-b), 22») não param a lista.
 */
const PALAVRA_NA_LISTA = String.raw`(?:talvez|provavelmente|possivelmente|sobretudo|ainda|também|depois|peut-être|probablement|sans doute|surtout|encore|aussi|puis|perhaps|possibly|probably|also)`
const MAIS_UM = new RegExp(
  String.raw`^(?:\s*bis\b)?(?:\s*\([^()]{1,40}\))?\s*(?:[,;]|\b(?:e|et|and|und|ou|or|oder)\b|&)\s*(?:(?:e|et|and|und|ou)\s+)?(?:${PALAVRA_NA_LISTA}\s+){0,2}`,
  'u',
)
/** Depois do número: nem letra, nem algarismo, nem o decimal ou a página dele («3.25.1», «45:3»); no grupo com vírgula, nem ela. */
const FIM_DO_NUMERO = String.raw`(?![\p{L}\p{Nd}]|[.:]\d)`
const FIM_COM_VIRGULA = String.raw`(?![\p{L}\p{Nd}]|[.,:]\d)`
/** Antes da chave, na mesma citação, um ano ou «op. cit.»: a figura é de outra obra («Petrie 1907, fig. 46»), não deste livro. */
const DE_OUTRA_OBRA = /(?:\b1[89]\d\d|\b20\d\d|\bop\. ?cit|\b[Ii]b(?:id|idem)\b)[^;()]*$/

const deOutraObra = (texto: string, em: number) => DE_OUTRA_OBRA.test(texto.slice(Math.max(0, em - 80), em))
/** O número logo depois do ano da outra obra, só com páginas, figuras e pontuação no meio («Seeden 1980, p. 95, n° 12»); «Margueron 1985, p. 96 para o nº 178» não. */
const LOGO_DEPOIS_DE_OUTRA = /(?:\b1[89]\d\d|\b20\d\d)(?:-?[a-z]\b)?(?:[\s,.:\d–-]|\bp{1,2}\.|\bfig\.|\bpl\.|\be\b|\bet\b|\b[IVXLC]+\b)*$/

type Posicao = [number, string]
interface NumeroNaLista {
  inicio: number
  fim: number
  grupo: string
  x: Posicao
}

/** Os links de uma série no texto: cada chave e a lista de números depois dela. */
function linksDaSerie(texto: string, serie: Serie, referencias: readonly ReferenciaDaSecao[], obra: string): LinkNoTexto[] {
  const pecas = referencias.flatMap((r) => {
    for (const a of r.serie === 'G' && r.apelidos.length === 0 ? [''] : r.apelidos) {
      const lido = serie.ler(r, a)
      if (lido) return [{ objeto: r.objeto, grupo: lido[0], x: [lido[1], lido[2]] as Posicao }]
    }
    return []
  })
  if (pecas.length === 0) return []
  const links: LinkNoTexto[] = []
  const acha = (n: NumeroNaLista) => pecas.find((p) => p.grupo === n.grupo && p.x[0] === n.x[0] && p.x[1] === n.x[1])
  const rotulo = (grupo: string, x: Posicao) => serie.nome(grupo, `${x[0]}${x[1]}`)
  const comGrupo = serie.grupo ? `(?:(\\d+)[${serie.grupo}]${serie.grupo === ',' ? '\\s?' : ''})?` : '()'
  const NUMERO = new RegExp(String.raw`^${comGrupo}(\d+)([a-z]?)${serie.grupo === ',' ? FIM_COM_VIRGULA : FIM_DO_NUMERO}`, 'u')

  /** O número em `pos`; sem o grupo escrito («11» depois de «43,4»; «29» em «3.25–29»), o do número de antes. */
  const ler = (pos: number, antes: NumeroNaLista | null): NumeroNaLista | null => {
    const m = NUMERO.exec(texto.slice(pos))
    if (!m) return null
    const grupo = m[1] || (serie.grupo ? (antes?.grupo ?? null) : '')
    return grupo === null ? null : { inicio: pos, fim: pos + m[0].length, grupo, x: [Number(m[2]), m[3]!] }
  }

  for (const m of texto.matchAll(new RegExp(String.raw`(?<![\p{L}\p{N}/])(?:${serie.chave})(?=\d)`, 'gu'))) {
    if (serie.chave.startsWith('[Ff]') ? deOutraObra(texto, m.index) : serie.daSecaoToda && LOGO_DEPOIS_DE_OUTRA.test(texto.slice(Math.max(0, m.index - 80), m.index))) continue
    let antes: NumeroNaLista | null = null
    let comeco = m.index // o primeiro link leva a chave («Tf. 9,1»); os seguintes, só o número
    for (let pos = m.index + m[0].length; ; ) {
      const de = ler(pos, antes)
      if (!de) break
      let fim = de.fim
      let ultimo = de
      const traco = TRACO.exec(texto.slice(de.fim))
      const lido = traco ? ler(de.fim + traco[0].length, de) : null
      const ate: NumeroNaLista | null = lido && lido.grupo === de.grupo ? { ...lido, x: [fimPorExtenso(de.x[0], String(lido.x[0])), lido.x[1]] } : null
      const dele = ate && ateEmOrdem(de.x, ate.x) ? semRepetir(pecas.filter((p) => p.grupo === de.grupo && dentroDe(p.x, de.x, ate.x)).sort((a, b) => a.x[0] - b.x[0] || (a.x[1] < b.x[1] ? -1 : 1)).map((p) => ({ objeto: p.objeto, rotulo: rotulo(p.grupo, p.x) }))) : []
      if (ate && dele.length > 1) {
        const trecho = comTracoCurto(texto.slice(de.inicio, ate.fim))
        const titulo = serie.nome(...(serie.grupo ? ([de.grupo, trecho.slice(de.grupo.length + 1).trim()] as const) : (['', trecho] as const)))
        links.push(linkDoIntervalo(comeco, ate.fim, { titulo: obra ? `${obra}: ${titulo}` : titulo, pecas: dele }))
      } else {
        const alvo = acha(de)
        if (alvo) links.push({ inicio: comeco, fim: de.fim, destino: `/item/${encodeURIComponent(alvo.objeto)}`, rotulo: texto.slice(comeco, de.fim) })
        const alvoDoFim = ate ? acha(ate) : undefined
        if (ate && alvoDoFim) links.push({ inicio: ate.inicio, fim: ate.fim, destino: `/item/${encodeURIComponent(alvoDoFim.objeto)}`, rotulo: texto.slice(ate.inicio, ate.fim) })
      }
      if (ate) {
        fim = ate.fim
        ultimo = ate
      }
      const mais = MAIS_UM.exec(texto.slice(fim))
      if (!mais) break
      antes = ultimo
      pos = fim + mais[0].length
      comeco = pos
    }
  }
  return links
}

/** O apelido que uma série já lê («Tf. 9,1», «45», «CAT44»): não se procura também como impresso. */
const daSerie = (r: ReferenciaDaSecao, apelido: string) => SERIES.some((s) => s.ler(r, apelido) !== null && !(s.catalogo && !/^Nr\. /.test(apelido)))

/**
 * Os links do texto de um trecho. `trechoId`: só as peças que ESTE trecho cita (a seção junta as de todos: um «Nr. 89» de outra
 * obra, numa nota, não é a peça 89 que outra nota da seção cita); sem ele, as da seção. `obra` nomeia a folha do intervalo.
 */
export function linksDaSecao(texto: string, referencias: readonly ReferenciaDaSecao[], remissoes: readonly RemissaoNoTexto[] = [], { trechoId, obra = '' }: { trechoId?: string; obra?: string } = {}): LinkNoTexto[] {
  if (texto === '') return []
  // a linha do sítio do Anhang («PA-…#3», src/sitios/apendice.ts) é do trecho dela
  const trecho = trechoId?.replace(/#\d+$/, '')
  const citadas = trecho === undefined ? referencias : referencias.filter((r) => !r.trechos || r.trechos.includes(trecho))
  const links: LinkNoTexto[] = SERIES.flatMap((s) => linksDaSerie(texto, s, s.daSecaoToda ? referencias : citadas, obra))
  const link = (inicio: number, fim: number, destino: string) => links.push({ inicio, fim, destino, rotulo: texto.slice(inicio, fim) })

  // os outros apelidos («AI/Nr. 907», «Gl. 12», «pl. VII»), como impressos
  for (const r of citadas)
    for (const apelido of r.apelidos) {
      if (daSerie(r, apelido)) continue
      const casa = abreviarReferencia(apelido)
      const re = new RegExp(`(?<![\\p{L}\\p{N}/])(?:${casa === apelido ? escapar(apelido) : `${escapar(apelido)}|${escapar(casa)}`})(?![\\p{L}\\p{Nd}])`, 'gu')
      for (const m of texto.matchAll(re)) link(m.index, m.index + m[0].length, rotaDaPeca(r))
    }

  // a figura de introdução (sem apelido) e, na obra que numera as peças de 1 em diante (a MAQ), a figura da peça de mesmo número
  const porNumero = citadas.filter((r) => r.serie === '' && (r.apelidos.length === 0 || r.apelidos.some((a) => /^\d+[a-z]?$/.test(a))))
  for (const l of linksDasFiguras(texto, porNumero, obra)) if (!deOutraObra(texto, l.inicio)) links.push(l)

  for (const rem of remissoes) {
    if (!rem.rota || rem.bruto.trim() === '') continue
    // onde quer que esteja, inteira: «§3.1» não é o começo de «§3.1.2»
    // no meio de uma lista («app. 2: nos. 57, 72, ⟦73⟧»), só o número entre ⟦ ⟧ é o link; o que vem antes diz de que lista ele é (Kletter 1996)
    const [antes, dentro] = rem.bruto.includes('⟦') ? rem.bruto.replace('⟧', '').split('⟦') : ['', rem.bruto.trim()]
    const re = new RegExp(`(?<![\\p{L}\\p{N}.])${escapar(antes!)}${escapar(dentro!)}(?!\\p{Nd}|\\.\\d)`, 'gu')
    // o «§ 87» que abre o parágrafo é o número dele, e não uma remissão que outro parágrafo da seção faz a ele (Keel 2007)
    for (const m of texto.matchAll(re)) if (m.index > 0 || !m[0].startsWith('§')) link(m.index + antes!.length, m.index + m[0].length, rem.rota)
  }

  // na ordem do texto; o que cruza um link já posto (o mais cedo, e no empate o mais longo) fica de fora
  links.sort((a, b) => a.inicio - b.inicio || b.fim - a.fim)
  const saida: LinkNoTexto[] = []
  for (const l of links) if (!saida.some((x) => x.inicio < l.fim && l.inicio < x.fim)) saida.push(l)
  return saida
}

const ESCALA = /^(.*?)\s*(\((?:prancha|Tafel|Tf\.|pr\.)\s[^)]*\))\s*$/su

/** As medidas da entrada (campo 6) e a escala da prancha que o processamento junta a elas («(prancha 2:1)»), à parte. */
export function escalaDasMedidas(literal: string): { medida: string; escala: string | null } {
  const m = ESCALA.exec(literal)
  return m && m[1]!.trim() !== '' ? { medida: m[1]!, escala: m[2]! } : { medida: literal, escala: null }
}

/** As medidas em português: o «x» entre dois números vira «×» (os números e as abreviações ficam como impressos). */
export const medidaEmPortugues = (medida: string): string => medida.replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1 × ')
