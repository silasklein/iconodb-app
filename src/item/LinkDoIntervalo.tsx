import { useRef, useState } from 'react'
import { useHref } from 'react-router'
import { pecasEntre, resumosDosObjetos } from '../banco/consultas'
import { useCarregar } from '../ui/useCarregar'
import { FolhaDePecas, type PecaDaFolha } from './FolhaDePecas'
import type { IntervaloDePecas } from './intervalos'

/**
 * O intervalo citado no texto de um livro («437–441»): um link só, com o ícone que diz que abre mais de uma peça, e a folha com
 * todas elas (passo 2 do plano geral, 23/12/2026). É um `<a>` que faz de botão, e não um `<button>`: este não corre na linha do
 * texto (a quebra vinha antes dele, e o «(» ficava sozinho no fim da linha), e aquele abre a primeira peça noutra aba (Ctrl/⌘).
 * `data-b`: a posição no texto, para a seleção das hipóteses (src/hipoteses).
 */
export function LinkDoIntervalo({ texto, rotulo, intervalo, className, b }: { texto: string; rotulo: string; intervalo: IntervaloDePecas; className: string; b?: number }) {
  const [aberta, setAberta] = useState(false)
  const botao = useRef<HTMLAnchorElement>(null)
  const primeira = useHref(`/item/${encodeURIComponent(intervalo.pecas[0]!.objeto)}`)
  // o ícone não se separa do último número quando a linha quebra
  const corte = Math.max(0, texto.length - (/\S+$/u.exec(texto)?.[0].length ?? 0))
  return (
    <>
      <a
        ref={botao}
        href={primeira}
        role="button"
        className={`${className} link-intervalo`}
        aria-haspopup="dialog"
        aria-expanded={aberta}
        aria-label={rotulo}
        data-b={b}
        data-b-fim={b === undefined ? undefined : b + texto.length}
        onClick={(e) => {
          e.stopPropagation()
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          setAberta(true)
        }}
        onKeyDown={(e) => {
          if (e.key !== ' ') return
          e.preventDefault()
          setAberta(true)
        }}
      >
        {texto.slice(0, corte)}
        <span className="link-intervalo-fim">
          {texto.slice(corte)}
          <svg className="link-intervalo-icone" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            <path d="M0 0h5v5H0zM7 0h5v5H7zM0 7h5v5H0zM7 7h5v5H7z" />
          </svg>
        </span>
      </a>
      {aberta && <FolhaDoTexto intervalo={intervalo} aoFechar={() => setAberta(false)} devolverFoco={() => botao.current} />}
    </>
  )
}

function FolhaDoTexto({ intervalo, aoFechar, devolverFoco }: { intervalo: IntervaloDePecas; aoFechar: () => void; devolverFoco: () => HTMLElement | null }) {
  const chave = `${intervalo.titulo}|${intervalo.pecas.map((p) => p.objeto).join(',')}`
  // na CSSL só as pontas vêm com o texto: o meio sai do banco; sem achar, ficam as pontas
  const todas = useCarregar(() => (intervalo.soAsPontas ? pecasEntre(intervalo.pecas[0]!, intervalo.pecas.at(-1)!) : Promise.resolve(intervalo.pecas)), chave)
  const pecas = todas.fase === 'ok' ? todas.dados : intervalo.pecas
  const resumos = useCarregar(() => (todas.fase === 'ok' ? resumosDosObjetos(todas.dados.map((p) => p.objeto)) : Promise.resolve([])), `${chave}|${todas.fase}`)
  const por = new Map((resumos.fase === 'ok' ? resumos.dados : []).map((r) => [r.numero, r]))
  const lista: PecaDaFolha[] = pecas.map((p) => {
    const r = por.get(p.objeto)
    return { chave: p.objeto, numero: p.objeto, citada: p.rotulo, rota: `/item/${encodeURIComponent(p.objeto)}`, ref: p.objeto, miniatura: r?.miniatura ?? null, semFigura: r?.semFigura }
  })
  return <FolhaDePecas titulo={intervalo.titulo} pecas={lista} aoFechar={aoFechar} devolverFoco={devolverFoco} />
}
