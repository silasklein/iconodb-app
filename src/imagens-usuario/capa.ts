/**
 * A capa de um objeto: sempre a primeira imagem do carrossel da página dele (pedido do usuário, 31/12/2026, 18:48), nos cartões, nas
 * listas, no mapa e no Início. O banco já dá essa primeira na ordem padrão (`miniaturaDaPagina`, src/banco/consultas/resumos.ts); aqui
 * entra o que é do usuário: a ordem que ele escolheu, as imagens que ele removeu ou trouxe de volta, as que ele acrescentou, as do
 * objeto SKC ligado e a marcada como principal. É a mesma composição de `ItemCarregado` (src/telas/Item.tsx).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { aoReabrir } from '../banco/cliente'
import { imagensDosObjetos } from '../banco/consultas'
import type { Imagem, ModoDeExibicao } from '../banco/tipos'
import { lerLigacoes } from '../objetos-skc/ligacoes'
import { idDeObjetoSkc } from '../objetos-skc/numeracao'
import { useEstado, type Estado } from '../usuario/estado'
import { separarAsDeFora } from './deFora'
import { comAsDosLigados, type ImagemExibida, imagensNaOrdemDoObjeto, juntarImagens } from './exibicao'
import { aplicarOrdem, mostradasDoObjeto, ocultasDoObjeto, ordemDoObjeto } from './ordem'
import { imagensDoObjeto, principalDoObjeto } from './registro'

/** A imagem da capa: a do usuário, pelo id; a do pacote, pela miniatura. */
export type Capa = ({ tipo: 'usuario'; id: string } | { tipo: 'pacote'; caminho: string }) & { modo: ModoDeExibicao | null }

const ligadosPorMapa = new WeakMap<object, Map<string, readonly string[]>>()
const NENHUM: readonly string[] = []
/** Os outros objetos do grupo de ligação de `ref` (sem os SKC excluídos): lidos uma vez por mapa de ligações. */
export function ligadosA(estado: Estado, ref: string): readonly string[] {
  const mapa = estado.registros.get('ligacao')
  if (!mapa?.size) return NENHUM
  let r = ligadosPorMapa.get(mapa)
  if (!r) {
    r = new Map()
    const vizinhos = new Map<string, string[]>()
    for (const l of lerLigacoes(estado)) {
      if (!l.ativa) continue
      for (const [x, y] of [[l.a, l.b], [l.b, l.a]] as const) vizinhos.set(x, [...(vizinhos.get(x) ?? []), y])
    }
    for (const x of vizinhos.keys()) {
      const grupo = [x]
      for (const y of grupo) for (const z of vizinhos.get(y) ?? []) if (!grupo.includes(z)) grupo.push(z)
      r.set(x, grupo.slice(1).sort())
    }
    ligadosPorMapa.set(mapa, r)
  }
  return (r.get(ref) ?? NENHUM).filter((x) => !(idDeObjetoSkc(x) && estado.registro('objeto', x)?.excluido === true))
}
const skcLigadosA = (estado: Estado, ref: string) => ligadosA(estado, ref).filter((x) => idDeObjetoSkc(x))

/** O usuário mudou alguma coisa nas imagens deste objeto? (sem isso, vale a miniatura que o banco deu) */
export const temImagensMexidas = (estado: Estado, ref: string): boolean =>
  estado.registro('ordem', ref) !== undefined || imagensDoObjeto(estado, ref).length > 0 || skcLigadosA(estado, ref).some((id) => imagensDoObjeto(estado, id).length > 0)

/** A primeira imagem da página do objeto, com `doPacote` (as dos livros e da CSSL, na ordem padrão); null sem imagem à vista. */
export function primeiraDaPagina(estado: Estado, ref: string, doPacote: readonly Imagem[]): ImagemExibida | null {
  const ligadas = skcLigadosA(estado, ref).flatMap((id) => imagensNaOrdemDoObjeto(estado, id))
  const todas = comAsDosLigados(juntarImagens(doPacote, imagensDoObjeto(estado, ref)), ligadas)
  const ordem = ordemDoObjeto(estado, ref)
  const { imagens } = separarAsDeFora(aplicarOrdem(todas, ordem), ocultasDoObjeto(estado, ref), mostradasDoObjeto(estado, ref))
  // sem ordem escolhida, a página abre na que ele marcou como principal
  const principal = ordem ? null : (principalDoObjeto(estado, ref)?.id ?? null)
  return imagens.find((i) => i.id === principal) ?? imagens[0] ?? null
}

const doPacote = new Map<string, Promise<readonly Imagem[]>>()
aoReabrir(() => doPacote.clear())
/** Esquece as listas guardadas (um pacote novo). */
export const esquecerCapas = (): void => doPacote.clear()
const imagensDoPacote = (ref: string): Promise<readonly Imagem[]> => {
  if (idDeObjetoSkc(ref)) return Promise.resolve([])
  let p = doPacote.get(ref)
  if (!p) {
    p = imagensDosObjetos([ref]).then((m) => m.get(ref) ?? []).catch(() => [])
    doPacote.set(ref, p)
  }
  return p
}

/** A capa do objeto agora, pela página dele; null sem imagem à vista. */
export async function capaDoObjeto(estado: Estado, ref: string): Promise<Capa | null> {
  return comoCapa(primeiraDaPagina(estado, ref, await imagensDoPacote(ref)))
}
const comoCapa = (i: ImagemExibida | null): Capa | null =>
  !i ? null : i.skc ? { tipo: 'usuario', id: i.id, modo: i.display_mode } : i.miniatura ? { tipo: 'pacote', caminho: i.miniatura, modo: i.display_mode } : null

/**
 * A capa do objeto nas telas. `'padrao'`: nada do usuário nele, vale a miniatura do banco; `undefined` enquanto procura; null: a
 * página dele não mostra imagem nenhuma (ele removeu todas).
 */
export function useCapaDoObjeto(ref: string): Capa | 'padrao' | null | undefined {
  const mexido = useEstado(useCallback((e: Estado) => temImagensMexidas(e, ref), [ref]))
  const [achadas, setAchadas] = useState<{ ref: string; imagens: readonly Imagem[] } | null>(null)
  useEffect(() => {
    if (!mexido) return
    let vivo = true
    void imagensDoPacote(ref).then((imagens) => {
      if (vivo) setAchadas({ ref, imagens })
    })
    return () => {
      vivo = false
    }
  }, [ref, mexido])
  const imagens = mexido && achadas?.ref === ref ? achadas.imagens : null
  // um texto: o cartão só se desenha de novo quando a capa muda
  const capa = useEstado(useCallback((e: Estado) => (imagens ? JSON.stringify(comoCapa(primeiraDaPagina(e, ref, imagens))) : null), [ref, imagens]))
  return useMemo(() => (!mexido ? 'padrao' : capa === null ? undefined : (JSON.parse(capa) as Capa | null)), [mexido, capa])
}
