/**
 * Os filtros da busca: as chaves (as do endereço), os nomes e os grupos em que a tela os mostra (busca avançada, aprovada em
 * 25/12/2026, 23:58). Puro, sem banco. Dentro de uma chave os valores são alternativas (OU); entre chaves, todas valem (E).
 * Três chaves não são de marcar numa lista: `motivo` (todos juntos, ou qualquer um com `qualquerMotivo`), `semMotivo` (o objeto que
 * tem um deles sai) e `anos` (um valor só, «-1000..-700»: algum intervalo do objeto cruza este).
 */
import type { IconName } from '../ui/Icon'

// «Classe» (04/12/2026, B-3) no lugar do «Tipo» de texto livre: o vocabulário do pacote juntado em classes (src/banco/classes.ts)
export const CHAVES_DE_FILTRO = [
  'termo',
  'motivo',
  'semMotivo',
  'classe',
  'periodo',
  'anos',
  'sitio',
  'certeza',
  'publicacao',
  'material',
  'inscricao',
  'lingua',
  'escrita',
  'papel',
  'elemento',
  'biblia',
  'nivel',
  'modalidade',
  'imagem',
] as const
export type ChaveDeFiltro = (typeof CHAVES_DE_FILTRO)[number]
export type Filtros = Partial<Record<ChaveDeFiltro, readonly string[]>> & {
  /** Os motivos como alternativas («Qualquer um»); sem ele, todos juntos. */
  qualquerMotivo?: true
}
/** As chaves com a lista de valores para marcar (as facetas). */
export type ChaveDeFaceta = Exclude<ChaveDeFiltro, 'motivo' | 'semMotivo' | 'anos'>
export const CHAVES_DE_FACETA = CHAVES_DE_FILTRO.filter((c): c is ChaveDeFaceta => c !== 'motivo' && c !== 'semMotivo' && c !== 'anos')

export const ROTULO_DA_CHAVE: Record<ChaveDeFiltro, string> = {
  termo: 'Termo',
  motivo: 'Motivo',
  semMotivo: 'Sem',
  classe: 'Objeto',
  periodo: 'Período',
  anos: 'Anos',
  sitio: 'Sítio',
  certeza: 'Certeza do sítio',
  publicacao: 'Livro',
  material: 'Material',
  inscricao: 'Inscrição',
  lingua: 'Língua',
  escrita: 'Escrita',
  papel: 'Nome na inscrição',
  elemento: 'Elemento teofórico',
  biblia: 'Passagem bíblica',
  nivel: 'Nível',
  modalidade: 'Certeza da leitura',
  imagem: 'Imagem',
}

export type GrupoDeFiltros = 'termo' | 'motivos' | 'objeto' | 'periodo' | 'sitio' | 'livro' | 'material' | 'inscricao' | 'biblia' | 'leitura' | 'imagem'
/** Os grupos na ordem da tela, com o ícone e as chaves de cada um. */
export const GRUPOS: readonly { id: GrupoDeFiltros; rotulo: string; icone: IconName; chaves: readonly ChaveDeFiltro[] }[] = [
  { id: 'termo', rotulo: 'Termo', icone: 'buscar', chaves: ['termo'] },
  { id: 'motivos', rotulo: 'Motivos', icone: 'glossario', chaves: ['motivo', 'semMotivo'] },
  { id: 'objeto', rotulo: 'Objeto', icone: 'classe', chaves: ['classe'] },
  { id: 'periodo', rotulo: 'Período', icone: 'periodos', chaves: ['periodo', 'anos'] },
  { id: 'sitio', rotulo: 'Região e sítio', icone: 'sitios', chaves: ['sitio', 'certeza'] },
  { id: 'livro', rotulo: 'Livro', icone: 'livro', chaves: ['publicacao'] },
  { id: 'material', rotulo: 'Material', icone: 'material', chaves: ['material'] },
  { id: 'inscricao', rotulo: 'Inscrição', icone: 'inscricao', chaves: ['inscricao', 'lingua', 'escrita', 'papel', 'elemento'] },
  { id: 'biblia', rotulo: 'Passagem bíblica', icone: 'biblia', chaves: ['biblia'] },
  { id: 'leitura', rotulo: 'Leitura', icone: 'niveis', chaves: ['nivel', 'modalidade'] },
  { id: 'imagem', rotulo: 'Imagem', icone: 'imagem', chaves: ['imagem'] },
]
export const grupoValido = (x: string | null): x is GrupoDeFiltros => GRUPOS.some((g) => g.id === x)

export const temFiltros = (filtros: Filtros): boolean => CHAVES_DE_FILTRO.some((c) => (filtros[c]?.length ?? 0) > 0)
export const quantosFiltros = (filtros: Filtros): number => CHAVES_DE_FILTRO.reduce((n, c) => n + (filtros[c]?.length ?? 0), 0)

/** Liga ou desliga um valor; um motivo pedido deixa de estar excluído, e o contrário. */
export function alternarFiltro(filtros: Filtros, chave: ChaveDeFiltro, valor: string): Filtros {
  const lista = filtros[chave] ?? []
  const novo: Filtros = { ...filtros, [chave]: lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor] }
  const oposta = chave === 'motivo' ? 'semMotivo' : chave === 'semMotivo' ? 'motivo' : null
  if (oposta && novo[oposta]?.includes(valor)) novo[oposta] = novo[oposta]!.filter((v) => v !== valor)
  for (const c of CHAVES_DE_FILTRO) if (novo[c]?.length === 0) delete novo[c]
  return novo
}

// ---------------------------------------------------------------------------- os anos

/** De quando a quando; negativo: antes da Era Comum. null: sem limite desse lado. */
export interface Anos {
  de: number | null
  ate: number | null
}

export function lerAnos(valor: string | undefined): Anos | null {
  const m = /^(-?\d{1,5})?\.\.(-?\d{1,5})?$/.exec(valor ?? '')
  if (!m || (m[1] === undefined && m[2] === undefined)) return null
  const de = m[1] === undefined ? null : Number(m[1])
  const ate = m[2] === undefined ? null : Number(m[2])
  return de !== null && ate !== null && de > ate ? { de: ate, ate: de } : { de, ate }
}

export const escreverAnos = ({ de, ate }: Anos): string | null => (de === null && ate === null ? null : `${de ?? ''}..${ate ?? ''}`)

const era = (a: number) => (a < 0 ? `${-a} aEC` : `${a} dC`)
/** «1000–700 aEC», «desde 1000 aEC», «até 700 aEC». */
export function textoDosAnos({ de, ate }: Anos): string {
  if (de === null) return ate === null ? '' : `até ${era(ate)}`
  if (ate === null) return `desde ${era(de)}`
  return de < 0 && ate < 0 ? `${-de}–${-ate} aEC` : `${era(de)}–${era(ate)}`
}

/** Algum intervalo do objeto cruza os anos pedidos? */
export const nosAnos = (doObjeto: readonly (readonly [number, number])[], { de, ate }: Anos): boolean =>
  doObjeto.some(([a, b]) => (de === null || b >= de) && (ate === null || a <= ate))
