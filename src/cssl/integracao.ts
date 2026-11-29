/**
 * A CSSL integrada à página do objeto (auditoria e plano de 29/11/2026, fase 1): a CSSL é mais uma fonte da peça, como os
 * livros. Aqui ficam as regras puras que a página usa para pôr cada dado no lugar do seu tipo, com a sigla da fonte:
 * - a cabeça e a ficha comparam o valor do livro com o da CSSL (texto igual → uma linha; diferente → as duas, a do livro
 *   primeiro; decisão 1 do usuário);
 * - a descrição vira uma voz (os registros com o mesmo texto viram uma voz só);
 * - a bibliografia do registro vira linhas, cada uma com a obra e os links que já tinha.
 * Nada aqui muda dado: só se escolhe onde e como mostrar o que o pacote já traz.
 */
import type { LinkNoTexto } from '../item/trechos'
import type { Idioma } from '../item/Leitura'
import type { ObraCitadaCssl, RegistroCssl, TextoPt } from './consultas'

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
export type CampoDaFicha = 'objeto' | 'contexto' | 'datacao' | 'acervo'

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
 * As línguas dos originais na página (o botão «Mostrar o original…»): o alemão dos livros e as da CSSL que aparecem.
 * Devolve o rótulo do botão.
 */
export function rotuloDoOriginal(registros: readonly RegistroCssl[]): string {
  const linguas = new Set<string>(['de'])
  for (const r of registros) {
    if (r.iconografia) linguas.add(linguaDoCampo(r, 'iconografia'))
    if (r.objeto || r.contexto || r.datacao || r.acervo) linguas.add('en')
  }
  if (linguas.size === 1) return 'Mostrar o original alemão'
  const nomes: Record<string, string> = { de: 'alemão', en: 'inglês', fr: 'francês' }
  const lista = [...linguas].map((l) => nomes[l] ?? l)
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
        texto: parte,
        links: dentro,
        obraId: doLink ?? citada?.bibId ?? null,
        chicago: citada?.chicago ?? null,
        chicagoHtml: citada?.chicagoHtml ?? null,
        ligou: !!nota,
      })
    }
    for (const n of notas) {
      if (usadas.has(n)) continue
      usadas.add(n)
      acrescentar(r, { texto: n, links: [], obraId: null, chicago: null, chicagoHtml: null, ligou: true })
    }
  }
  return linhas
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
  return new Set(limpo.split(/[^\p{L}\p{N}]+/u).filter((p) => p && !VAZIAS.has(p)))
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
 * O acervo do campo 7 sem as citações (pedido do usuário, 29/11): o campo 7 do catálogo é «acervo e publicação», e as
 * citações dele já estão na Bibliografia. Tira cada citação do item (`bib_ref.raw`, como impressa) do texto e limpa a
 * pontuação que sobra. Sem citação achada, o texto fica como está; só citação, nada (null). `prefixo`: o que ficou é o
 * começo do texto (então os verbetes dentro dele continuam valendo).
 */
export function acervoSemCitacoes(texto: string, citacoes: readonly string[]): { texto: string; prefixo: boolean } | null {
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
