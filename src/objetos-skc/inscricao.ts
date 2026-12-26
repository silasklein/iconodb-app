/**
 * A inscrição e os nomes pessoais de um objeto SKC (pedido do usuário, 04/12/2026: «I must be able to add also names and
 * inscriptions»; layout aprovado na tela «Coleção pessoal» do canvas da camada dos nomes). PURO.
 *
 * FORMATO (no registro `objeto`; um `alterar` por campo, como o resto da ficha):
 *   inscricaoTranslit   a transliteração (forma do SBL, exibida em itálico).
 *   inscricaoHe         a inscrição na escrita quadrada (feita da transliteração; a pessoa pode corrigir).
 *   inscricaoTraducao   a tradução em português.
 *   inscricaoLingua     a língua: um código de LINGUAS ("hebraico", "amonita"…) ou "".
 *   inscricaoWss        o número do corpus de Avigad e Sass 1997, ou "": com ele a língua é a do corpus.
 *   nomes               a lista dos nomes na ordem da inscrição (JSON, gravada inteira a cada mudança): NomeSkc[].
 * Os campos desconhecidos continuam ignorados (o porte em Python da Tarefa 16 não os exporta ainda).
 *
 * As regras da escrita são as do pipeline (iconodb/nomes/grafia.py e wss.py), portadas: `sbl`, `paraHebraico`, `chave`,
 * `linguaDoWss`.
 */
import type { Json } from '../usuario/eventos'

/** Um nome na inscrição. */
export interface NomeSkc {
  /** dono | genitor | avo | conjuge | senhor | indeterminado */
  papel: string
  genero: 'm' | 'f' | null
  /** O verbete do nome (do glossário do pacote ou um verbete seu); null num fragmento. */
  nome: string | null
  /** A leitura do nome na inscrição (SBL). */
  leitura: string
  /** O elemento teofórico (o verbete «-yhw»…) e a divindade dele («JHWH»), com o rótulo para as telas e os filtros. */
  elemento: string | null
  divindade: string | null
  elementoRotulo: string | null
  /** Os verbetes das partes do título («servo do rei»). */
  titulos: string[]
}

/** O papel na tela: [papel, gênero, rótulo]. A ordem é a da escolha. */
export const PAPEIS: readonly [string, 'm' | 'f' | null, string][] = [
  ['dono', 'm', 'Dono'],
  ['dono', 'f', 'Dona'],
  ['genitor', 'm', 'Pai'],
  ['genitor', 'f', 'Mãe'],
  ['avo', 'm', 'Avô'],
  ['avo', 'f', 'Avó'],
  ['conjuge', 'm', 'Marido'],
  ['conjuge', 'f', 'Mulher'],
  ['senhor', 'm', 'Senhor'],
  ['senhor', 'f', 'Senhora'],
  ['indeterminado', null, 'Nome'],
]

export const rotuloDoPapel = (papel: string, genero: 'm' | 'f' | null): string =>
  PAPEIS.find(([p, g]) => p === papel && g === genero)?.[2] ?? PAPEIS.find(([p]) => p === papel)?.[2] ?? 'Nome'

/** As línguas da escolha (as do pipeline, com as categorias de Avigad e Sass). */
export const LINGUAS: readonly [string, string][] = [
  ['hebraico', 'hebraico'],
  ['fenicio', 'fenício'],
  ['aramaico', 'aramaico'],
  ['amonita', 'amonita'],
  ['moabita', 'moabita'],
  ['edomita', 'edomita'],
  ['moabita ou edomita', 'moabita ou edomita'],
  ['aramaico ou amonita', 'aramaico ou amonita'],
  ['fenicio ou aramaico', 'fenício ou aramaico'],
  ['egipcio', 'egípcio'],
  ['acadio', 'acádio'],
  ['indefinida', 'indefinida'],
  ['indeterminada', 'indeterminada'],
]

const texto = (v: Json | undefined): string => (typeof v === 'string' ? v : '')

/** Os nomes do registro; o que não está no formato fica de fora (a leitura aceita o que vier). */
export function lerNomes(campos: Readonly<Record<string, Json>>): NomeSkc[] {
  const v = campos.nomes
  if (!Array.isArray(v)) return []
  return v.flatMap((x): NomeSkc[] => {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return []
    const genero = x.genero === 'm' || x.genero === 'f' ? x.genero : null
    const nome = texto(x.nome) || null
    const leitura = texto(x.leitura)
    if (!nome && !leitura) return []
    return [
      {
        papel: texto(x.papel) || 'indeterminado',
        genero,
        nome,
        leitura,
        elemento: texto(x.elemento) || null,
        divindade: texto(x.divindade) || null,
        elementoRotulo: texto(x.elementoRotulo) || null,
        titulos: Array.isArray(x.titulos) ? x.titulos.filter((t): t is string => typeof t === 'string' && t !== '') : [],
      },
    ]
  })
}

/** O valor gravado de uma lista de nomes (sem os vazios). */
export function camposDosNomes(nomes: readonly NomeSkc[]): Json {
  return nomes
    .filter((n) => n.nome || n.leitura.trim())
    .map((n) => ({
      papel: n.papel,
      genero: n.genero,
      nome: n.nome,
      leitura: n.leitura.trim(),
      elemento: n.elemento,
      divindade: n.divindade,
      elementoRotulo: n.elementoRotulo,
      titulos: [...n.titulos],
    }))
}

// ---- a escrita (portada de iconodb/nomes/grafia.py) ----

const HEB: Record<string, string> = {
  ʾ: 'א', b: 'ב', g: 'ג', d: 'ד', h: 'ה', w: 'ו', z: 'ז', ḥ: 'ח', ṭ: 'ט', y: 'י', k: 'כ', l: 'ל', m: 'מ', n: 'נ', s: 'ס',
  ʿ: 'ע', p: 'פ', ṣ: 'צ', q: 'ק', r: 'ר', š: 'ש', ś: 'ש', t: 'ת',
}
const FINAL: Record<string, string> = { כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' }
const LETRAS_HE = new Set([...Object.values(HEB), ...Object.values(FINAL)])
const SIGLAS = new Set('<>[]()‹›{}?!/·.,:;…-–—|* \t'.split(''))
const LACUNA = new Set('…[-–'.split(''))

/** A transliteração na forma do SBL (semítica): álef ʾ, áin ʿ, minúsculas, j → y; ` ‘ ꜥ → ʿ e ' ’ ʼ → ʾ (atalhos de teclado). */
export function sbl(t: string): string {
  return t
    .normalize('NFC')
    .replace(/[‹]/g, '<')
    .replace(/[›]/g, '>')
    .replace(/['’ʼꜣꜢ]/g, 'ʾ')
    .replace(/[`‘ꜥꜤ]/g, 'ʿ')
    .toLowerCase()
    .replace(/j/g, 'y')
}

/**
 * A escrita quadrada de uma transliteração semítica; null quando há algo que não é transliteração (uma palavra em outra
 * língua). A letra final só no fim da sequência de consoantes da palavra: as siglas não a cortam («lntn<yhw>»), e a lacuna
 * também não («m(…)»).
 */
export function paraHebraico(translit: string): string | null {
  const t = [...sbl(translit)]
  if (t.join('').trim() === '' || t.some((ch) => !(ch in HEB) && !SIGLAS.has(ch))) return null
  const saida = t.map((ch) => HEB[ch] ?? ch)
  saida.forEach((ch, i) => {
    if (!(ch in FINAL)) return
    const resto: string[] = []
    for (const x of saida.slice(i + 1)) {
      if (/\s/.test(x)) break
      resto.push(x)
    }
    if (resto.some((x) => LETRAS_HE.has(x) || LACUNA.has(x)) || resto.join('').startsWith('...')) return
    saida[i] = FINAL[ch]!
  })
  return saida.join('')
}

const DE_HEB: Record<string, string> = Object.fromEntries([
  ...Object.entries(HEB).filter(([lat]) => lat !== 'ś').map(([lat, he]) => [he, lat]),
  ...Object.entries(FINAL).map(([n, f]) => [f, Object.entries(HEB).find(([, h]) => h === n)![0]]),
])

/** O texto tem letras hebraicas? */
export const temHebraico = (t: string): boolean => /[\u05D0-\u05EA]/.test(t)

/**
 * A escrita quadrada nas consoantes do SBL (a de iconodb/nomes/grafia.py `de_hebraico`): ש é š, salvo com o ponto de sin
 * (U+05C2, ś); os pontos das vogais e da cantilação saem; o resto (espaços, siglas) fica.
 */
export function deHebraico(he: string): string {
  const letras = [...he.normalize('NFD')]
  const saida: string[] = []
  letras.forEach((ch, i) => {
    if (ch === '\u05C2' && saida.length > 0 && saida[saida.length - 1] === 'š') {
      saida[saida.length - 1] = 'ś'
      return
    }
    if (/[\u0591-\u05C7]/.test(ch)) return // pontos (vogais, dagesh, shin/sin, cantilação)
    saida.push(DE_HEB[ch] ?? ch)
    void i
  })
  return saida.join('')
}

/** O que a pessoa digitou na transliteração: o hebraico vira transliteração; depois, a forma do SBL. */
export const paraTransliteracao = (t: string): string => sbl(temHebraico(t) ? deHebraico(t) : t)

/** As consoantes da transliteração (a forma de comparar nomes), com ś = š. */
export const chave = (t: string): string => sbl(t).replace(/[^a-zʾʿḥṭṣšśḫ]/g, '').replace(/ś/g, 'š')

// ---- a língua pelo número de Avigad e Sass 1997 (portada de iconodb/nomes/wss.py) ----

const FAIXAS: [number, number, string][] = [
  [1, 711, 'hebraico'], [712, 749, 'fenicio'], [750, 856, 'aramaico'], [857, 1005, 'amonita'], [1006, 1047, 'moabita'],
  [1048, 1057, 'edomita'], [1058, 1064, 'moabita ou edomita'], [1065, 1069, 'filisteu?'], [1070, 1070, 'hebraico-fenicio'],
  [1071, 1075, 'hebraico-aramaico'], [1076, 1076, 'hebraico-amonita'], [1077, 1080, 'hebraico ou moabita'],
  [1081, 1101, 'fenicio ou aramaico'], [1102, 1119, 'aramaico ou amonita'], [1120, 1189, 'indefinida'], [1190, 1194, 'pseudoescrita'],
  [1195, 1215, 'duvidoso ou falso'], [1216, 1217, 'atribuicao duvidosa'],
]

/** A categoria do corpus para o número; null fora do corpus ou sem número. */
export function linguaDoWss(numero: string): string | null {
  const n = Number.parseInt(numero.trim(), 10)
  if (!Number.isFinite(n) || String(n) !== numero.trim()) return null
  return FAIXAS.find(([de, ate]) => n >= de && n <= ate)?.[2] ?? null
}

const NOME_DA_LINGUA: Record<string, string> = { fenicio: 'fenício', egipcio: 'egípcio', acadio: 'acádio', 'atribuicao duvidosa': 'atribuição duvidosa' }
export const nomeDaLingua = (l: string): string =>
  l
    .split(/( ou |-)/)
    .map((x) => NOME_DA_LINGUA[x] ?? x)
    .join('')

/** A língua de agora e de onde vem: pelo número de Avigad e Sass, senão a escolhida. */
export function linguaDaInscricao(lingua: string, wss: string): { lingua: string; fonte: string } | null {
  const doWss = linguaDoWss(wss)
  if (doWss) return { lingua: doWss, fonte: `Avigad e Sass 1997, nº ${wss.trim()}` }
  return lingua ? { lingua, fonte: 'você' } : null
}

/** O que vale por uma língua no filtro da busca; o resto («pseudoescrita», «duvidoso ou falso») não é língua. */
const NO_FILTRO = new Set(['hebraico', 'fenicio', 'aramaico', 'amonita', 'moabita', 'edomita', 'filisteu', 'egipcio', 'acadio', 'luvita', 'grego', 'indefinida'])
const MESMA_LINGUA: Record<string, string> = { 'filisteu?': 'filisteu', indeterminada: 'indefinida' }
/** As línguas de um objeto para o filtro, como o pacote as conta (iconodb/filtros.py, `linguas`): «hebraico ou aramaico» são as duas. */
export const linguasDoFiltro = (lingua: string | undefined): string[] => [...new Set((lingua ?? '').split(/ ou |-/).map((x) => MESMA_LINGUA[x] ?? x))].filter((x) => NO_FILTRO.has(x))

// ---- o elemento teofórico proposto (a regra do pipeline, iconodb/nomes/teoforicos.py, sobre os elementos do glossário) ----

/** Um elemento do glossário: o verbete («-yhw»), a forma sem hífen («yhw»), a posição, e a divindade (verbete pai). */
export interface ElementoDoGlossario {
  id: string
  forma: string
  posicao: 'prefixo' | 'sufixo'
  divindade: { id: string; pt: string } | null
}

/**
 * Um elemento por nome, como o Onomasticon: divindade antes de parentesco; JHWH primeiro; entre divindades o sufixo; entre
 * parentesco o prefixo; a forma mais longa vence; o resto do nome tem ao menos uma letra.
 */
export function proporElemento(leitura: string, elementos: readonly ElementoDoGlossario[]): ElementoDoGlossario | null {
  const k = chave(leitura)
  const cabe = (e: ElementoDoGlossario) => {
    const f = chave(e.forma)
    return f.length > 0 && k.length > f.length && (e.posicao === 'sufixo' ? k.endsWith(f) : k.startsWith(f))
  }
  const candidatos = elementos.filter(cabe)
  const ordem = (e: ElementoDoGlossario) => [
    e.divindade ? 0 : 1,
    e.divindade && /^(jhwh|yhwh)$/i.test(e.divindade.pt) ? 0 : 1,
    e.divindade ? (e.posicao === 'sufixo' ? 0 : 1) : e.posicao === 'prefixo' ? 0 : 1,
    -chave(e.forma).length,
  ]
  candidatos.sort((a, b) => {
    const [x, y] = [ordem(a), ordem(b)]
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! - y[i]!
    return 0
  })
  return candidatos[0] ?? null
}
