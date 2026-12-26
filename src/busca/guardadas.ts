/**
 * As buscas guardadas com um nome (aprovadas em 25/12/2026, 23:58), na camada do usuário: sincronizam entre os aparelhos, como as
 * coleções. FORMATO DO EVENTO (o porte em Python, `iconodb/usuario.py`, aceita o tipo e o deixa na camada):
 *
 *   tipo "busca", reg = `BU-<aparelho>-<n>`, campos:
 *     nome     o nome que a pessoa deu
 *     busca    a palavra, o escopo e os filtros, como no endereço, depois do «?» (`montarParametros`)
 *     resumo   os filtros por extenso, para a lista («deusa + leão · Bronze Tardio»): o texto do dia em que foi guardada
 *   `alterar`: só o nome. `excluir` / `restaurar`: a marca de sempre (a tela «Excluídos» a lista).
 */
import { estadoAtual, proximoId, registrar, type Estado } from '../usuario/estado'
import { useLido } from '../usuario/useLido'
import { lerParametros, montarParametros, type ParametrosDaBusca } from './url'

export interface BuscaGuardada {
  id: string
  nome: string
  busca: string
  resumo: string
}

export const TAMANHO_MAXIMO_DO_NOME = 120

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** O endereço de uma busca, sempre com as chaves na mesma ordem: duas buscas iguais dão o mesmo texto. */
export function enderecoDaBusca({ q, escopo, filtros }: ParametrosDaBusca): string {
  const emOrdem = Object.fromEntries(Object.entries(filtros).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]))
  return montarParametros({ q: q.trim(), escopo, filtros: emOrdem }).toString()
}

export function buscasGuardadas(estado: Estado): BuscaGuardada[] {
  const lista: BuscaGuardada[] = []
  for (const r of estado.registros.get('busca')?.values() ?? []) {
    if (r.excluido) continue
    const [nome, busca, resumo] = [texto(r.campos.nome), texto(r.campos.busca), texto(r.campos.resumo)]
    if (nome !== '' && busca !== '') lista.push({ id: r.id, nome, busca, resumo })
  }
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt') || (a.id < b.id ? -1 : 1))
}

export const useBuscasGuardadas = (): BuscaGuardada[] => useLido(['busca'], 'buscas', buscasGuardadas)

/** A mensagem de erro do nome (para mostrar ao lado do campo), ou null se serve. */
export function erroDoNome(nome: string): string | null {
  if (nome.trim() === '') return 'Escreva um nome para a busca.'
  return [...nome.trim()].length > TAMANHO_MAXIMO_DO_NOME ? `O nome pode ter até ${TAMANHO_MAXIMO_DO_NOME} caracteres.` : null
}
function nomeValido(nome: string): string {
  const erro = erroDoNome(nome)
  if (erro) throw new Error(erro)
  return nome.trim()
}

export async function guardarBusca(nome: string, parametros: ParametrosDaBusca, resumo: string): Promise<string> {
  const limpo = nomeValido(nome)
  const id = await proximoId('BU')
  await registrar('busca', id, 'criar', { nome: limpo, busca: enderecoDaBusca(parametros), resumo })
  return id
}
export async function renomearBusca(id: string, nome: string): Promise<void> {
  await registrar('busca', id, 'alterar', { nome: nomeValido(nome) })
}
export async function excluirBusca(id: string): Promise<void> {
  await registrar('busca', id, 'excluir')
}
export async function restaurarBusca(id: string): Promise<void> {
  if (estadoAtual().registro('busca', id)?.excluido) await registrar('busca', id, 'restaurar')
}

/** A guardada igual à busca da tela, se há uma. */
export const guardadaIgual = (lista: readonly BuscaGuardada[], parametros: ParametrosDaBusca): BuscaGuardada | null => {
  const endereco = enderecoDaBusca(parametros)
  return lista.find((b) => b.busca === endereco || enderecoDaBusca(lerParametros(new URLSearchParams(b.busca))) === endereco) ?? null
}
