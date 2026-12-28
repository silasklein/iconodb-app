/**
 * Os subtipos dos objetos no filtro «Objeto» (proposta aprovada em 28/12/2026, 23:02): «Selo de estampar › Escaraboide › Tipo II»,
 * «Impressão › Em bula», «Amuleto › figura humana ou deus › Pateco». A árvore e a forma de cada objeto vêm do pacote (`forma`,
 * `forma_do_objeto`; iconodb/formas.py), com o livro que a dá: um livro novo traz subtipos sem mudar o app. Só funções puras; a leitura
 * está em `consultas/formas.ts`.
 */
import { classeValida, type Classe } from './classes'

export interface Forma {
  codigo: string
  /** Outra forma, ou uma classe do app (src/banco/classes.ts). */
  pai: string
  /** Na lista, debaixo do de cima: «Tipo II». */
  rotulo: string
  /** Sozinha: «Escaraboide, tipo II». */
  completo: string
  /** 1: «Outras formas»; 2: «Forma não indicada» (`<classe>.sem`). As duas ficam no fim da lista. */
  resto: number
}
export interface Formas {
  arvore: ReadonlyMap<string, Forma>
  doObjeto: ReadonlyMap<string, { forma: string; fonte: string }>
}
export const SEM_FORMAS: Formas = { arvore: new Map(), doObjeto: new Map() }

/** Da forma mais precisa à primeira debaixo da classe: «escaraboide.II» → [«escaraboide.II», «escaraboide»]. */
export function caminhoDaForma(arvore: Formas['arvore'], codigo: string): string[] {
  const caminho: string[] = []
  for (let f = arvore.get(codigo); f && !caminho.includes(f.codigo); f = arvore.get(f.pai)) caminho.push(f.codigo)
  return caminho
}

/** A classe do app em que a forma está; null se o pacote não a conhece. */
export function classeDaForma(arvore: Formas['arvore'], codigo: string): Classe | null {
  const primeira = caminhoDaForma(arvore, codigo).at(-1)
  const pai = primeira === undefined ? undefined : arvore.get(primeira)!.pai
  return pai !== undefined && classeValida(pai) ? pai : null
}

/**
 * As formas de um objeto da `classe`: o caminho da dele; na classe que tem subtipos, o objeto que nenhuma fonte descreve fica em «Forma
 * não indicada». A classe trocada pela pessoa vale mais: a forma de outra classe não conta.
 */
export function formasDoObjeto(formas: Formas, codigo: string | undefined, classe: Classe): readonly string[] {
  if (codigo !== undefined && classeDaForma(formas.arvore, codigo) === classe) return caminhoDaForma(formas.arvore, codigo)
  return formas.arvore.has(`${classe}.sem`) ? [`${classe}.sem`] : []
}

/** A forma do objeto SKC pelo tipo escrito na ficha («Escaravelho de esteatita»). */
export function formaDoTipoEmPortugues(tipo: string | null): string | undefined {
  const t = (tipo ?? '').toLocaleLowerCase('pt').normalize('NFD').replace(/\p{M}/gu, '')
  if (/\bimpressao\b/.test(t)) return /\bbula\b/.test(t) ? 'impressao.bula' : /\balca\b/.test(t) ? 'impressao.alca' : undefined
  return ['escaravelho', 'escaraboide', 'conoide', 'cauroide', 'placa'].find((x) => new RegExp(`\\b${x}\\b`).test(t))
}

/** «Escaraboide › Tipo II»: o caminho por extenso, de cima para baixo, sem a classe. */
export const caminhoPorExtenso = (arvore: Formas['arvore'], codigo: string): string[] =>
  caminhoDaForma(arvore, codigo)
    .reverse()
    .map((c) => arvore.get(c)!.rotulo)

const NUMERAIS = ['I', 'II', 'III', 'IV', 'V']
/** «Tipo II» → 1; −1 no que não é um tipo numerado: os tipos ficam na ordem dos números deles, e o resto, pela quantidade. */
export const ordemDoTipo = (rotulo: string): number => (rotulo.startsWith('Tipo ') ? NUMERAIS.indexOf(rotulo.slice(5)) : -1)
