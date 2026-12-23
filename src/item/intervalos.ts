/**
 * Os intervalos de peças citados no texto («437–441», «Abb. 80–82», «CAT95–98», «figs. 3.25–3.29»; passo 2 do plano geral,
 * aprovado em 23/12/2026): o intervalo é um link só, que abre a folha com todas as peças dele (`LinkDoIntervalo`), e não dois
 * links nas pontas. Aqui, o que é comum aos livros: o que um link de intervalo leva e como duas pontas viram um.
 */
import type { LinkNoTexto } from './trechos'

/** Uma peça de um intervalo: o objeto e o número com que o livro a cita («439», «CAT96», «3.27»). */
export interface PecaDoIntervalo {
  objeto: string
  rotulo: string
}

export interface IntervaloDePecas {
  /** O nome do intervalo na folha: «IPIAO II: 437–441», «YAV: CAT95–98». */
  titulo: string
  /** As peças que o trecho cita dentro do intervalo, na ordem do livro. */
  pecas: PecaDoIntervalo[]
  /** Só as pontas são conhecidas (a CSSL): a folha procura no banco as peças do meio (`pecasEntre`). */
  soAsPontas?: true
}

/** Os traços de um intervalo: o comum, o inseparável (U+2011), o curto e o de figura. */
export const TRACO_DE_INTERVALO = String.raw`[-–\u2010\u2011\u2012]`

/** O traço curto no lugar do hífen digitado ou impresso: «437-441» → «437–441» (decisão 39). */
export const comTracoCurto = (s: string) => s.replace(new RegExp(String.raw`\s*${TRACO_DE_INTERVALO}\s*`, 'g'), '–')

/** «441», «12a» → [441, 'a']; null se não for um número com letra. */
export function numeroELetra(s: string): [number, string] | null {
  const m = /^(\d+)([a-z]?)$/i.exec(s.trim())
  return m ? [Number(m[1]), m[2]!.toLowerCase()] : null
}

/** a ≤ b na ordem do livro: o número, depois a letra. */
export const ateEmOrdem = (a: readonly [number, string], b: readonly [number, string]) => a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])

/**
 * O número x está em [de, ate]? A ponta sem letra vale para todas as letras dela: «97–98» leva 97a, 97b e 98a.
 */
export const dentroDe = (x: readonly [number, string], de: readonly [number, string], ate: readonly [number, string]) =>
  (x[0] > de[0] || (x[0] === de[0] && (de[1] === '' || x[1] === '' || x[1] >= de[1]))) &&
  (x[0] < ate[0] || (x[0] === ate[0] && (ate[1] === '' || x[1] === '' || x[1] <= ate[1])))

/** O fim abreviado de um intervalo: «287–88» → 288; «1378–80» → 1380; o fim inteiro fica como está. */
export function fimPorExtenso(de: number, fim: string): number {
  const n = Number(fim)
  const inicio = String(de)
  if (n >= de || fim.length >= inicio.length) return n
  return Number(inicio.slice(0, inicio.length - fim.length) + fim)
}

/** Sem repetir o objeto (duas figuras da mesma peça contam uma vez), na ordem dada. */
export function semRepetir(pecas: readonly PecaDoIntervalo[]): PecaDoIntervalo[] {
  const vistas = new Set<string>()
  return pecas.filter((p) => !vistas.has(p.objeto) && vistas.add(p.objeto))
}

const ROTA_DO_OBJETO = '/item/'
/** O objeto de um link a uma peça; null para os outros destinos. */
export const objetoDoLink = (destino: string): string | null => (destino.startsWith(ROTA_DO_OBJETO) ? decodeURIComponent(destino.slice(ROTA_DO_OBJETO.length)) : null)

/** O link de um intervalo: abre a folha; o destino é a primeira peça (abrir noutra aba, copiar o endereço). */
export function linkDoIntervalo(inicio: number, fim: number, intervalo: IntervaloDePecas): LinkNoTexto {
  const quantas = intervalo.soAsPontas ? '' : ` (${intervalo.pecas.length} peças)`
  return { inicio, fim, destino: `${ROTA_DO_OBJETO}${encodeURIComponent(intervalo.pecas[0]!.objeto)}`, rotulo: `Ver as peças de ${intervalo.titulo}${quantas}`, intervalo }
}

/** Os links de `mais` que não cruzam nenhum de `links` nem um trecho ocupado (termo ou âncora), junto deles, na ordem do texto. */
export function semCruzar(links: readonly LinkNoTexto[], mais: readonly LinkNoTexto[], ocupados: readonly { inicio: number; fim: number }[] = []): LinkNoTexto[] {
  const tomados = [...ocupados, ...links]
  return [...links, ...mais.filter((l) => tomados.every((o) => l.fim <= o.inicio || l.inicio >= o.fim))].sort((a, b) => a.inicio - b.inicio)
}

const SO_O_TRACO = new RegExp(String.raw`^\s*${TRACO_DE_INTERVALO}\s*$`)

/** «CSSL Azor 6» e «6–8» → «CSSL Azor 6–8»; «Abrir BM00218, IPIAO II: 275» → «IPIAO II: 275–276». */
function tituloDasPontas(rotulo: string, trecho: string): string {
  const obra = rotulo.replace(/^Abrir [^,]+, /, '').replace(/\s*\d+[a-z]?$/i, '')
  const numeros = /\d.*$/su.exec(trecho)?.[0] ?? trecho
  return obra === '' || obra.startsWith('/') ? trecho : `${obra} ${numeros}`
}

/**
 * Os links de um texto cujas posições vêm prontas do banco (a CSSL, `cssl_remissao`), com as duas pontas de cada intervalo num
 * link só: duas peças, uma logo depois da outra, com só um traço no meio.
 */
export function juntarPontas(texto: string, links: readonly LinkNoTexto[]): LinkNoTexto[] {
  const ordem = [...links].sort((a, b) => a.inicio - b.inicio)
  const saida: LinkNoTexto[] = []
  for (let i = 0; i < ordem.length; i++) {
    const a = ordem[i]!
    const b = ordem[i + 1]
    const de = objetoDoLink(a.destino)
    const ate = b ? objetoDoLink(b.destino) : null
    if (b && de && ate && de !== ate && !a.intervalo && SO_O_TRACO.test(texto.slice(a.fim, b.inicio))) {
      const trecho = comTracoCurto(texto.slice(a.inicio, b.fim))
      const pecas = [
        { objeto: de, rotulo: texto.slice(a.inicio, a.fim) },
        { objeto: ate, rotulo: texto.slice(b.inicio, b.fim) },
      ]
      saida.push(linkDoIntervalo(a.inicio, b.fim, { titulo: tituloDasPontas(a.rotulo, trecho), pecas, soAsPontas: true }))
      i++
    } else saida.push(a)
  }
  return saida
}
