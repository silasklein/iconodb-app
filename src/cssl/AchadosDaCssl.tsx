/**
 * Os registros da CSSL achados na Busca (pelo identificador ou pelo DOI): cada um leva à página do objeto a que se liga;
 * o registro só citado num § (sem objeto) leva ao DOI.
 */
import { LinkComOrigem } from '../app/OrigemDosLinks'
import { Miniatura } from '../ui/Miniatura'
import type { AchadoCssl } from './consultas'
import './AchadosDaCssl.css'

export function AchadosDaCssl({ achados }: { achados: readonly AchadoCssl[] }) {
  return (
    <section className="busca-cssl" aria-labelledby="busca-cssl-titulo">
      <div className="busca-contagem">
        <h2 id="busca-cssl-titulo">Na CSSL</h2>
        <span>{achados.length.toLocaleString('pt-BR')}</span>
      </div>
      <ul className="busca-cssl-lista">
        {achados.map((a) => (
          <li key={a.uuid} className="busca-cssl-linha">
            {a.miniatura && (
              <span className="busca-cssl-miniatura">
                <Miniatura caminho={a.miniatura} alt="" />
              </span>
            )}
            <span className="busca-cssl-texto">
              {a.objeto ? (
                <LinkComOrigem className="hit" to={`/item/${encodeURIComponent(a.objeto)}`}>
                  {a.identificador}
                </LinkComOrigem>
              ) : a.doi ? (
                <a href={a.doi} target="_blank" rel="noopener noreferrer">
                  {a.identificador}
                </a>
              ) : (
                a.identificador
              )}
              <span className="busca-cssl-detalhe">{a.objeto ? <span className="codigo">{a.objeto}</span> : 'só citado no texto'}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
