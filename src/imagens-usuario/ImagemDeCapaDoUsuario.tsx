import { useUrlDoUsuario } from './urls'

/** A capa grande (do Início e do grupo) quando a primeira imagem da peça é uma do usuário. */
export function ImagemDeCapaDoUsuario({ id }: { id: string }) {
  const r = useUrlDoUsuario(id, 'miniatura')
  return r.estado === 'ok' ? <img className="imagem-capa" src={r.url} alt="" decoding="async" /> : null
}
