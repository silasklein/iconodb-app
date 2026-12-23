/**
 * A letra do livro nos números de um quadro (passo 3b, 23/12/2026): Muller diz com o negrito e o itálico o que se conserva da
 * peça (2002, I, p. 5). O pacote traz só essas duas (`letra_do_livro`, no comum), com as posições do texto guardado, em UTF-16,
 * por língua; um pacote sem a tabela, ou um trecho sem ela, fica como está.
 */
import { useEffect, useState } from 'react'
import { executar } from '../banco/cliente'
import { tabelaDoComum } from '../banco/consultas'
import type { TrechoEmItalico } from './italico'

export interface LetraDoLivro {
  pt: readonly TrechoEmItalico[]
  original: readonly TrechoEmItalico[]
}
const NENHUMA: LetraDoLivro = { pt: [], original: [] }

export async function letraDoLivro(trechoId: string): Promise<LetraDoLivro> {
  if (!(await tabelaDoComum('letra_do_livro'))) return NENHUMA
  const linhas = await executar<{ lingua: string; inicio: number; fim: number; letra: string }>(
    'SELECT lingua, inicio, fim, letra FROM main.letra_do_livro WHERE passage = $id ORDER BY lingua, inicio',
    { $id: trechoId },
  )
  if (linhas.length === 0) return NENHUMA
  const de = (pt: boolean) =>
    linhas.filter((l) => (l.lingua === 'pt') === pt).map((l): TrechoEmItalico => (l.letra === 'b' ? { inicio: l.inicio, fim: l.fim, negrito: true } : { inicio: l.inicio, fim: l.fim }))
  return { pt: de(true), original: de(false) }
}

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
