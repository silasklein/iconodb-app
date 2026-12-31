/**
 * A miniatura de um objeto nas grades (grupo, busca, coleções, sugestões, mapa): sempre a primeira imagem da página dele (pedido do
 * usuário, 31/12/2026; ./capa.ts). `caminho` é a dessa primeira na ordem padrão, que o banco já deu com o resumo; se o usuário mudou
 * alguma coisa nas imagens do objeto (a ordem, as removidas, as dele, as do objeto SKC ligado), vale a primeira que ele vê na página.
 */
import { Miniatura, MSG_IMAGEM_OFFLINE } from '../ui/Miniatura'
import { useCapaDoObjeto } from './capa'
import { useUrlDoUsuario } from './urls'

interface Props {
  /** O número do objeto (ou o id de um objeto SKC). */
  numero: string
  /** A miniatura do pacote (o caminho), ou null. */
  caminho: string | null
  alt: string
  /** O selo que o livro em capítulos descreve só em texto (tela 2 da Nunn): «sem figura no livro», tracejado, no lugar da miniatura. */
  semFigura?: boolean
  /** As capas das Coleções só mostram desenhos (pedido do usuário, 23/12/2026): a peça que abre numa foto fica com `caminho`. */
  soDesenho?: boolean
}

export function MiniaturaDoObjeto({ numero, caminho, alt, semFigura = false, soDesenho = false }: Props) {
  const capa = useCapaDoObjeto(numero)
  if (capa === undefined) return <span className="miniatura-aviso" aria-hidden="true" />
  if (capa === 'padrao' || (soDesenho && capa?.modo !== 'traco')) {
    return semFigura && !caminho ? <span className="sem-figura-cartao">sem figura no livro</span> : <Miniatura caminho={caminho} alt={alt} />
  }
  if (!capa) return semFigura ? <span className="sem-figura-cartao">sem figura no livro</span> : <Miniatura caminho={null} alt={alt} />
  return capa.tipo === 'usuario' ? <MiniaturaDoUsuario id={capa.id} alt={alt} /> : <Miniatura caminho={capa.caminho} alt={alt} />
}

/** A miniatura de uma imagem do usuário (também na lista de «Ordenar as imagens»). */
export function MiniaturaDoUsuario({ id, alt }: { id: string; alt: string }) {
  const r = useUrlDoUsuario(id, 'miniatura')
  if (r.estado === 'ok') return <img className="miniatura-imagem" src={r.url} alt={alt} decoding="async" />
  if (r.estado === 'carregando') return <span className="miniatura-aviso" aria-hidden="true" />
  return <span className="miniatura-aviso">{r.estado === 'ausente' ? 'Imagem ainda não enviada pelo outro aparelho' : MSG_IMAGEM_OFFLINE}</span>
}
