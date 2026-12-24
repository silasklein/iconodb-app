import { useId, useState } from 'react'
import type { Faceta } from '../busca/consulta'
import { Icon, type IconName } from '../ui/Icon'
import { useSanfona } from '../ui/sanfonas'
import './Facetas.css'

const VISIVEIS = 5
/** O ícone de cada grupo (plano 3): os das seções, quando o grupo é o mesmo assunto. */
const ICONE: Record<Faceta['chave'], IconName> = {
  termo: 'glossario',
  publicacao: 'bibliografia',
  periodo: 'periodos',
  sitio: 'sitios',
  classe: 'classe',
  papel: 'inscricao',
  elemento: 'teoforico',
  nivel: 'niveis',
  modalidade: 'modalidade',
  certeza: 'sitioIncerto',
}

interface Props {
  facetas: Faceta[]
  /** Liga ou desliga um valor de filtro. */
  aoAlternar: (chave: Faceta['chave'], valor: string) => void
}

/**
 * Filtros por faceta: caixas de marcar com a contagem (PC-Busca.dc.html). Dentro de uma faceta, OU. Cada faceta abre e fecha
 * (sanfona, 18/12/2026): «Termo» e a que tem filtro ativo começam abertas; a escolha fica lembrada neste aparelho.
 */
export function Facetas({ facetas, aoAlternar }: Props) {
  return (
    <>
      {facetas.map((f) => (
        <GrupoDeFaceta key={f.chave} faceta={f} aoAlternar={aoAlternar} />
      ))}
    </>
  )
}

function GrupoDeFaceta({ faceta: f, aoAlternar }: { faceta: Faceta; aoAlternar: Props['aoAlternar'] }) {
  const ativas = f.opcoes.filter((o) => o.ativa)
  const [aberta, alternar] = useSanfona(`filtro:${f.chave}`, f.chave === 'termo' || ativas.length > 0)
  const [todas, setTodas] = useState(false)
  const corpo = useId()
  const visiveis = todas ? f.opcoes : f.opcoes.filter((o, i) => i < VISIVEIS || o.ativa)
  const escondidas = f.opcoes.length - visiveis.length
  // Fechada, o grupo diz o que está marcado nele (o filtro continua valendo).
  const resumo = ativas.map((o) => o.rotulo).join(', ')
  return (
    <fieldset className="faceta">
      <legend>
        <button type="button" className="faceta-topo" aria-expanded={aberta} aria-controls={corpo} onClick={alternar}>
          <span className="faceta-icone">
            <Icon name={ICONE[f.chave]} size={20} />
          </span>
          <span className="faceta-titulo">{f.rotulo}</span>
          {!aberta && resumo && <span className="faceta-resumo">{resumo}</span>}
          <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />
        </button>
      </legend>
      <div id={corpo} className="faceta-corpo" hidden={!aberta}>
        {visiveis.map((o) => (
          <label className={`faceta-opcao${o.n === 0 && !o.ativa ? ' faceta-zero' : ''}`} key={o.valor}>
            <span className="faceta-nome">
              <input type="checkbox" checked={o.ativa} onChange={() => aoAlternar(f.chave, o.valor)} />
              <span>{o.rotulo}</span>
            </span>
            <span className="faceta-n codigo">{o.n.toLocaleString('pt-BR')}</span>
          </label>
        ))}
        {(escondidas > 0 || (todas && f.opcoes.length > VISIVEIS)) && (
          <button type="button" className="faceta-mais" aria-expanded={todas} onClick={() => setTodas((t) => !t)}>
            {todas ? 'Mostrar menos' : `Mais ${escondidas}`}
          </button>
        )}
      </div>
    </fieldset>
  )
}
