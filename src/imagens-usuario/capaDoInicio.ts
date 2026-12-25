/**
 * A capa do Início (pedido do usuário, 25/12/2026): a peça sorteada aparece com a imagem que ele pôs em primeiro lugar («Ordenar as
 * imagens»), ou com a imagem dele marcada como principal, e não com a de sempre. O Início só mostra desenhos de traço (pedido dele,
 * 18/12/2026): a peça cuja primeira imagem é uma foto fica fora do sorteio daquela vez.
 */
import { useEffect, useState } from 'react'
import { imagemDoPacotePeloId, numerosDosItens } from '../banco/consultas'
import { estadoCarregado, type Estado } from '../usuario/estado'
import { capaDaMinhaPublicacao, miniaturaDaImagemDoPacote, ocultasDoObjeto, primeiraDaOrdem, type CapaDaOrdem } from './ordem'
import { imagensDoObjeto, principalDoObjeto } from './registro'

/** Uma capa do sorteio: a miniatura de sempre e a peça que ela abre. */
export interface CapaSorteada {
  miniatura: string
  item: string
}

/** A imagem que esta peça mostra no Início; null se ela fica de fora. */
async function imagemDaPeca(estado: Estado, numero: string, miniatura: string): Promise<CapaDaOrdem> {
  if (capaDaMinhaPublicacao(estado, numero, miniatura)) return { tipo: 'pacote', caminho: miniatura }
  const primeira = primeiraDaOrdem(estado, numero) ?? principalDoObjeto(estado, numero)?.id ?? null
  if (primeira?.startsWith('IM-')) return imagensDoObjeto(estado, numero).find((i) => i.id === primeira)?.tipo === 'traco' ? { tipo: 'usuario', id: primeira } : null
  const escolhida = primeira ? await imagemDoPacotePeloId(primeira) : null
  if (escolhida) return escolhida.modo === 'traco' ? { tipo: 'pacote', caminho: escolhida.miniatura } : null
  // sem escolha (ou com uma que o pacote não tem mais): a de sempre, se ele não a tirou da peça
  const tiradas = await Promise.all(ocultasDoObjeto(estado, numero).filter((id) => !id.startsWith('IM-')).map(miniaturaDaImagemDoPacote))
  return tiradas.includes(miniatura) ? null : { tipo: 'pacote', caminho: miniatura }
}

/** A primeira peça de `capas` (já na ordem do sorteio) que tem o que mostrar, com a imagem dela; null enquanto procura ou se nenhuma tem. */
export function useCapaDoInicio(capas: readonly CapaSorteada[] | null): { item: string; imagem: NonNullable<CapaDaOrdem> } | null {
  const [capa, setCapa] = useState<{ item: string; imagem: NonNullable<CapaDaOrdem> } | null>(null)
  useEffect(() => {
    if (!capas) return
    let vivo = true
    void (async () => {
      const estado = await estadoCarregado()
      for (const c of capas) {
        const numero = (await numerosDosItens([c.item])).get(c.item)!
        const imagem = await imagemDaPeca(estado, numero, c.miniatura)
        if (!vivo) return
        if (imagem) return setCapa({ item: c.item, imagem })
      }
    })().catch(() => undefined) // é enfeite: sem ela, o Início continua inteiro
    return () => {
      vivo = false
    }
  }, [capas])
  return capa
}
