import type { ObjetoResumo } from '../banco/tipos'
import type { estadoDoGrupo } from '../app/origem'
import { CartaoDeObjeto } from '../ui/CartaoDeObjeto'
import { numeroPtBr } from '../ui/numero'

/**
 * As peças que o texto cita, na página do capítulo ou da seção que não tem peça própria: a mesma grade em todos os livros (o IPIAO,
 * 23/12/2026; Figueras 2013, 28/12; todos, pedido do usuário de 29/12/2026, 09:17). Sem nenhuma, nada.
 */
export function PecasCitadas({ lista, estado, grande = false, dividida = false }: { lista: readonly ObjetoResumo[] | undefined; estado: ReturnType<typeof estadoDoGrupo>; grande?: boolean; /** Ao lado da lista das seções, no computador. */ dividida?: boolean }) {
  if (!lista?.length) return null
  return (
    <section className={dividida ? 'grupo-dividido-objetos' : 'grupo-objetos subcolecao-objetos'} aria-label="Peças citadas">
      <div className="grupo-objetos-topo">
        <h2>
          Peças citadas <span className="codigo">{numeroPtBr(lista.length)}</span>
        </h2>
      </div>
      <div className={dividida ? 'grupo-grade grupo-dividido-grade' : 'grupo-grade'}>
        {lista.map((o) => (
          <CartaoDeObjeto key={o.numero} objeto={o} grande={grande} state={estado} />
        ))}
      </div>
    </section>
  )
}
