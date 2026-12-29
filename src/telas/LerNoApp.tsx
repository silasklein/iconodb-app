import { Link } from 'react-router'
import { obraNoApp } from '../banco/consultas'
import { Icon } from '../ui/Icon'
import { useCarregar } from '../ui/useCarregar'
import { chaveDaObra, rotuloDaObra } from './obras'

/**
 * A obra que o app tem para ler (29/12/2026): o botão abre o livro nas Coleções, ou o capítulo (os artigos de Beck reunidos no volume de 2002, citados nos outros
 * livros pela publicação original). Nada nas outras.
 */
export function LerNoApp({ obraId }: { obraId: string }) {
  const carga = useCarregar(() => obraNoApp(obraId), obraId)
  const o = carga.fase === 'ok' ? carga.dados : null
  if (!o) return null
  const livro = rotuloDaObra(o.sigla, o.volume)
  return (
    <div className="detalhe-fila">
      <Link
        className="detalhe-botao"
        to={o.capitulo ? `/grupo/${encodeURIComponent(o.capitulo.id)}` : `/colecoes?obra=${encodeURIComponent(chaveDaObra(o.sigla, o.volume))}`}
        aria-label={o.capitulo ? `Ler no app: ${livro}, ${o.capitulo.titulo}` : `Ler no app: ${livro}`}
      >
        <Icon name="livro" size={18} />
        Ler em {livro}
      </Link>
    </div>
  )
}
