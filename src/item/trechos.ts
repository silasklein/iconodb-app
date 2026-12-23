import type { Ancora, Leitura, Modalidade, Nivel, Termo } from '../banco/tipos'
import { marcaEFrase } from '../banco/marcas'
import { juntarPontas, type IntervaloDePecas } from './intervalos'
import { mapaDeCodepoints, paraUtf16 } from './offsets'

/** Um link achado no texto na hora de desenhar (citação → obra, número → item). Posições em UTF-16. */
export interface LinkNoTexto {
  inicio: number
  fim: number
  destino: string
  /** Nome acessível do link (o texto visível é só "58" ou "Autor 1999"). */
  rotulo: string
  /** O intervalo de peças («437–441»): o link abre a folha delas; `destino` é a primeira. */
  intervalo?: IntervaloDePecas
  /** A peça é de outro livro («Muller 2002, nº 178»): o link não vai em negrito, como as menções do próprio livro. */
  deFora?: true
}

export type ParteDaAncora = { tipo: 'texto'; texto: string } | { tipo: 'termo'; texto: string; glId: string }

export type Peca = { /** Dentro da citação da hipótese aberta (`Entrada.frase`). */ acesa?: true } & PecaDoTexto
type PecaDoTexto =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'termo'; texto: string; glId: string }
  | { tipo: 'link'; texto: string; destino: string; rotulo: string; intervalo?: IntervaloDePecas }
  | {
      tipo: 'ancora'
      /** As hipóteses do trecho, na ordem do texto (cada uma uma vez). */
      hipoteses: string[]
      /** O nível e a certeza da primeira. */
      nivel: Nivel | null
      modalidade: Modalidade | null
      /** Cada hipótese do trecho com o nível e a certeza dela, na ordem de `hipoteses` (a prévia lista todas; decisão 116, a9). */
      itens: ItemDaAncora[]
      partes: ParteDaAncora[]
    }

/** Uma hipótese de um trecho marcado. */
export interface ItemDaAncora {
  hipoteseId: string
  nivel: Nivel | null
  modalidade: Modalidade | null
}

/** A peça de um trecho de hipótese. */
export type PecaDeAncora = Extract<Peca, { tipo: 'ancora' }>

/** Onde a montagem das peças está: a chave da última peça e a da última parte da âncora (para juntar pedaços iguais). */
export interface MontagemDasPecas {
  chave: string
  parte: string
}

/** Um trecho marcado: a união das citações que se cruzam ou se tocam, [a, b), com elas na ordem do texto. */
export interface UniaoDeAncoras<S> {
  a: number
  b: number
  membros: S[]
}

/**
 * As citações que se cruzam ou se tocam (uma começa onde a outra acaba, ou antes) formam um trecho só, a união delas
 * (decisão 116, a9): no texto, uma marca só, sem pedaços. `faixas` já em ordem (do começo; no empate, a ordem de chegada).
 */
export function unirAncoras<S extends { a: number; b: number }>(faixas: readonly S[]): UniaoDeAncoras<S>[] {
  const unioes: UniaoDeAncoras<S>[] = []
  for (const f of faixas) {
    const ultima = unioes[unioes.length - 1]
    if (ultima && f.a <= ultima.b) {
      ultima.b = Math.max(ultima.b, f.b)
      ultima.membros.push(f)
    } else unioes.push({ a: f.a, b: f.b, membros: [f] })
  }
  return unioes
}

/**
 * Um pedaço do texto dentro de um trecho marcado entra numa peça de âncora: na última, se ela é do mesmo trecho (a mesma
 * chave), senão numa nova, com as hipóteses do trecho (na ordem do texto, cada uma uma vez) e o nível e a certeza da
 * primeira; dentro dela, o pedaço de um termo é parte marcada (`termo`) e o resto, texto, cada um junto do anterior igual.
 * Usado por `montarTrechos` e pela página do § (`pecasDoParagrafo`, src/telas/textoDoParagrafo.ts), que passa `nova` para
 * a peça dela, com o texto inteiro. `naAncora`: as citações do trecho (`unirAncoras`), na ordem; `estado` é atualizado.
 * Devolve a peça em que o pedaço entrou.
 */
export function juntarNaAncora<A extends PecaDeAncora = PecaDeAncora>(
  pecas: (A | { tipo: string })[],
  estado: MontagemDasPecas,
  naAncora: readonly { i: number; dado: Ancora }[],
  termo: { i: number; dado: { glId: string } } | undefined,
  pedaco: string,
  nova: (base: PecaDeAncora) => A = (base) => base as A,
): A {
  const chave = `a:${naAncora.map((s) => s.i).join(',')}`
  let peca = pecas[pecas.length - 1] as A | undefined
  if (chave !== estado.chave || peca?.tipo !== 'ancora') {
    const itens: ItemDaAncora[] = []
    for (const { dado } of naAncora) {
      if (!itens.some((x) => x.hipoteseId === dado.hipoteseId)) itens.push({ hipoteseId: dado.hipoteseId, nivel: dado.nivel, modalidade: dado.modalidade })
    }
    const primeira = itens[0]!
    peca = nova({ tipo: 'ancora', hipoteses: itens.map((x) => x.hipoteseId), nivel: primeira.nivel, modalidade: primeira.modalidade, itens, partes: [] })
    pecas.push(peca)
    estado.parte = ''
  }
  const chaveDaParte = termo ? `t:${termo.i}` : 'x'
  const ultima = peca.partes[peca.partes.length - 1]
  if (ultima && chaveDaParte === estado.parte) ultima.texto += pedaco
  else peca.partes.push(termo ? { tipo: 'termo', texto: pedaco, glId: termo.dado.glId } : { tipo: 'texto', texto: pedaco })
  estado.parte = chaveDaParte
  estado.chave = chave
  return peca
}

interface Entrada {
  /** Em code points, como no banco. */
  termos?: readonly Termo[]
  /** Em code points, como no banco. */
  ancoras?: readonly Ancora[]
  /** Já em UTF-16 (achados no próprio texto). */
  links?: readonly LinkNoTexto[]
  /** A citação inteira da hipótese aberta (code points): as peças dentro dela vêm com `acesa` (plano 5, 23/12/2026). */
  frase?: { inicio: number; fim: number } | null
}

interface Span<T> {
  a: number
  b: number
  i: number
  dado: T
}

/**
 * Corta o texto em peças para desenhar. A ordem de desenho, quando os trechos se cruzam:
 *
 * 1. **Âncora por fora** (sublinhado pontilhado; abre a hipótese). Citações que se cruzam ou
 *    se tocam formam um trecho só, a união delas (decisão 116, a9): uma peça, com todas as
 *    hipóteses, da que começa antes para a que começa depois (`unirAncoras`).
 * 2. **Termo por dentro**: dentro da âncora o termo é só marcado (`partes`), não é um link à
 *    parte, porque não se aninha um elemento interativo em outro; o verbete se abre pelo painel
 *    da hipótese. A parte de um termo que sai da âncora é um link de termo normal.
 * 3. **Links do texto** (citação, número) nunca se cruzam com termos e âncoras (quem os acha
 *    já os evita); se algum cair numa âncora, fica como texto.
 *
 * As posições de termos e âncoras chegam em code points e são convertidas uma vez só, por um
 * mapa do texto inteiro. Trechos vazios ou invertidos somem; os que passam do fim são cortados.
 * As peças, juntas, sempre recompõem o texto, e nenhuma é vazia.
 */
export function montarTrechos(texto: string, { termos = [], ancoras = [], links = [], frase = null }: Entrada): Peca[] {
  const mapa = mapaDeCodepoints(texto)
  const doBanco = <T extends { inicio: number; fim: number }>(lista: readonly T[]): Span<T>[] =>
    lista
      .map((d, i) => ({ a: paraUtf16(mapa, d.inicio), b: paraUtf16(mapa, d.fim), i, dado: d }))
      .filter((s): s is Span<T> => s.a !== null && s.b !== null && s.a < s.b)
  const uAncoras = unirAncoras(doBanco(ancoras).sort((x, y) => x.a - y.a || x.i - y.i))
  const sTermos = doBanco(termos).sort((x, y) => x.a - y.a || x.i - y.i)
  // as duas pontas de um intervalo de peças («Nr. 275–276», a CSSL) são um link só
  const sLinks = juntarPontas(texto, links)
    .map((d, i) => ({ a: Math.max(0, d.inicio), b: Math.min(texto.length, d.fim), i, dado: d }))
    .filter((s) => Number.isFinite(s.a) && Number.isFinite(s.b) && s.a < s.b)
    .sort((x, y) => x.a - y.a || x.i - y.i)

  const [sFrase] = frase ? doBanco([frase]) : []

  const cortes = new Set<number>([0, texto.length])
  for (const s of [...uAncoras, ...sTermos, ...sLinks, ...(sFrase ? [sFrase] : [])]) {
    cortes.add(s.a)
    cortes.add(s.b)
  }
  const pontos = [...cortes].sort((x, y) => x - y)

  const pecas: Peca[] = []
  const estado: MontagemDasPecas = { chave: '', parte: '' }
  for (let k = 0; k + 1 < pontos.length; k++) {
    const x = pontos[k]!
    const y = pontos[k + 1]!
    const pedaco = texto.slice(x, y)
    const cobre = (s: { a: number; b: number }) => s.a <= x && s.b >= y
    const uniao = uAncoras.find(cobre)
    const termo = sTermos.find(cobre)

    const acesa = sFrase !== undefined && cobre(sFrase)

    // o link de uma peça ou de uma obra não some dentro de uma frase inteira marcada: a marca se parte em volta dele
    if (uniao && !(sLinks.some(cobre) && uniao.membros.every((m) => marcaEFrase(m.dado)))) {
      const peca = juntarNaAncora(pecas, estado, uniao.membros, termo, pedaco)
      if (acesa) (peca as Peca).acesa = true
      continue
    }

    const link = termo ? undefined : sLinks.find(cobre)
    const chave = `${termo ? `t:${termo.i}` : link ? `l:${link.i}` : 'x'}${acesa ? '|f' : ''}`
    const marca = acesa ? { acesa: true as const } : {}
    const ultima = pecas[pecas.length - 1]
    if (ultima && ultima.tipo !== 'ancora' && chave === estado.chave) ultima.texto += pedaco
    else if (termo) pecas.push({ tipo: 'termo', texto: pedaco, glId: termo.dado.glId, ...marca })
    else if (link) pecas.push({ tipo: 'link', texto: pedaco, destino: link.dado.destino, rotulo: link.dado.rotulo, ...(link.dado.intervalo ? { intervalo: link.dado.intervalo } : {}), ...marca })
    else pecas.push({ tipo: 'texto', texto: pedaco, ...marca })
    estado.chave = chave
  }
  return pecas
}

/** Identifica um termo inteiro no texto guardado (UTF-16): `inicio:fim:glId`. */
export const chaveDoTermo = (inicio: number, fim: number, glId: string): string => `${inicio}:${fim}:${glId}`

/**
 * Os termos do texto, cada um como `chaveDoTermo` (em UTF-16). Uma peça de termo só é "inteira" (e só então pode mostrar
 * outra forma no lugar do texto) se começa e termina nas bordas de um termo: um termo cortado por uma âncora ou por um
 * link vira duas peças, e nenhuma delas é o termo.
 */
export function chavesDosTermos(texto: string, termos: readonly Termo[]): Set<string> {
  const mapa = mapaDeCodepoints(texto)
  const chaves = new Set<string>()
  for (const t of termos) {
    const a = paraUtf16(mapa, t.inicio)
    const b = paraUtf16(mapa, t.fim)
    if (a !== null && b !== null && a < b) chaves.add(chaveDoTermo(a, b, t.glId))
  }
  return chaves
}

/**
 * A forma em uso de um termo no lugar do texto guardado dele, no texto corrido: mantém a maiúscula do começo se o
 * texto guardado a tem ("Selo de teste" no começo da frase vira "Selo de prova", não "selo de prova").
 */
export function formaNoTexto(guardado: string, forma: string): string {
  const [g] = guardado
  const [f] = forma
  if (g === undefined || f === undefined) return forma
  const maiuscula = g !== g.toLocaleLowerCase('pt') && g === g.toLocaleUpperCase('pt')
  const minuscula = f !== f.toLocaleUpperCase('pt') && f === f.toLocaleLowerCase('pt')
  return maiuscula && minuscula ? f.toLocaleUpperCase('pt') + forma.slice(f.length) : forma
}

export interface VerbeteDoTrecho {
  glId: string
  /** O texto marcado (a primeira vez que o verbete aparece no trecho). */
  texto: string
}

/**
 * Os verbetes marcados dentro do trecho (âncora) de uma hipótese, um por glId, na ordem do
 * texto: o painel da hipótese oferece um link a cada um. Sem termo marcado dentro, vale o
 * glId da própria âncora. Hipótese sem âncora: lista vazia.
 */
export function verbetesDaAncora(leituras: readonly Pick<Leitura, 'texto' | 'termos' | 'ancoras'>[], hipoteseId: string): VerbeteDoTrecho[] {
  const vistos = new Map<string, string>()
  for (const l of leituras) {
    if (l.texto === null) continue
    for (const a of l.ancoras) {
      if (a.hipoteseId !== hipoteseId) continue
      const pecas = montarTrechos(l.texto, { termos: l.termos, ancoras: [a] })
      let algum = false
      for (const p of pecas) {
        if (p.tipo !== 'ancora') continue
        for (const parte of p.partes) {
          if (parte.tipo !== 'termo') continue
          algum = true
          if (!vistos.has(parte.glId)) vistos.set(parte.glId, parte.texto)
        }
      }
      if (!algum && a.glId && !vistos.has(a.glId)) {
        const texto = pecas.filter((p) => p.tipo === 'ancora').map((p) => (p.tipo === 'ancora' ? p.partes.map((x) => x.texto).join('') : '')).join('')
        if (texto) vistos.set(a.glId, texto)
      }
    }
  }
  return [...vistos].map(([glId, texto]) => ({ glId, texto }))
}
