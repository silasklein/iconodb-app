/**
 * Onde fica cada sítio, para a busca (proposta de 26/12/2026: a região e o mapa do resultado): o nome, a coordenada e a região de agora,
 * como a lista dos Sítios os mostra (`juntar`): a correção da pessoa vale por cima do livro, e o que falta ao destino de uma mescla vem do
 * absorvido. Sem React.
 */
import type { SitioResumo } from '../banco/tipos'
import { dadosDoDestino } from './contagem'
import { correcoesDosSitios, sitiosSkc } from './doUsuario'
import type { Resolucao } from './resolucao'
import type { SitiosDoPacote } from './pacote'
import type { Estado } from '../usuario/estado'
import { CHAVE_SEM_COORDENADA, regiaoDe } from './regioes'

export interface Lugar {
  lat: number | null
  lon: number | null
  /** O id da região (regioes.ts), ou «sem-coordenada». */
  regiao: string
  aproximada: boolean
  doUsuario: boolean
}

const SEM_LUGAR: Lugar = { lat: null, lon: null, regiao: CHAVE_SEM_COORDENADA, aproximada: false, doUsuario: false }

export function lugaresDosSitios(estado: Estado, livro: SitiosDoPacote | null, resolucao: Resolucao, redirecionados: Parameters<typeof correcoesDosSitios>[1]): (id: string) => Lugar {
  const correcoes = correcoesDosSitios(estado, redirecionados, resolucao)
  const skc = new Map(sitiosSkc(estado, redirecionados).map((s) => [s.id, s] as const))
  const guardados = new Map<string, Lugar>()
  const dadosDe = (id: string) => {
    const s: SitioResumo | undefined = livro?.get(id)
    const c = s ? correcoes.get(id) : skc.get(id)
    const doLivro = s && s.lat !== null && s.lon !== null ? { lat: s.lat, lon: s.lon } : null
    return { coordenada: c?.coordenada ?? doLivro, regiao: null, pais: null, nota: null }
  }
  return (id) => {
    let l = guardados.get(id)
    if (!l) {
      const { coordenada } = dadosDoDestino(resolucao, id, dadosDe)
      const s = livro?.get(id)
      l = coordenada
        ? { ...coordenada, regiao: regiaoDe(coordenada.lat, coordenada.lon), aproximada: !!s?.aproximada && coordenada.lat === s.lat && coordenada.lon === s.lon, doUsuario: skc.has(id) }
        : SEM_LUGAR
      guardados.set(id, l)
    }
    return l
  }
}
