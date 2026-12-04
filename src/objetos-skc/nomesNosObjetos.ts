/**
 * Os nomes das inscrições dos seus objetos (src/objetos-skc/inscricao.ts) no glossário (04/12/2026, 09:15: o nome javista
 * seu não aparecia em «yhwh»): os objetos de um verbete (o nome, o elemento, o título) e os nomes de um elemento ou de uma
 * divindade, como os dos selos da CSSL.
 */
import { useMesclasDoGlossario } from '../glossario/mesclas'
import { useMemo } from 'react'
import type { ObjetoResumo } from '../banco/tipos'
import { useObjetosSkc } from '../colecoes/objetosSkc'
import { eVerbeteSkc } from '../glossario/modelo'
import { useEstado, type Estado } from '../usuario/estado'
import { eObjetoSkc } from './modelo'
import { lerNomes, paraHebraico } from './inscricao'

/** Os seus objetos com o verbete na inscrição: como nome, elemento teofórico ou parte do título. */
export function useObjetosSkcComVerbete(id: string): ObjetoResumo[] {
  const objetos = useObjetosSkc()
  const registros = useEstado((e) => e.registros.get('objeto'))
  // Também os nomes com um verbete mesclado neste (04/12/2026).
  const mesclas = useMesclasDoGlossario()
  return useMemo(() => {
    const ids = new Set([id, ...mesclas.absorvidos(id)])
    return objetos.filter((o) => {
      const r = o.itemId ? registros?.get(o.itemId) : undefined
      return !!r && lerNomes(r.campos).some((n) => [n.nome, n.elemento, ...n.titulos].some((x) => x !== null && ids.has(x)))
    })
  }, [objetos, registros, id, mesclas])
}

/** Um nome dos seus objetos com um elemento (ou com um elemento de uma divindade). */
export interface NomeSkcDoElemento {
  id: string
  pt: string
  he: string | null
  transliteracao: string
  elemento: string
  /** O verbete do nome é seu (marca SKC). */
  skc: boolean
}

function formaDoVerbeteSeu(estado: Estado, id: string): { pt: string; he: string | null } | null {
  const v = estado.registro('verbete', id)
  if (!v || v.excluido) return null
  const t = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null)
  return { pt: t(v.campos.formaEmUso) ?? t(v.campos.forma) ?? id, he: t(v.campos.he) }
}

/**
 * Os nomes dos seus objetos cujo elemento é `id` (o verbete «-yhw») ou é de `id` (a divindade «JHWH»). Um nome do pacote já
 * listado pela página (`jaListados`) não se repete. Um nome do pacote sem forma aqui fica com a forma guardada no objeto.
 */
export function useNomesSkcDoElemento(id: string, jaListados: ReadonlySet<string>, formasDoPacote: ReadonlyMap<string, { pt: string; he: string | null }> = new Map()): NomeSkcDoElemento[] {
  const estado = useEstado((e) => e)
  return useMemo(() => {
    const saida = new Map<string, NomeSkcDoElemento>()
    for (const r of estado.registros.get('objeto')?.values() ?? []) {
      if (r.excluido || !eObjetoSkc(r)) continue
      for (const n of lerNomes(r.campos)) {
        if (!n.nome || jaListados.has(n.nome) || saida.has(n.nome)) continue
        if (n.elemento !== id && n.divindade !== id) continue
        const seu = eVerbeteSkc(n.nome)
        const f = seu ? formaDoVerbeteSeu(estado, n.nome) : (formasDoPacote.get(n.nome) ?? null)
        if (seu && !f) continue
        saida.set(n.nome, {
          id: n.nome,
          pt: f?.pt ?? n.nome,
          he: f?.he ?? (n.leitura ? paraHebraico(n.leitura) : null),
          transliteracao: n.leitura,
          elemento: n.elementoRotulo?.split(' · ')[0] ?? '',
          skc: seu,
        })
      }
    }
    return [...saida.values()].sort((a, b) => a.pt.localeCompare(b.pt, 'pt'))
  }, [estado, id, jaListados, formasDoPacote])
}
