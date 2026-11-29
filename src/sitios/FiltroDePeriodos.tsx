import { useId, useState } from 'react'
import { Icon } from '../ui/Icon'
import { numeroPtBr } from '../ui/numero'
import { nomeDoPeriodo, type CodigoDePeriodo } from '../objetos-skc/numeracao'
import { CODIGOS_DE_PERIODO } from './periodos'
import './FiltroDeRegioes.css'

interface Props {
  /** Quantos sítios têm objetos de cada período (com o filtro de região, sem o de texto); null enquanto os sítios carregam. */
  contagens: ReadonlyMap<CodigoDePeriodo, number> | null
  /** Quantos sítios há com o filtro de região; null enquanto carregam. */
  total: number | null
  ativos: ReadonlySet<CodigoDePeriodo>
  aoAlternar: (p: CodigoDePeriodo) => void
  aoLimpar: () => void
}

/**
 * O filtro de período dos Sítios (pedido do usuário de 29/11/2026): uma faixa recolhida «Período», que abre as etiquetas dos
 * períodos pelas siglas (NT … RO), na ordem cronológica, com o número de sítios. Fechada, diz os períodos marcados. As
 * etiquetas se combinam (união) e cruzam com as regiões e a busca; o nome do período vai na dica e no rótulo. Um período sem
 * sítio fica tracejado, como a região vazia.
 */
export function FiltroDePeriodos({ contagens, total, ativos, aoAlternar, aoLimpar }: Props) {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  const carregando = contagens === null || total === null
  const sitios = (n: number) => `${numeroPtBr(n)} ${n === 1 ? 'sítio' : 'sítios'}`
  const marcados = CODIGOS_DE_PERIODO.filter((p) => ativos.has(p))
  return (
    <div className="periodos">
      <button
        type="button"
        className="periodos-botao hit"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={marcados.length > 0 ? `Período: ${marcados.map(nomeDoPeriodo).join(', ')}` : 'Período'}
        onClick={() => setAberto((a) => !a)}
      >
        <span>
          Período
          {marcados.length > 0 && <span className="periodos-marcados"> · {marcados.join(', ')}</span>}
        </span>
        <Icon name={aberto ? 'recolher' : 'adicionar'} size={18} />
      </button>
      <div id={id} className="regioes-filtro periodos-filtro" role="group" aria-label="Filtrar por período" aria-busy={carregando || undefined} hidden={!aberto}>
        <button type="button" className="regiao-chip hit" aria-pressed={ativos.size === 0} aria-label={carregando ? 'Todos, carregando' : `Todos, ${sitios(total)}`} onClick={aoLimpar}>
          Todos
          {!carregando && <span className="regiao-chip-n">{numeroPtBr(total)}</span>}
        </button>
        {CODIGOS_DE_PERIODO.map((p) => {
          const n = contagens?.get(p) ?? 0
          const vazio = !carregando && n === 0
          const nome = nomeDoPeriodo(p)
          return (
            <button
              key={p}
              type="button"
              className={`regiao-chip hit${vazio ? ' regiao-chip-vazia' : ''}`}
              aria-pressed={ativos.has(p)}
              aria-label={carregando ? nome : `${nome}, ${sitios(n)}`}
              data-tip={nome}
              data-periodo={p}
              onClick={() => aoAlternar(p)}
            >
              {p}
              {!carregando && <span className="regiao-chip-n">{numeroPtBr(n)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
