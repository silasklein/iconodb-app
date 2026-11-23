/**
 * Os links do texto da seção do livro em capítulos (a Nunn; Tarefa 23 da Nunn, tela 1), achados na hora de desenhar, como
 * os da página do § e da leitura do IPIAO. Só ligam as peças que a seção cita (`passage_item 'mentions'`: o processamento
 * grava só a menção em negrito, a do próprio livro; «Tf.» de outro livro não tem menção e fica texto):
 * - «Tf. 9,1» pelo apelido de prancha da peça; na faixa «Tf. 9,1–2», o começo e o número do fim, cada um à sua peça;
 * - «Nr. 12» (e a lista «Nr. 12, 13a») ao selo do catálogo G de número e letra iguais;
 * - os outros apelidos como impressos («AI/Nr. 907»);
 * - «Abb. 1» à figura de introdução (série vazia), pela regra das figuras do § (`linksDasFiguras`);
 * - a remissão a outro livro (`passage_ref`, com rota), como impressa («Autorin 2021, 6»), ao § ou ao passo de destino.
 * E as medidas da entrada (campo 6): a escala da prancha que o processamento junta a elas sai à parte. Posições em UTF-16.
 */
import type { ReferenciaDaSecao } from '../banco/tipos'
import type { LinkNoTexto } from '../item/trechos'
import { linksDasFiguras } from '../telas/textoDoParagrafo'

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const TF = /(?<![\p{L}\p{N}/])Tf\.\s*(\d+),\s*(\d+)([a-z]?)(?:(\s*[-–]\s*)(\d+)([a-z]?))?(?![\p{L}\p{Nd},])/gu
const NR = /(?<![\p{L}\p{N}/])Nr\.\s*(\d+)([a-z]?)(?![\p{L}\p{Nd}])/gu
const MAIS_UM = /^(\s*,\s*)(\d+)([a-z]?)(?![\p{L}\p{Nd},])/u

/** A rota da peça (o objeto dela). */
const rotaDaPeca = (r: ReferenciaDaSecao) => `/item/${encodeURIComponent(r.objeto)}`

/** Uma remissão da seção a outro livro: a citação como impressa e a rota do destino (null: o pacote não tem o destino). */
export interface RemissaoNoTexto {
  bruto: string
  rota: string | null
}

export function linksDaSecao(texto: string, referencias: readonly ReferenciaDaSecao[], remissoes: readonly RemissaoNoTexto[] = []): LinkNoTexto[] {
  if (texto === '') return []
  const links: LinkNoTexto[] = []
  const link = (inicio: number, fim: number, destino: string) => links.push({ inicio, fim, destino, rotulo: texto.slice(inicio, fim) })
  const peloApelido = (apelido: string) => referencias.find((r) => r.apelidos.includes(apelido))

  for (const m of texto.matchAll(TF)) {
    const [inteiro, prancha, figura, letra, sep, fim, letraDoFim] = m
    const comeco = peloApelido(`Tf. ${prancha},${figura}${letra}`)
    const corpoDoComeco = inteiro.length - (sep !== undefined ? sep.length + fim!.length + (letraDoFim ?? '').length : 0)
    if (comeco) link(m.index, m.index + corpoDoComeco, rotaDaPeca(comeco))
    if (sep !== undefined) {
      const doFim = peloApelido(`Tf. ${prancha},${fim}${letraDoFim}`)
      const inicio = m.index + corpoDoComeco + sep.length
      if (doFim) link(inicio, m.index + inteiro.length, rotaDaPeca(doFim))
    }
  }

  const doCatalogo = (numero: string, letra: string) => referencias.find((r) => r.serie === 'G' && r.numero === Number(numero) && r.sufixo === letra)
  for (const m of texto.matchAll(NR)) {
    const alvo = doCatalogo(m[1]!, m[2]!)
    if (alvo) link(m.index, m.index + m[0].length, rotaDaPeca(alvo))
    // a lista «Nr. 12, 13a»: cada número seguinte, à sua peça
    let pos = m.index + m[0].length
    for (let mais = MAIS_UM.exec(texto.slice(pos)); mais; mais = MAIS_UM.exec(texto.slice(pos))) {
      const peca = doCatalogo(mais[2]!, mais[3]!)
      const inicio = pos + mais[1]!.length
      if (peca) link(inicio, pos + mais[0].length, rotaDaPeca(peca))
      pos += mais[0].length
    }
  }

  // os outros apelidos («AI/Nr. 907», «Gl. 12»), como impressos
  for (const r of referencias)
    for (const apelido of r.apelidos) {
      if (apelido.startsWith('Tf.')) continue
      const re = new RegExp(`(?<![\\p{L}\\p{N}/])${escapar(apelido)}(?![\\p{L}\\p{Nd}])`, 'gu')
      for (const m of texto.matchAll(re)) link(m.index, m.index + m[0].length, rotaDaPeca(r))
    }

  for (const l of linksDasFiguras(texto, referencias.filter((r) => r.serie === ''))) links.push(l)

  for (const rem of remissoes) {
    if (!rem.rota || rem.bruto.trim() === '') continue
    const i = texto.indexOf(rem.bruto)
    if (i >= 0) link(i, i + rem.bruto.length, rem.rota)
  }

  // na ordem do texto; o que cruza um link já posto (o mais cedo, e no empate o mais longo) fica de fora
  links.sort((a, b) => a.inicio - b.inicio || b.fim - a.fim)
  const saida: LinkNoTexto[] = []
  for (const l of links) if (!saida.some((x) => x.inicio < l.fim && l.inicio < x.fim)) saida.push(l)
  return saida
}

const ESCALA = /^(.*?)\s*(\((?:prancha|Tafel|Tf\.)\s[^)]*\))\s*$/su

/** As medidas da entrada (campo 6) e a escala da prancha que o processamento junta a elas («(prancha 2:1)»), à parte. */
export function escalaDasMedidas(literal: string): { medida: string; escala: string | null } {
  const m = ESCALA.exec(literal)
  return m && m[1]!.trim() !== '' ? { medida: m[1]!, escala: m[2]! } : { medida: literal, escala: null }
}

/** As medidas em português: o «x» entre dois números vira «×» (os números e as abreviações ficam como impressos). */
export const medidaEmPortugues = (medida: string): string => medida.replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1 × ')
