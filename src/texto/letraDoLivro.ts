/**
 * A letra do livro nos números de um quadro (passo 3b, 23/12/2026): Muller diz com o negrito e o itálico o que se conserva da
 * peça (2002, I, p. 5). O pacote traz só essas duas (`letra_do_livro`, no comum), com as posições do texto guardado, em UTF-16,
 * por língua; um pacote sem a tabela, ou um trecho sem ela, fica como está.
 */
import { useEffect, useState } from 'react'
import { executar } from '../banco/cliente'
import { tabelaDoComum } from '../banco/consultas/sitios'
import type { TrechoEmItalico } from './italico'

export interface LetraDoLivro {
  pt: readonly TrechoEmItalico[]
  original: readonly TrechoEmItalico[]
  /** O itálico da tradução inglesa (os artigos do usuário; src/leitura/inglesDoUsuario.ts). */
  en?: readonly TrechoEmItalico[]
  /** O parágrafo é uma citação recuada no artigo (a letra «c» no trecho inteiro; as publicações do usuário, 24/12/2026). */
  recuada?: true
}
const NENHUMA: LetraDoLivro = { pt: [], original: [] }

interface LinhaDaLetra extends Record<string, string | number | null> {
  passage: string
  lingua: string
  inicio: number
  fim: number
  letra: string
}

function lerLinhas(linhas: readonly LinhaDaLetra[]): LetraDoLivro {
  const de = (pt: boolean) =>
    linhas
      .filter((l) => (l.lingua === 'pt') === pt && l.letra !== 'c')
      .map((l): TrechoEmItalico => (l.letra === 'b' ? { inicio: l.inicio, fim: l.fim, negrito: true } : { inicio: l.inicio, fim: l.fim }))
  return { pt: de(true), original: de(false), ...(linhas.some((l) => l.letra === 'c') ? { recuada: true as const } : {}) }
}

/** A letra de vários trechos de uma vez (a página de uma seção); sem linha, o trecho fica de fora do mapa. */
export async function letrasDosTrechos(ids: readonly string[]): Promise<Map<string, LetraDoLivro>> {
  if (ids.length === 0 || !(await tabelaDoComum('letra_do_livro'))) return new Map()
  const linhas = await executar<LinhaDaLetra>(
    'SELECT passage, lingua, inicio, fim, letra FROM main.letra_do_livro WHERE passage IN (SELECT value FROM json_each($ids)) ORDER BY passage, lingua, inicio',
    { $ids: JSON.stringify(ids) },
  )
  const porTrecho = new Map<string, LinhaDaLetra[]>()
  for (const l of linhas) porTrecho.set(l.passage, [...(porTrecho.get(l.passage) ?? []), l])
  return new Map([...porTrecho].map(([id, ls]) => [id, lerLinhas(ls)]))
}

export const letraDoLivro = async (trechoId: string): Promise<LetraDoLivro> => (await letrasDosTrechos([trechoId])).get(trechoId) ?? NENHUMA

/** A letra do trecho; nenhuma enquanto não chega, sem `trechoId` ou com `pedir` falso (o trecho não tem quadro). */
export function useLetraDoLivro(trechoId: string | undefined, pedir: boolean): LetraDoLivro {
  const [lida, setLida] = useState<{ id: string; letra: LetraDoLivro } | null>(null)
  const id = pedir ? trechoId : undefined
  useEffect(() => {
    if (!id) return
    let atual = true
    letraDoLivro(id).then(
      (letra) => atual && setLida({ id, letra }),
      () => undefined, // sem a letra, os números ficam normais; o texto é o mesmo
    )
    return () => {
      atual = false
    }
  }, [id])
  return lida && lida.id === id ? lida.letra : NENHUMA
}
