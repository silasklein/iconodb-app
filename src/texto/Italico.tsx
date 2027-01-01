/**
 * O itálico das palavras estrangeiras na tela (passo 3a, 23/12/2026; as regras em ./italico.ts, a lista no pacote). Um texto em
 * peças (termos, links, hipóteses) fica dentro de `TextoEmItalico`, e cada peça desenha a sua parte com `Pedaco`, pela posição; um
 * texto simples (o título da peça, a frase de «Citada em») usa `Italico`. As aspas do original ficam no texto, escondidas: as
 * posições das hipóteses contam com elas (src/hipoteses/selecao.ts). Num pacote sem a lista, o texto fica como está.
 */
import { createContext, Fragment, isValidElement, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { aoReabrir, executar } from '../banco/cliente'
import { tabelaDoComum } from '../banco/consultas'
import { listaDeItalico, trechosEmItalico, type ListaDeItalico, type TrechoEmItalico } from './italico'
import './Italico.css'

const NENHUM: readonly TrechoEmItalico[] = []

// a lista, uma vez por pacote; quem já desenhou sem ela desenha de novo quando ela chega
let lista: ListaDeItalico | null = null
let pedida = false
let vez = 0
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

function pedir() {
  if (pedida) return
  pedida = true
  const minha = vez
  void (async () => {
    try {
      if (!(await tabelaDoComum('italico'))) return
      const linhas = await executar<{ grupo: string; forma: string }>('SELECT grupo, forma FROM main.italico')
      if (minha !== vez) return
      lista = listaDeItalico(linhas)
      avisar()
    } catch {
      // sem a lista (o banco fechou): o texto fica como está, e a próxima tela pede de novo
      if (minha === vez) pedida = false
    }
  })()
}
aoReabrir(() => {
  vez++
  lista = null
  pedida = false
  guardados.clear()
  avisar()
})

function assinar(f: () => void) {
  ouvintes.add(f)
  pedir()
  return () => void ouvintes.delete(f)
}
const useLista = () => useSyncExternalStore(assinar, () => lista)

/** Os trechos dos últimos textos: a mesma peça desenha o texto dela mais de uma vez. */
const guardados = new Map<string, readonly TrechoEmItalico[]>()
function trechosDe(texto: string, l: ListaDeItalico): readonly TrechoEmItalico[] {
  const tem = guardados.get(texto)
  if (tem) return tem
  if (guardados.size > 600) guardados.clear()
  const novos = trechosEmItalico(texto, l)
  guardados.set(texto, novos)
  return novos
}

/** Os trechos em itálico do texto; nenhum se ele não é português (`null`). */
export function useItalico(texto: string | null): readonly TrechoEmItalico[] {
  const l = useLista()
  return useMemo(() => (l && texto ? trechosDe(texto, l) : NENHUM), [l, texto])
}

const Contexto = createContext<readonly TrechoEmItalico[]>(NENHUM)

/**
 * O texto inteiro em português; dentro, cada peça usa `Pedaco`. `null`: não é português, e nada muda. `doLivro`: o negrito e o
 * itálico que o livro usa neste trecho (./letraDoLivro.ts), que valem em qualquer língua e passam à frente da lista.
 */
export function TextoEmItalico({ texto, doLivro = NENHUM, children }: { texto: string | null; doLivro?: readonly TrechoEmItalico[]; children: ReactNode }) {
  const daLista = useItalico(texto)
  const todos = useMemo(
    () => (doLivro.length === 0 ? daLista : [...doLivro, ...daLista.filter((t) => !doLivro.some((d) => d.inicio < t.fim && t.inicio < d.fim))].sort((a, b) => a.inicio - b.inicio)),
    [daLista, doLivro],
  )
  return <Contexto.Provider value={todos}>{children}</Contexto.Provider>
}

/** Uma parte do texto, que começa em `b` (UTF-16), com os trechos dela em itálico e as aspas do original escondidas. */
function partes(texto: string, b: number, trechos: readonly TrechoEmItalico[]): ReactNode {
  const fim = b + texto.length
  const saida: ReactNode[] = []
  let pos = b
  const ate = (p: number) => {
    if (p > pos) saida.push(texto.slice(pos - b, p - b))
    pos = Math.max(pos, p)
  }
  const aspa = (p: number) => {
    if (p < pos || p < b || p >= fim) return
    ate(p)
    saida.push(
      <span key={`a${p}`} className="aspas-do-original">
        {texto[p - b]}
      </span>,
    )
    pos = p + 1
  }
  for (const t of trechos) {
    if (t.fim + 1 <= b) continue
    if (t.inicio - 1 >= fim) break
    if (t.aspas) aspa(t.inicio - 1)
    const i = Math.max(t.inicio, b)
    const f = Math.min(t.fim, fim)
    if (i < f) {
      ate(i)
      saida.push(t.negrito ? <b key={`i${i}`}>{texto.slice(i - b, f - b)}</b> : <i key={`i${i}`}>{texto.slice(i - b, f - b)}</i>)
      pos = f
    }
    if (t.aspas) aspa(t.fim)
  }
  if (saida.length === 0) return texto
  ate(fim)
  return <>{saida}</>
}

/**
 * A peça do texto que começa em `b`. `mostrado`: o que aparece no lugar dela (a forma em uso de um termo): vai inteiro. `chamadas`:
 * as chamadas de nota em `<sup>` (o texto da página da peça; na leitura do livro elas são links).
 */
export function Pedaco({ texto, b, mostrado, chamadas = false }: { texto: string; b: number; mostrado?: string; chamadas?: boolean }) {
  const trechos = useContext(Contexto)
  if (mostrado !== undefined && mostrado !== texto) return trechos.some((t) => t.inicio <= b && t.fim >= b + texto.length) ? <i>{mostrado}</i> : <>{mostrado}</>
  const faltas = texto.split(FALTA)
  if (faltas.length > 1)
    return (
      <>
        {faltas.map((t, i) =>
          i % 2 ? (
            <span key={i} className="falta" lang="pt-BR">
              {t}
            </span>
          ) : (
            t && <Pedaco key={i} texto={t} b={b + faltas.slice(0, i).join('').length} chamadas={chamadas} />
          ),
        )}
      </>
    )
  const desenhado = trechos.length === 0 ? texto : partes(texto, b, trechos)
  return <>{chamadas ? comChamadas(desenhado) : desenhado}</>
}

/**
 * A nota do IconoDB no lugar das páginas que o PDF do livro não tem («Faltam aqui as pp. 20–21: …»; pedido do usuário de 1/1/2027, 17:24): uma linha discreta
 * entre os parágrafos. As quebras de linha em volta ficam dentro dela, e as posições do texto não mudam.
 */
const FALTA = /((?:^|\n+)(?:Falta aqui a p\.|Faltam aqui as pp\.)[^\n]*(?:\n+|$))/u

const SOBRESCRITOS = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/**
 * As chamadas de nota («visual⁵⁷») como na leitura do livro: os algarismos comuns num `<sup>` (23/12/2026). O texto guardado tem os
 * sobrescritos, que muitas fontes desenham soltos («⁵ ⁷»); são tantos caracteres quantos eles, e as posições não mudam.
 */
function comChamadas(no: ReactNode): ReactNode {
  if (typeof no !== 'string' || !/[⁰¹²³⁴⁵⁶⁷⁸⁹]/u.test(no)) {
    if (isValidElement<{ children?: ReactNode }>(no) && no.type === Fragment && Array.isArray(no.props.children)) return no.props.children.map((f, i) => <Fragment key={i}>{comChamadas(f)}</Fragment>)
    return no
  }
  return no.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/u).map((p, i) =>
    i % 2 ? (
      <sup key={i} className="chamada-de-nota">
        {[...p].map((c) => SOBRESCRITOS.indexOf(c)).join('')}
      </sup>
    ) : (
      p
    ),
  )
}

/** Um texto simples em português: o título da peça, o tipo no cartão. */
export function Italico({ children }: { children: string }) {
  return <>{partes(children, 0, useItalico(children))}</>
}
