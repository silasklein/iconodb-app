/**
 * A CSSL integrada à página do objeto (auditoria e plano de 29/11/2026, fase 1): a CSSL é mais uma fonte da peça, como os
 * livros. Aqui ficam as regras puras que a página usa para pôr cada dado no lugar do seu tipo, com a sigla da fonte:
 * - a cabeça e a ficha comparam o valor do livro com o da CSSL (texto igual → uma linha; diferente → as duas, a do livro
 *   primeiro; decisão 1 do usuário);
 * - a descrição vira uma voz (os registros com o mesmo texto viram uma voz só);
 * - a bibliografia do registro vira linhas, cada uma com a obra e os links que já tinha.
 * Nada aqui muda dado: só se escolhe onde e como mostrar o que o pacote já traz.
 */
import { abreviarComLinks, abreviarReferencia } from '../leitura/abreviaturas'
import type { LinkNoTexto } from '../item/trechos'
import type { Idioma } from '../item/Leitura'
import type { ObraCitadaCssl, RegistroCssl, TextoPt } from './consultas'
import { primeiraFrase } from '../banco/consultas/base'
import { LINGUA_PADRAO, nomeDaLingua, normalizarLingua } from '../banco/linguas'

/** As vistas da CSSL em português (o campo `vista` das imagens). */
const NOME_DA_VISTA: Record<string, string> = {
  drawingBase: 'desenho da base',
  drawingSide: 'desenho lateral',
  drawingBack: 'desenho do dorso',
  drawingFront: 'desenho da frente',
  drawingRear: 'desenho da parte de trás',
  drawingObject: 'desenho do objeto',
  drawingModernImpression: 'desenho da impressão moderna',
  photoBase: 'foto da base',
  photoSide: 'foto lateral',
  photoBack: 'foto do dorso',
  photoFront: 'foto da frente',
  photoRear: 'foto da parte de trás',
  photoObject: 'foto do objeto',
  photoModernImpression: 'foto da impressão moderna',
  plate: 'prancha com escala',   // CSSL vol. VI: a prancha composta do livro, inteira
}

/** «desenho da base»; uma vista que a tabela não conhece aparece como vem («drawingTop»). */
export const nomeDaVista = (vista: string): string => NOME_DA_VISTA[vista] ?? vista

/** A imagem é da CSSL e traz o registro e a vista? (a imagem do livro e a do usuário não trazem) */
export function vistaDaImagemCssl(img: object): { identificador: string; vista: string } | null {
  const i = img as { id?: unknown; identificador?: unknown; vista?: unknown }
  if (typeof i.id !== 'string' || !i.id.startsWith('CSSL-')) return null
  if (typeof i.identificador !== 'string' || typeof i.vista !== 'string') return null
  return { identificador: i.identificador, vista: i.vista }
}

/** O texto comparável: espaços juntados, sem o ponto final, sem maiúsculas. Só para comparar; o que aparece é o texto inteiro. */
export const normalizar = (t: string): string =>
  t
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.;,:]+$/, '')
    .toLocaleLowerCase('pt-BR')

export const mesmoTexto = (a: string | null | undefined, b: string | null | undefined): boolean => !!a && !!b && normalizar(a) === normalizar(b)

/** Os campos da CSSL que a ficha mostra. */
export type CampoDaFicha = 'objeto' | 'material' | 'peso' | 'conservacao' | 'contexto' | 'datacao' | 'acervo'

/** O texto do campo como a página o mostra: o português quando há e a página está em português; senão o original. */
export function textoMostrado(r: RegistroCssl, campo: CampoDaFicha, idioma: Idioma): string | null {
  const original = r[campo]
  if (!original) return null
  const pt: TextoPt | undefined = r.pt[campo]
  return idioma === 'pt' && pt ? pt.texto : original
}

/** A língua do original de cada campo da CSSL: a descrição tem a sua; os outros campos são em inglês. */
export const linguaDoCampo = (r: RegistroCssl, campo: CampoDaFicha | 'iconografia'): string => (campo === 'iconografia' ? (r.lingua ?? 'de') : 'en')

/**
 * As línguas dos originais na página (o botão «Mostrar o original…»): as dos livros do objeto (`linguasDosLivros`: a
 * `passage.language` das leituras e a língua das obras dos itens; o francês da MAQ, o inglês da KATZ; sem nenhuma, o alemão)
 * e as da CSSL que aparecem. Devolve o rótulo do botão.
 */
export function rotuloDoOriginal(registros: readonly RegistroCssl[], linguasDosLivros: readonly string[] = []): string {
  const linguas = new Set<string>(linguasDosLivros.length > 0 ? linguasDosLivros.map(normalizarLingua) : [LINGUA_PADRAO])
  for (const r of registros) {
    if (r.iconografia) linguas.add(normalizarLingua(linguaDoCampo(r, 'iconografia')))
    if (r.objeto || r.contexto || r.datacao || r.acervo) linguas.add('en')
  }
  const lista = [...linguas].map(nomeDaLingua)
  if (lista.length === 1) return `Mostrar o original ${lista[0]}`
  return `Mostrar os originais (${lista.slice(0, -1).join(', ')} e ${lista.at(-1)})`
}

/** Uma voz da CSSL: um ou mais registros com a mesma descrição (decisão da auditoria, C-9). */
export interface VozCssl {
  registros: RegistroCssl[]
}

/** Os registros com descrição, juntados pelo texto (o original e o português iguais → uma voz). Na ordem dos registros. */
export function vozesDaCssl(registros: readonly RegistroCssl[]): VozCssl[] {
  const vozes: VozCssl[] = []
  const porTexto = new Map<string, VozCssl>()
  for (const r of registros) {
    if (!r.iconografia) continue
    const chave = `${r.iconografia}\u0000${r.pt.iconografia?.texto ?? ''}\u0000${r.lingua ?? ''}`
    const voz = porTexto.get(chave)
    if (voz) voz.registros.push(r)
    else {
      const nova = { registros: [r] }
      porTexto.set(chave, nova)
      vozes.push(nova)
    }
  }
  return vozes
}

/** Uma linha da bibliografia da CSSL: a citação como impressa, com os links que já tinha, e a obra do app, se há. */
export interface LinhaDaBibliografiaCssl {
  /** Os registros que citam assim (o mesmo texto em dois registros vira uma linha). */
  identificadores: string[]
  texto: string
  links: LinkNoTexto[]
  obraId: string | null
  chicago: string | null
  chicagoHtml: string | null
  /** A citação é uma das que ligaram a peça à CSSL (hoje «Citada em»). */
  ligou: boolean
}

/** As partes de «A; B (x; y); C.» separadas pelos «;» de fora dos parênteses, com onde cada uma começa (UTF-16). */
function partes(texto: string): { inicio: number; fim: number }[] {
  const saida: { inicio: number; fim: number }[] = []
  let nivel = 0
  let inicio = 0
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (c === '(' || c === '[') nivel++
    else if ((c === ')' || c === ']') && nivel > 0) nivel--
    else if (c === ';' && nivel === 0) {
      saida.push({ inicio, fim: i })
      inicio = i + 1
    }
  }
  saida.push({ inicio, fim: texto.length })
  return saida
    .map(({ inicio: a, fim: b }) => {
      // sem os espaços das pontas e sem o ponto final da lista
      while (a < b && /\s/.test(texto[a]!)) a++
      while (b > a && /\s/.test(texto[b - 1]!)) b--
      if (b === texto.length && b > a && texto[b - 1] === '.') b--
      return { inicio: a, fim: b }
    })
    .filter(({ inicio: a, fim: b }) => b > a)
}

const OBRA = /^\/obra\/(.+)$/

/**
 * A bibliografia de cada registro em linhas: cada citação («Autora 2008: 194–195, No. 23») com os links que caem dentro
 * dela (deslocados), a obra (o link `/obra/…` que já estava ali, senão a obra citada cuja citação curta abre a linha) e a
 * forma Chicago. As notas das ligações («Citada em») que estão na bibliografia marcam a linha; as que não estão viram linha
 * própria, para nada se perder. Linhas de texto igual em registros diferentes juntam-se. Usa sempre o ORIGINAL da
 * bibliografia (a CSSL não a traduz).
 */
export function linhasDaBibliografia(registros: readonly RegistroCssl[]): LinhaDaBibliografiaCssl[] {
  const linhas: LinhaDaBibliografiaCssl[] = []
  const porTexto = new Map<string, LinhaDaBibliografiaCssl>()
  const acrescentar = (r: RegistroCssl, l: Omit<LinhaDaBibliografiaCssl, 'identificadores'>) => {
    const chave = normalizar(l.texto)
    const ja = porTexto.get(chave)
    if (ja) {
      if (!ja.identificadores.includes(r.identificador)) ja.identificadores.push(r.identificador)
      ja.ligou ||= l.ligou
      return
    }
    const nova = { identificadores: [r.identificador], ...l }
    porTexto.set(chave, nova)
    linhas.push(nova)
  }
  for (const r of registros) {
    const notas = r.ligacoes.flatMap((g) => g.notas)
    const usadas = new Set<string>()
    const texto = r.bibliografia ?? ''
    const links = r.links.bibliografia?.original ?? []
    for (const { inicio, fim } of partes(texto)) {
      const parte = texto.slice(inicio, fim)
      const dentro = links.filter((l) => l.inicio >= inicio && l.fim <= fim).map((l) => ({ ...l, inicio: l.inicio - inicio, fim: l.fim - inicio }))
      const doLink = dentro.map((l) => OBRA.exec(l.destino)?.[1]).find(Boolean) ?? null
      const citada = obraDaParte(parte, r.obras ?? [], doLink)
      const nota = notas.find((n) => mesmoTexto(n, parte))
      if (nota) usadas.add(nota)
      acrescentar(r, {
        ...abreviarComLinks(parte, dentro),
        obraId: doLink ?? citada?.bibId ?? null,
        chicago: citada?.chicago ?? null,
        chicagoHtml: citada?.chicagoHtml ?? null,
        ligou: !!nota,
      })
    }
    for (const n of notas) {
      if (usadas.has(n)) continue
      usadas.add(n)
      acrescentar(r, { texto: abreviarReferencia(n), links: [], obraId: null, chicago: null, chicagoHtml: null, ligou: true })
    }
  }
  return linhas
}

/**
 * As obras citadas só nos textos dos registros («Baines 1985», na descrição), sem as que já estão na bibliografia da peça
 * (`jaListadas`), uma vez cada (pedido do usuário, 23/12/2026, 22:28).
 */
export function obrasSoNosTextos(registros: readonly RegistroCssl[], jaListadas: ReadonlySet<string>): ObraCitadaCssl[] {
  const naBibliografia = new Set([...jaListadas, ...registros.flatMap((r) => (r.obras ?? []).map((o) => o.bibId))])
  const obras = new Map<string, ObraCitadaCssl>()
  for (const o of registros.flatMap((r) => r.obrasNoTexto ?? [])) if (!naBibliografia.has(o.bibId) && !obras.has(o.bibId)) obras.set(o.bibId, o)
  return [...obras.values()]
}

/** A obra citada da linha: a do link, ou a de citação curta que abre a linha (a mais longa, «Autor 1995» antes de «Autor 1995a»). */
function obraDaParte(parte: string, obras: readonly ObraCitadaCssl[], doLink: string | null): ObraCitadaCssl | null {
  if (doLink) return obras.find((o) => o.bibId === doLink) ?? null
  const candidatas = obras.filter(
    (o) => o.curta && (parte === o.curta || parte.startsWith(`${o.curta}:`) || parte.startsWith(`${o.curta},`) || parte.startsWith(`${o.curta} `)),
  )
  return candidatas.sort((a, b) => b.curta.length - a.curta.length)[0] ?? null
}

/** «CSSL» com um registro; «CSSL Prova 7» quando a peça tem mais de um (a marca diz de qual). */
export const marcaDoRegistro = (r: Pick<RegistroCssl, 'identificador'>, total: number): string => (total > 1 ? `CSSL ${r.identificador}` : 'CSSL')

/** As palavras que não contam na comparação de conteúdo (artigos, preposições, conjunções). */
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'nos', 'nas', 'com', 'um', 'uma', 'ou', 'the', 'of', 'and', 'in', 'with', 'or', 'und', 'der', 'die', 'das', 'mit', 'oder', 'im'])

/** As palavras de conteúdo de um texto: sem acento, sem maiúsculas, sem pontuação, sem as palavras vazias. */
export function palavras(t: string): Set<string> {
  const limpo = t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ªº]/g, '')
    .toLocaleLowerCase('pt-BR')
  return new Set(
    limpo
      .split(/[^\p{L}\p{N}]+/u)
      .filter((p) => p && !VAZIAS.has(p))
      .map((p) => palavraComparavel(p)),
  )
}

/**
 * O valor `a` cabe inteiro no `b`? (toda palavra de conteúdo de `a` está em `b`). É a regra do usuário (29/11) para mesclar:
 * «Período persa (séc. 6–4 aEC)» cabe em «Período persa (final do séc. 6–final do séc. 4 aEC)», e «Escaravelho. Jaspe» em
 * «Escaravelho, tipo … Material: jaspe; …»; aí fica só o mais diferenciado. «BM IIB Antigo (1ª metade do séc. 17 aEC)» não
 * cabe em «BM II (meados do séc. 19–…)»: os dois ficam.
 */
export function cabeEm(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const pa = palavras(a)
  if (pa.size === 0) return false
  const pb = palavras(b)
  for (const p of pa) if (!pb.has(p)) return false
  return true
}

/**
 * O mesmo para as datas, com mais um cuidado (26/12/2026: a marca diz de quem é o dado): «séc. 4 aEC» está, palavra por palavra, em «Período
 * persa (final do séc. 6–final do séc. 4 aEC)», mas não é a mesma data. A que tem números só cabe na que não traz outros.
 */
export function dataCabeEm(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!cabeEm(a, b)) return false
  const numeros = (t: string) => new Set(t.match(/\d+/g) ?? [])
  const [na, nb] = [numeros(a!), numeros(b!)]
  return na.size === 0 || [...nb].every((n) => na.has(n))
}

/**
 * O acervo do campo 7 sem as citações (pedido do usuário, 29/11): o campo 7 do catálogo é «acervo e publicação», e as
 * citações dele já estão na Bibliografia. Tira cada citação do item (`bib_ref.raw`, como impressa) do texto e limpa a
 * pontuação que sobra. Sem citação achada, o texto fica como está; só citação, nada (null). `prefixo`: o que ficou é o
 * começo do texto (então os verbetes dentro dele continuam valendo). O campo que é só a bibliografia («Bibl. AUTOR 1998, p. 37»,
 * nas fichas do catálogo simplificado da Muller) não tem acervo: a peça mostrava «Acervo: Bibl» (1/1/2027). Onde o acervo vem antes dela, numa linha, fica só ele.
 */
export function acervoSemCitacoes(texto: string, citacoes: readonly string[]): { texto: string; prefixo: boolean } | null {
  const so = /(?:^|\n)[\s=—-]*Bibl\.\s/u.exec(texto)
  if (so) {
    const acervo = texto.slice(0, so.index).trim()
    return acervo ? { texto: acervo, prefixo: true } : null
  }
  const trechos: [number, number][] = []
  for (const c of citacoes) {
    const bruto = c.trim()
    if (!bruto) continue
    const i = texto.indexOf(bruto)
    if (i >= 0) trechos.push([i, i + bruto.length])
  }
  if (trechos.length === 0) return { texto, prefixo: true }
  trechos.sort((x, y) => x[0] - y[0])
  let resto = ''
  let fim = 0
  for (const [i, j] of trechos) {
    if (i >= fim) resto += texto.slice(fim, i)
    fim = Math.max(fim, j)
  }
  resto += texto.slice(fim)
  const limpo = resto
    .replace(/\s*[;,]\s*(?=[;,.]|$)/g, '')
    .replace(/\.(\s*\.)+/g, '.')
    .replace(/^[\s;,.]+|[\s;,]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (!limpo || /^[.;,\s]*$/.test(limpo)) return null
  const prefixo = texto.startsWith(limpo.replace(/\.$/, ''))
  return { texto: limpo, prefixo }
}

/**
 * Os termos de contexto que a CSSL deixa em inglês (regra de 27/11: designações como impressas) e os livros escrevem em
 * português ou alemão: para comparar, valem como a mesma palavra («Tomb J 9» e «Túmulo J 9»; pedido do usuário, 29/11). Também
 * «cozida» = «queimada» e os nomes de cidade do acervo. Só para comparar: o texto mostrado não muda.
 */
const SINONIMOS: Record<string, string> = {
  tomb: 'tumulo',
  grab: 'tumulo',
  cemetery: 'cemiterio',
  friedhof: 'cemiterio',
  necropole: 'cemiterio',
  necropolis: 'cemiterio',
  nekropole: 'cemiterio',
  area: 'area',
  areal: 'area',
  // o material: o livro diz «esteatita cozida», a CSSL «esteatita (queimada)» (pedido do usuário, 29/11)
  queimada: 'cozida',
  queimado: 'cozido',
  // as cidades do acervo: o livro as escreve como impressas (London, Amman), a tradução da CSSL em português (29/11)
  london: 'londres',
  amman: 'ama',
  istanbul: 'istambul',
  wien: 'viena',
  vienna: 'viena',
  basel: 'basileia',
  philadelphia: 'filadelfia',
  berlin: 'berlim',
}

/** A palavra comparável: o sinônimo da tabela, quando há. */
export const palavraComparavel = (p: string): string => SINONIMOS[p] ?? p

/** Um trecho do texto, em UTF-16. */
export interface Trecho {
  inicio: number
  fim: number
}

/**
 * As frases de um texto (UTF-16): termina numa frase o ponto ou o ponto e vírgula seguido de espaço e de maiúscula ou de
 * algarismo circulado («… mar Morto. Túmulo J 9.»). «séc. 17», «No. 406» e «T. es-Sulṭān» não quebram (depois vem minúscula
 * ou algarismo).
 */
export function frases(t: string): Trecho[] {
  const saida: Trecho[] = []
  const quebra = /[.;](\s+)(?=[\p{Lu}①-⑳])/gu
  let inicio = 0
  for (let m = quebra.exec(t); m; m = quebra.exec(t)) {
    saida.push({ inicio, fim: m.index + 1 })
    inicio = m.index + 1 + m[1]!.length
  }
  if (inicio < t.length) saida.push({ inicio, fim: t.length })
  return saida.filter((f) => t.slice(f.inicio, f.fim).trim())
}

/** A frase diz algo por si (duas palavras de conteúdo ou mais, uma delas com três letras): «Túmulo J 9.» sim; «Escaravelho.» não. */
function fraseQueConta(t: string): boolean {
  const ps = [...palavras(t)]
  return ps.length >= 2 && ps.some((p) => /\p{L}{3,}/u.test(p))
}

/**
 * As frases de `a` que cabem inteiras numa frase de `b` (a mesclagem por frase, pedido do usuário, 29/11): em «Jericó, …,
 * mar Morto. Túmulo J 9.» e «Tomb J 9 (BM III, …), objeto nº 40. …», a frase «Túmulo J 9.» já está na outra. Só frases que
 * dizem algo por si contam.
 */
export function frasesRepetidas(a: string, b: string, cabe: typeof cabeEm = cabeEm): Trecho[] {
  const deB = frases(b).map((f) => b.slice(f.inicio, f.fim))
  return frases(a).filter((f) => {
    const frase = a.slice(f.inicio, f.fim)
    return fraseQueConta(frase) && deB.some((x) => cabe(frase, x))
  })
}

/** Posições em code points → UTF-16 (e de volta), para recortar termos (code points) e links (UTF-16) juntos. */
function indiceUtf16(t: string): number[] {
  const idx: number[] = []
  let u = 0
  for (const c of t) {
    idx.push(u)
    u += c.length
  }
  idx.push(u)
  return idx
}

/**
 * O texto sem os trechos `fora`, com os termos (code points) e os links (UTF-16) que ficam inteiros num pedaço que fica,
 * nas posições novas. Os que cortam um trecho tirado saem.
 */
export function recortar<T extends { inicio: number; fim: number }, L extends { inicio: number; fim: number }>(
  texto: string,
  fora: readonly Trecho[],
  termos: readonly T[] = [],
  links: readonly L[] = [],
): { texto: string; termos: T[]; links: L[] } {
  const tirar = [...fora].sort((a, b) => a.inicio - b.inicio)
  const ficam: Trecho[] = []
  let p = 0
  for (const f of tirar) {
    if (f.inicio > p) ficam.push({ inicio: p, fim: f.inicio })
    p = Math.max(p, f.fim)
  }
  if (p < texto.length) ficam.push({ inicio: p, fim: texto.length })
  // o novo deslocamento de cada pedaço que fica
  const pedacos = ficam.map((f, i) => ({ ...f, novo: ficam.slice(0, i).reduce((n, x) => n + (x.fim - x.inicio), 0) }))
  const mover = (inicio: number, fim: number): [number, number] | null => {
    const pd = pedacos.find((x) => inicio >= x.inicio && fim <= x.fim)
    return pd ? [inicio - pd.inicio + pd.novo, fim - pd.inicio + pd.novo] : null
  }
  const novoTexto = ficam.map((f) => texto.slice(f.inicio, f.fim)).join('')
  const u = indiceUtf16(texto)
  const cpDe = new Map(indiceUtf16(novoTexto).map((x, i) => [x, i]))
  const novosTermos = termos.flatMap((t) => {
    const m = mover(u[t.inicio]!, u[t.fim]!)
    if (!m) return []
    const [a, b] = [cpDe.get(m[0]), cpDe.get(m[1])]
    return a === undefined || b === undefined ? [] : [{ ...t, inicio: a, fim: b }]
  })
  const novosLinks = links.flatMap((l) => {
    const m = mover(l.inicio, l.fim)
    return m ? [{ ...l, inicio: m[0], fim: m[1] }] : []
  })
  // o espaço do começo sai, e as posições recuam junto (o do fim não muda posição nenhuma)
  const lead = novoTexto.length - novoTexto.trimStart().length
  const leadCp = [...novoTexto.slice(0, lead)].length
  return {
    texto: novoTexto.trim(),
    termos: novosTermos.filter((t) => t.inicio >= leadCp).map((t) => ({ ...t, inicio: t.inicio - leadCp, fim: t.fim - leadCp })),
    links: novosLinks.filter((l) => l.inicio >= lead).map((l) => ({ ...l, inicio: l.inicio - lead, fim: l.fim - lead })),
  }
}

/** O que a CSSL diz que a peça é («Escaraboide»), para o título de quem só está nela e nos artigos do usuário. */
export function tipoDaCssl(registros: readonly RegistroCssl[]): string | null {
  const r = registros[0]
  return r ? primeiraFrase(r.pt.objeto?.texto ?? r.objeto) : null
}
