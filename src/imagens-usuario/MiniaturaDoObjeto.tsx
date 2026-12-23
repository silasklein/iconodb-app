/**
 * A miniatura de um objeto nas grades (grupo, busca, coleções, sugestões). A ordem das imagens escolhida pela pessoa
 * (27/11/2026) vem primeiro: a primeira dela é a capa. Sem ordem, "Usar como principal" (decisão 33): se o objeto tem uma
 * imagem do usuário marcada como principal, ela é a capa; senão, a miniatura do livro. A peça lida numa publicação do próprio
 * usuário mostra o desenho do artigo (23/12/2026), até ele escolher outro lugar para esse desenho.
 */
import { useCallback } from 'react'
import { useEstado, type Estado } from '../usuario/estado'
import { Miniatura, MSG_IMAGEM_OFFLINE } from '../ui/Miniatura'
import { capaDaMinhaPublicacao, useCapaDaOrdem } from './ordem'
import { principalDoObjeto } from './registro'
import { useUrlDoUsuario } from './urls'

interface Props {
  /** O número do objeto (ou o id de um objeto SKC). */
  numero: string
  /** A miniatura do livro (caminho no pacote), ou null. */
  caminho: string | null
  alt: string
  /** O selo que o livro em capítulos descreve só em texto (tela 2 da Nunn): «sem figura no livro», tracejado, no lugar da miniatura. */
  semFigura?: boolean
}

export function MiniaturaDoObjeto({ numero, caminho, alt, semFigura = false }: Props) {
  const principal = useEstado(useCallback((e: Estado) => principalDoObjeto(e, numero), [numero]))
  const capa = useCapaDaOrdem(numero)
  const doMeuArtigo = useEstado(useCallback((e: Estado) => capaDaMinhaPublicacao(e, numero, caminho), [numero, caminho]))
  if (doMeuArtigo) return <Miniatura caminho={caminho} alt={alt} />
  if (capa === undefined) return <span className="miniatura-aviso" aria-hidden="true" />
  if (capa?.tipo === 'usuario') return <MiniaturaDoUsuario id={capa.id} alt={alt} />
  if (capa?.tipo === 'pacote') return <Miniatura caminho={capa.caminho} alt={alt} />
  if (!principal && semFigura && !caminho) return <span className="sem-figura-cartao">sem figura no livro</span>
  if (!principal) return <Miniatura caminho={caminho} alt={alt} />
  return <MiniaturaDoUsuario id={principal.id} alt={alt} />
}

/** A miniatura de uma imagem do usuário (também na lista de «Ordenar as imagens»). */
export function MiniaturaDoUsuario({ id, alt }: { id: string; alt: string }) {
  const r = useUrlDoUsuario(id, 'miniatura')
  if (r.estado === 'ok') return <img className="miniatura-imagem" src={r.url} alt={alt} decoding="async" />
  if (r.estado === 'carregando') return <span className="miniatura-aviso" aria-hidden="true" />
  return <span className="miniatura-aviso">{r.estado === 'ausente' ? 'Imagem ainda não enviada pelo outro aparelho' : MSG_IMAGEM_OFFLINE}</span>
}
