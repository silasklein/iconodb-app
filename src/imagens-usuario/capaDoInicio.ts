/**
 * A capa do Início: a peça sorteada aparece com a primeira imagem da página dela, com a ordem do usuário, sem as que ele removeu e com
 * as dele (pedidos de 25/12 e de 31/12/2026; ./capa.ts). O Início só mostra desenhos de traço (pedido dele, 18/12/2026): a peça que
 * abre numa foto fica fora do sorteio daquela vez.
 */
import { useEffect, useState } from 'react'
import { numerosDosItens } from '../banco/consultas'
import { estadoCarregado } from '../usuario/estado'
import { type Capa, capaDoObjeto } from './capa'

/** Uma capa do sorteio: a peça que ela abre. */
export interface CapaSorteada {
  item: string
}

/** A primeira peça de `capas` (já na ordem do sorteio) que abre num desenho, com a imagem dela; null enquanto procura ou se nenhuma abre. */
export function useCapaDoInicio(capas: readonly CapaSorteada[] | null): { item: string; imagem: Capa } | null {
  const [capa, setCapa] = useState<{ item: string; imagem: Capa } | null>(null)
  useEffect(() => {
    if (!capas) return
    let vivo = true
    void (async () => {
      const estado = await estadoCarregado()
      for (const c of capas) {
        const numero = (await numerosDosItens([c.item])).get(c.item)!
        const imagem = await capaDoObjeto(estado, numero)
        if (!vivo) return
        if (imagem?.modo === 'traco') return setCapa({ item: c.item, imagem })
      }
    })().catch(() => undefined) // é enfeite: sem ela, o Início continua inteiro
    return () => {
      vivo = false
    }
  }, [capas])
  return capa
}
