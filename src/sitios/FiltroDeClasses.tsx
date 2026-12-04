import { useId, useState } from 'react'
import { CLASSES, rotuloDaClasse, type Classe } from '../banco/classes'
import { Icon } from '../ui/Icon'
import { numeroPtBr } from '../ui/numero'
import './FiltroDeRegioes.css'

interface Props {
  /** Quantos sítios têm objetos de cada classe (com os filtros de região e período, sem o de texto); null enquanto carregam. */
  contagens: ReadonlyMap<Classe, number> | null
  /** Quantos sítios há com os filtros de região e período; null enquanto carregam. */
  total: number | null
  ativas: ReadonlySet<Classe>
  aoAlternar: (c: Classe) => void
  aoLimpar: () => void
}

/**
 * O filtro por classe do artefato dos Sítios (pedido do usuário de 04/12/2026): como o de período, uma faixa recolhida que abre
 * as etiquetas (Selo, · estampar, · cilíndrico, Impressão, Estatueta…), com o número de sítios. Fechada, diz as classes
 * marcadas. As etiquetas se combinam (união) e cruzam com as regiões, os períodos e a busca; «Selo» vale também para os de
 * estampar e os cilíndricos. Uma classe sem sítio fica tracejada.
 */
export function FiltroDeClasses({ contagens, total, ativas, aoAlternar, aoLimpar }: Props) {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  const carregando = contagens === null || total === null
  const sitios = (n: number) => `${numeroPtBr(n)} ${n === 1 ? 'sítio' : 'sítios'}`
  const marcadas = CLASSES.filter((c) => ativas.has(c.codigo)).map((c) => rotuloDaClasse(c.codigo, true))
  return (
    <div className="periodos classes">
      <button
        type="button"
        className="periodos-botao hit"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={marcadas.length > 0 ? `Classe do artefato: ${marcadas.join(', ')}` : 'Classe do artefato'}
        onClick={() => setAberto((a) => !a)}
      >
        <span>
          Classe do artefato
          {marcadas.length > 0 && <span className="periodos-marcados"> · {marcadas.join(', ')}</span>}
        </span>
        <Icon name={aberto ? 'recolher' : 'adicionar'} size={18} />
      </button>
      <div id={id} className="regioes-filtro periodos-filtro" role="group" aria-label="Filtrar por classe do artefato" aria-busy={carregando || undefined} hidden={!aberto}>
        <button type="button" className="regiao-chip hit" aria-pressed={ativas.size === 0} aria-label={carregando ? 'Todas, carregando' : `Todas, ${sitios(total)}`} onClick={aoLimpar}>
          Todas
          {!carregando && <span className="regiao-chip-n">{numeroPtBr(total)}</span>}
        </button>
        {CLASSES.map((c) => {
          const n = contagens?.get(c.codigo) ?? 0
          const vazio = !carregando && n === 0
          const nome = rotuloDaClasse(c.codigo, true)
          return (
            <button
              key={c.codigo}
              type="button"
              className={`regiao-chip hit${vazio ? ' regiao-chip-vazia' : ''}${c.pai ? ' classe-chip-sub' : ''}`}
              aria-pressed={ativas.has(c.codigo)}
              aria-label={carregando ? nome : `${nome}, ${sitios(n)}`}
              data-classe={c.codigo}
              onClick={() => aoAlternar(c.codigo)}
            >
              {c.pai ? `· ${c.rotulo}` : c.rotulo}
              {!carregando && <span className="regiao-chip-n">{numeroPtBr(n)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
