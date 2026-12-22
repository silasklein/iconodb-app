import type { IconName } from './Icon'

/** As cinco seções do app, com o ícone de cada uma: a barra do computador e o Menu usam a mesma lista. */
export type Secao = 'colecoes' | 'glossario' | 'sitios' | 'bibliografia' | 'revisao'

export const SECOES: readonly { chave: Secao; icone: IconName; rotulo: string; atalho: string }[] = [
  { chave: 'colecoes', icone: 'colecoes', rotulo: 'Coleções', atalho: 'g c' },
  { chave: 'glossario', icone: 'glossario', rotulo: 'Glossário', atalho: 'g l' },
  { chave: 'sitios', icone: 'sitios', rotulo: 'Sítios', atalho: 'g s' },
  { chave: 'bibliografia', icone: 'bibliografia', rotulo: 'Bibliografia', atalho: 'g b' },
  { chave: 'revisao', icone: 'revisao', rotulo: 'Revisão', atalho: 'g r' },
]

/** A seção a que a tela pertence: Coleções vale também para os grupos, Glossário para os verbetes, e assim por diante. */
export function secaoDoCaminho(pathname: string): Secao | null {
  const primeiro = pathname.split('/')[1] ?? ''
  const mapa: Record<string, Secao> = {
    colecoes: 'colecoes',
    grupo: 'colecoes',
    glossario: 'glossario',
    verbete: 'glossario',
    sitios: 'sitios',
    sitio: 'sitios',
    bibliografia: 'bibliografia',
    obra: 'bibliografia',
    revisao: 'revisao',
  }
  return mapa[primeiro] ?? null
}
