/**
 * A classe do artefato escolhida pela pessoa (pedido do usuário de 04/12/2026): quando o pacote não dá a classe de um objeto
 * («Sem classe»), ou dá uma errada, a ficha deixa trocá-la. FORMATO DO EVENTO (o porte em Python, `iconodb/usuario.py`, aceita
 * o tipo e o deixa na camada):
 *
 *   tipo "classe", reg = o número do objeto do pacote («BT00537»), campos:
 *     classe   um código de src/banco/classes.ts («selo-estampar», «estatueta», …; «sem» também vale)
 *   op "criar" / "alterar": a classe escolhida (a última gravação vale).
 *   op "excluir": volta à classe do pacote.
 *
 * O dado do pacote não é tocado e continua visível na ficha como «no livro: …». A classe escolhida vale nos filtros do mapa,
 * do sítio e da busca (`comAsClassesDaCamada`).
 */
import { useCallback } from 'react'
import { classeValida, type Classe } from '../banco/classes'
import { estadoAtual, registrarVarios, useEstado } from '../usuario/estado'
import type { Estado, Registro } from '../usuario/fusao'

/** Os registros `classe` da camada (número → registro), para os filtros. */
export type ClassesDaCamada = ReadonlyMap<string, Registro> | undefined

/** A classe escolhida para o objeto, ou null (vale a do pacote). */
export function classeEscolhida(registros: ClassesDaCamada, numero: string): Classe | null {
  const r = registros?.get(numero)
  if (!r || r.excluido) return null
  const c = r.campos.classe
  return typeof c === 'string' && classeValida(c) ? c : null
}

/** O mapa de classes do pacote com as escolhas da pessoa por cima (o «sem» escolhido tira o objeto do mapa). */
export function comAsClassesDaCamada(mapa: ReadonlyMap<string, Classe>, registros: ClassesDaCamada): ReadonlyMap<string, Classe> {
  if (!registros || registros.size === 0) return mapa
  let novo: Map<string, Classe> | null = null
  for (const numero of registros.keys()) {
    const c = classeEscolhida(registros, numero)
    if (c === null || mapa.get(numero) === c || (c === 'sem' && !mapa.has(numero))) continue
    novo ??= new Map(mapa)
    if (c === 'sem') novo.delete(numero)
    else novo.set(numero, c)
  }
  return novo ?? mapa
}

const seletor = (e: Estado): ClassesDaCamada => e.registros.get('classe')

/** Os registros `classe` da camada (re-renderiza só quando mudam). */
export const useClassesDaCamada = (): ClassesDaCamada => useEstado(seletor)

/** A classe escolhida para um objeto (re-renderiza só quando ela muda). */
export function useClasseEscolhida(numero: string): Classe | null {
  return useEstado(useCallback((e: Estado) => classeEscolhida(e.registros.get('classe'), numero), [numero]))
}

/**
 * Grava a classe escolhida. Um registro que este aparelho não conhece, ou que voltou à do pacote, grava também um `restaurar`
 * na mesma gravação (a escolha mais nova vence a volta feita noutro aparelho), como a ordem das imagens.
 */
export async function escolherClasse(numero: string, classe: Classe): Promise<void> {
  if (!numero) throw new Error('classe sem objeto')
  if (!classeValida(classe)) throw new Error(`classe desconhecida: ${classe}`)
  const r = estadoAtual().registro('classe', numero)
  await registrarVarios([
    { tipo: 'classe', reg: numero, op: r ? 'alterar' : 'criar', campos: { classe } },
    ...(!r || r.excluido ? [{ tipo: 'classe' as const, reg: numero, op: 'restaurar' as const, campos: {} }] : []),
  ])
}

/** Volta à classe do pacote (exclui a escolha). Sem escolha viva, não grava nada. */
export async function voltarAClasseDoPacote(numero: string): Promise<boolean> {
  const r = estadoAtual().registro('classe', numero)
  if (!r || r.excluido) return false
  await registrarVarios([{ tipo: 'classe', reg: numero, op: 'excluir', campos: {} }])
  return true
}
