import { Link } from 'react-router'
import type { ParecidoNoGlossario } from './doUsuario'
import './Glossario.css'

/**
 * "Possível duplicado" na página de um verbete (do usuário ou do livro): com quem pode ser o mesmo termo, com links. O texto
 * fala conforme os verbetes envolvidos: um verbete seu se exclui ou se renomeia; um do livro só se renomeia.
 */
export function AvisoDeDuplicado({ parecidos, doUsuario, aoMesclar }: { parecidos: readonly ParecidoNoGlossario[]; doUsuario: boolean; aoMesclar?: (outro: string) => void }) {
  if (parecidos.length === 0) return null
  const algumSeu = parecidos.some((p) => p.doUsuario)
  const lista = parecidos.map((d, i) => (
    <span key={d.id}>
      {i > 0 && ', '}
      <Link to={`/verbete/${encodeURIComponent(d.id)}`}>{d.nome}</Link>
      {d.doUsuario ? ' (seu)' : ' (dos livros)'}
    </span>
  ))
  return (
    <aside role="note" aria-label="Possível duplicado" className="verbete-duplicado">
      <p>
        {doUsuario ? (
          <>
            Pode ser o mesmo termo que {lista}. Confira, e mescle os dois, exclua ou renomeie o seu; as hipóteses seguem com o nome que têm.
          </>
        ) : algumSeu ? (
          <>
            Tem a mesma forma que {lista}. Mescle os dois, renomeie um deles, ou exclua o seu: um verbete dos livros não se exclui.
          </>
        ) : (
          <>
            Tem a mesma forma que {lista}. Mescle os dois ou renomeie um deles: um verbete dos livros não se exclui.
          </>
        )}
      </p>
      {aoMesclar && (
        <p className="sitio-links">
          {parecidos.map((d) => (
            <button key={d.id} type="button" className="sitio-link-botao" onClick={() => aoMesclar(d.id)}>
              Mesclar com {d.nome} ({d.id})…
            </button>
          ))}
        </p>
      )}
    </aside>
  )
}
