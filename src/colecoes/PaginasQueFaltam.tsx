import { Fragment } from 'react'
import { Link } from 'react-router'
import { paginasQueFaltam } from '../banco/consultas'
import { lugarDoTrecho } from '../banco/leitura'
import { useCarregar } from '../ui/useCarregar'
import './PaginasQueFaltam.css'

/**
 * «Faltam no PDF: p. 29 · p. 158 · pp. 404–405» na página do livro (pedido do usuário de 1/1/2027, 17:08: a nota, até ele ter as
 * páginas). Cada uma leva ao lugar do texto, ou à peça, onde a falta está marcada. Nos outros livros, nada.
 */
export function PaginasQueFaltam({ sigla, volume }: { sigla: string; volume: string }) {
  const carga = useCarregar(async () => {
    const paginas = await paginasQueFaltam(sigla, volume)
    return Promise.all(paginas.map(async (p) => ({ ...p, rota: p.peca ? `/item/${encodeURIComponent(p.peca)}` : p.trecho ? ((await lugarDoTrecho(sigla, p.trecho, null))?.rota ?? null) : null })))
  }, `${sigla}|${volume}`)
  if (carga.fase !== 'ok' || carga.dados.length === 0) return null
  return (
    <p className="obra-faltas">
      {carga.dados.length === 1 && !/[–-]/.test(carga.dados[0]!.paginas) ? 'Falta no PDF: ' : 'Faltam no PDF: '}
      {carga.dados.map((p, i) => {
        const nome = `${/[–-]/.test(p.paginas) ? 'pp.' : 'p.'}\u00a0${p.paginas}`
        return (
          <Fragment key={p.paginas}>
            {i > 0 && ' · '}
            {p.rota ? (
              <Link to={p.rota} title={p.oQue} aria-label={`${nome}: ${p.oQue}`}>
                {nome}
              </Link>
            ) : (
              <span title={p.oQue}>{nome}</span>
            )}
          </Fragment>
        )
      })}
    </p>
  )
}
