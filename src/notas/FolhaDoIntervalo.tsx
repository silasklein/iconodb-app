import { useMemo } from 'react'
import { resumosDosObjetos } from '../banco/consultas'
import type { ObjetoResumo } from '../banco/tipos'
import { resumoDeObjetoSkc } from '../colecoes/objetosSkc'
import { FolhaDePecas, type PecaDaFolha } from '../item/FolhaDePecas'
import { useCarregar } from '../ui/useCarregar'
import { estadoAtual } from '../usuario/estado'
import { chaveDaFonte } from './citacoes'
import type { ObjetoCitado } from './fontesCitadas'
import { useFontesCitadas } from './useCitacoes'
import './Citacoes.css'

interface Props {
  obra: string
  de: number
  ate: number
  aoFechar: () => void
  /** O intervalo que abriu a folha: o foco volta para ele. */
  devolverFoco: () => HTMLElement | null
}

/**
 * A folha de um intervalo citado numa nota (decisão 40): "TESTE I: 1–3" mostra os objetos dele na mesma folha dos intervalos dos
 * livros (`FolhaDePecas`, 23/12/2026); um número que não existe aparece com "?" e sem link.
 */
export function FolhaDoIntervalo({ obra, de, ate, aoFechar, devolverFoco }: Props) {
  const refs = useMemo(() => Array.from({ length: ate - de + 1 }, (_, i) => ({ obra, numero: de + i })), [obra, de, ate])
  const resolvidos = useFontesCitadas(refs)
  const doLivro = [...new Set([...resolvidos.values()].flatMap((o) => (o && !o.skc ? [o.numero] : [])))]
  const resumos = useCarregar(() => resumosDosObjetos(doLivro), doLivro.join('|'))
  const resumoDe = (o: ObjetoCitado): ObjetoResumo | null => {
    if (o.skc) {
      const r = estadoAtual().registro('objeto', o.skc)
      return r ? resumoDeObjetoSkc(r) : null
    }
    return resumos.fase === 'ok' ? (resumos.dados.find((r) => r.numero === o.numero) ?? null) : null
  }
  const pecas: PecaDaFolha[] = refs.map((r) => {
    const chave = chaveDaFonte(r.obra, r.numero)
    const o = resolvidos.get(chave)
    const citada = `${r.obra}: ${r.numero}`
    if (!o) return { chave, numero: null, citada, rota: null, ref: null, miniatura: null, esperando: o === undefined }
    const resumo = resumoDe(o)
    return { chave, numero: o.numero, citada, rota: o.rota, ref: o.skc ?? o.numero, miniatura: resumo?.miniatura ?? null }
  })
  return <FolhaDePecas titulo={`${obra}: ${de}–${ate}`} pecas={pecas} aoFechar={aoFechar} devolverFoco={devolverFoco} />
}
