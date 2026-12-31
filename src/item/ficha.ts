import type { ItemDetalhe } from '../banco/tipos'
import { escalaDasMedidas, medidaEmPortugues } from '../leitura/linksDaSecao'
import { PERIODOS } from '../objetos-skc/numeracao'

export const semPonto = (s: string) => s.replace(/\.\s*$/, '')
const ano = (a: number) => (a < 0 ? `${-a} aEC` : `${a} dC`)

/** A datação em português: o campo 4 traduzido, senão o período e os anos. (Item e Comparar.) */
export function textoDaData(d: ItemDetalhe): string | null {
  const campo = d.catalogo.find((c) => c.categoria === 4 && c.texto)
  if (campo) return semPonto(campo.texto!)
  const dt = d.datacoes[0]
  if (!dt) return null
  const periodo = [dt.periodoDe, dt.periodoAte].filter(Boolean).join('–')
  let anos = ''
  if (dt.anoDe !== null && dt.anoAte !== null) anos = dt.anoDe < 0 && dt.anoAte < 0 ? `${-dt.anoDe}–${-dt.anoAte} aEC` : `${ano(dt.anoDe)}–${ano(dt.anoAte)}`
  else if (dt.anoDe !== null) anos = ano(dt.anoDe)
  return [periodo, anos].filter(Boolean).join(', ') || null
}

/**
 * O livro que dá um dado da ficha, para a marca dele: o da peça de onde o dado veio (24/12/2026). A data ou as medidas de um objeto de
 * vários livros podem vir do segundo, quando o primeiro não as dá. Sem a peça (nenhum dado), o livro da primeira que não é figura.
 */
export function livroDoDado(d: Pick<ItemDetalhe, 'itens'>, itemId: string | undefined): string {
  const dono = d.itens.find((i) => i.id === itemId) ?? d.itens.find((i) => i.tipo !== 'figura') ?? d.itens[0]
  return dono?.publicacao ?? ''
}

/**
 * O século de um ano, como borda de um intervalo (Tarefa 24a da Nunn, tela 3), com a era: antes da era comum, o começo pelo
 * século em que o ano cai (−600 → 6) e o fim aberto na centena redonda (−300 → 4: o intervalo vai até o começo do 3º, sem entrar
 * nele); na era comum, o século em que o ano cai (100 → 1, 101 → 2).
 */
type Seculo = { n: number; era: 'aEC' | 'dC' }
const seculoDoComeco = (ano: number): Seculo => (ano < 0 ? { n: Math.ceil(-ano / 100), era: 'aEC' } : { n: Math.max(1, Math.ceil(ano / 100)), era: 'dC' })
const seculoDoFim = (ano: number): Seculo =>
  ano < 0 ? { n: -ano % 100 === 0 ? -ano / 100 + 1 : Math.ceil(-ano / 100), era: 'aEC' } : { n: Math.max(1, Math.ceil(ano / 100)), era: 'dC' }

/**
 * «séc. 6–4 aEC», «séc. 3 aEC», «séc. 1 aEC–1 dC». Na mesma era, o fim nunca passa do começo (−300/−300 é «séc. 3 aEC», não
 * «3–4»; revisão da Tarefa 24a, M2); através da era, as duas bordas com a sua era.
 */
export function textoDosSeculos(anoDe: number, anoAte: number): string {
  const de = seculoDoComeco(anoDe)
  const ate = seculoDoFim(anoAte)
  if (de.era !== ate.era) return `séc. ${de.n} ${de.era}–${ate.n} ${ate.era}`
  const fim = de.era === 'aEC' ? Math.min(ate.n, de.n) : Math.max(ate.n, de.n)
  return fim === de.n ? `séc. ${de.n} ${de.era}` : `séc. ${de.n}–${fim} ${de.era}`
}

/**
 * A data «do capítulo» do livro em capítulos (tela 3 da Nunn): o período do objeto (pelo código do número, «PE» → persa) e os
 * séculos da datação, «Período persa (séc. 6–4 aEC)». null quando a datação não é a do capítulo; sem os anos, só o período.
 */
export function dataDoCapitulo(d: Pick<ItemDetalhe, 'numero' | 'datacoes'>): string | null {
  const dt = d.datacoes[0]
  if (!dt || dt.motivo !== 'do_capitulo') return null
  const nome = PERIODOS.find((p) => d.numero.startsWith(p.codigo))?.nome
  const periodo = nome ? `Período ${nome.toLocaleLowerCase('pt-BR')}` : null
  const seculos = dt.anoDe !== null && dt.anoAte !== null && dt.anoDe <= dt.anoAte ? textoDosSeculos(dt.anoDe, dt.anoAte) : null
  if (periodo && seculos) return `${periodo} (${seculos})`
  return periodo ?? seculos
}

/** Só números e «x»: as medidas que dispensam tradução (como na entrada da leitura). */
const SO_NUMEROS = /^[\d\s,.xX×]+$/

/**
 * As medidas do livro em capítulos na ficha (telas 2 e 3 da Nunn): a escala da prancha («(prancha 2:1)») à parte, e as medidas
 * só de números em português («1,5 × 1,1 × 0,8 cm»; o catálogo G da Nunn dá centímetros, as outras séries ficam sem unidade);
 * o resto como impresso.
 */
export function medidasDoCapitulo(literal: string, emCentimetros: boolean): { medida: string; escala: string | null } {
  const { medida, escala } = escalaDasMedidas(literal)
  const texto = semPonto(medida.trim())
  return { medida: SO_NUMEROS.test(texto) ? `${medidaEmPortugues(texto)}${emCentimetros ? ' cm' : ''}` : texto, escala }
}

/**
 * As medidas de cada livro no objeto que está em vários livros em capítulos (28/12/2026): antes só saía a do primeiro. O `texto` compara
 * («24,1 x 19,5 mm» e «24,1 × 19,5 mm» são a mesma medida, e saem uma vez com as duas marcas); o `original` é o que se lê.
 */
export function medidasDosLivros<C extends { categoria: number; texto: string | null; literal: string }>(campos: readonly C[], portugues: boolean): { campo: C; texto: string; original: string }[] {
  return campos
    .filter((c) => c.categoria === 6)
    .map((campo) => {
      const original = (portugues ? campo.texto : null) ?? campo.literal
      return { campo, original, texto: original.replace(/\s*[x×]\s*(?=\d)/g, ' × ') }
    })
}

const NOMES_DAS_MEDIDAS: Record<string, string> = { altura: 'a.', largura: 'l.', comprimento: 'c.', espessura: 'esp.', profundidade: 'prof.', diâmetro: 'diâm.' }
const NUMERO_DA_MEDIDA = /\d+(?:,\d+)?/g

/** A medida para comparar: as palavras e os sinais numa forma só, e a unidade à parte (null quando o livro não a escreve: o IPIAO). */
function medidaParaComparar(texto: string): { medida: string; unidade: 'mm' | 'cm' | null } {
  const t = semPonto(texto.trim())
    .toLocaleLowerCase('pt')
    .replace(/(\d+(?:,\d+)?)\s*(cm|mm) de (altura|largura|comprimento|espessura|profundidade)/g, '$3 $1 $2')
    .replace(/(altura|largura|comprimento|espessura|profundidade|diâmetro):?/g, (_, n: string) => NOMES_DAS_MEDIDAS[n]!)
    .replace(/ø/g, 'diâm.')
    .replace(/\s*[x×]\s*(?=\d)/g, ' × ')
  const unidades = new Set(t.match(/(?<=\d\s*)(?:mm|cm)(?![a-zà-ÿ])/g) ?? [])
  return { medida: t.replace(/(?<=\d)\s*(?:mm|cm)(?![a-zà-ÿ])/g, '').replace(/\s+/g, ' '), unidade: unidades.size === 1 ? ([...unidades][0] as 'mm' | 'cm') : null }
}

/**
 * A mesma medida em dois livros (31/12/2026): «A. 25» (IPIAO, sem unidade), «A. 25 cm» (Paz) e «altura: 25 cm» (Beck) saem uma vez, com as marcas
 * de todos; «A. 199 mm» é «A. 19,9 cm».
 */
export function mesmaMedida(a: string, b: string): boolean {
  const x = medidaParaComparar(a)
  const y = medidaParaComparar(b)
  if (x.unidade === y.unidade || !x.unidade || !y.unidade) return x.medida === y.medida
  const emMilimetros = (m: typeof x) =>
    m.unidade === 'mm' ? m.medida : m.medida.replace(NUMERO_DA_MEDIDA, (n) => String(Math.round(Number(n.replace(',', '.')) * 1000) / 100).replace('.', ','))
  return emMilimetros(x) === emMilimetros(y)
}

/** O livro escreve a unidade: de duas medidas iguais, é esta que se lê. */
export const temUnidade = (texto: string): boolean => /\d\s*(?:mm|cm)(?![a-zà-ÿ])/.test(texto)
