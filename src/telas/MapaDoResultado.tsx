/**
 * O resultado da busca no mapa (26/12/2026): um ponto por lugar, do tamanho do número de objetos achados ali. É o mapa dos
 * Sítios, com os objetos desta busca. Tocar num ponto mostra-os; «Ver estes N objetos» estreita a busca ao lugar. Os que não
 * estão no mapa (sem sítio, sem coordenada, ou a oeste do recorte) ficam contados ao lado, e abrem numa lista.
 */
import { forwardRef, lazy, Suspense, useMemo, useState } from 'react'
import { LinkComOrigem } from '../app/OrigemDosLinks'
import type { ObjetoResumo } from '../banco/tipos'
import { SEM_VALOR, type ResultadoDaBusca } from '../busca/consulta'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { agruparPontos, cabeNoMapa, type PontoDoMapa, type SitioNoMapa } from '../sitios/mapa'
import { CHAVE_SEM_COORDENADA, nomeDaRegiao } from '../sitios/regioes'
import { Icon } from '../ui/Icon'
import { numeroPtBr, textoDeObjetos } from '../ui/numero'
import '../sitios/CartaoDoPonto.css'
import './MapaDoResultado.css'

const Mapa = lazy(() => import('../sitios/Mapa'))
const NENHUM: ReadonlySet<string> = new Set()

interface Props {
  resultado: ResultadoDaBusca
  /** O resumo de cada objeto do resultado, pelo número. */
  resumos: ReadonlyMap<string, ObjetoResumo>
  computador: boolean
  estadoDoCartao: (numero: string) => unknown
  regioesAtivas: ReadonlySet<string>
  aoAlternarRegiao: (id: string) => void
  /** Estreita a busca a estes sítios, e mostra a lista. */
  aoVerOsDe: (sitios: readonly string[]) => void
  /** A lista dos que não estão no mapa: os destes sítios (e «Sem sítio», «Sem coordenada»). */
  aoVerOsDeFora: (sitios: readonly string[]) => void
  /** A busca já está restrita a uns sítios ou regiões? */
  comSitio: boolean
}

export function MapaDoResultado({ resultado, resumos, computador, estadoDoCartao, regioesAtivas, aoAlternarRegiao, aoVerOsDe, aoVerOsDeFora, comSitio }: Props) {
  const [selecionada, setSelecionada] = useState<string | null>(null)
  const [destaque, setDestaque] = useState<ReadonlySet<string>>(NENHUM)
  const lugares = useMemo(() => new Map((resultado.lugares ?? []).map((l) => [l.id, l] as const)), [resultado.lugares])
  const pontos = useMemo(
    () =>
      agruparPontos(
        [...lugares.values()].flatMap((l): SitioNoMapa[] =>
          l.lat === null || l.lon === null || !cabeNoMapa(l.lat, l.lon) ? [] : [{ id: l.id, nome: l.nome, lat: l.lat, lon: l.lon, objetos: l.numeros.length, regiao: l.regiao, doUsuario: l.doUsuario, aproximada: l.aproximada }],
        ),
      ),
    [lugares],
  )
  // o mapa reenquadra quando os lugares mudam (com o resultado novo, e não antes dele)
  const assinatura = useMemo(() => pontos.map((p) => p.chave).join('|'), [pontos])
  const noMapa = pontos.reduce((n, p) => n + p.objetos, 0)
  const fora = resultado.total - noMapa
  const deFora = () => {
    const todos = [...lugares.values()]
    const semCoordenada = todos.filter((l) => l.lat === null || l.lon === null)
    const alem = todos.filter((l) => l.lat !== null && l.lon !== null && !cabeNoMapa(l.lat, l.lon))
    const semSitio = resultado.total > todos.reduce((n, l) => n + l.numeros.length, 0)
    // com um sítio já escolhido, só os dele; senão, «Sem coordenada» por todos
    return [...(semSitio ? [SEM_VALOR] : []), ...(comSitio ? semCoordenada.map((l) => l.id) : semCoordenada.length > 0 ? [CHAVE_SEM_COORDENADA] : []), ...alem.map((l) => l.id)]
  }
  return (
    <>
      <p className="mapa-resultado-conta">
        <span>
          {numeroPtBr(noMapa)} em {pontos.length === 1 ? '1 lugar' : `${numeroPtBr(pontos.length)} lugares`}
        </span>
        {fora > 0 && (
          <button type="button" className="busca-link" onClick={() => aoVerOsDeFora(deFora())}>
            {numeroPtBr(fora)} fora do mapa
          </button>
        )}
      </p>
      <div className="mapa-resultado">
        <Suspense fallback={<p className="mapa-carregando" role="status">Carregando o mapa…</p>}>
          <Mapa
            pontos={pontos}
            selecionada={selecionada}
            aoSelecionar={setSelecionada}
            destaque={destaque}
            aoDestacar={(ids) => setDestaque(ids ?? NENHUM)}
            foco={null}
            regioesAtivas={regioesAtivas}
            aoAlternarRegiao={aoAlternarRegiao}
            computador={computador}
            assinatura={assinatura}
            cartao={(p) => (
              <CartaoDoResultado {...p} numeros={p.ponto.sitios.flatMap((s) => lugares.get(s.id)?.numeros ?? [])} resumos={resumos} estadoDoCartao={estadoDoCartao} aoVer={() => aoVerOsDe(p.ponto.sitios.map((s) => s.id))} />
            )}
          />
        </Suspense>
      </div>
    </>
  )
}

interface CartaoProps {
  ponto: PontoDoMapa
  computador: boolean
  aoFechar: () => void
  numeros: readonly string[]
  resumos: ReadonlyMap<string, ObjetoResumo>
  estadoDoCartao: (numero: string) => unknown
  aoVer: () => void
}

/** O cartão de um ponto: só os objetos desta busca. */
const CartaoDoResultado = forwardRef<HTMLDivElement, CartaoProps>(function CartaoDoResultado({ ponto, computador, aoFechar, numeros, resumos, estadoDoCartao, aoVer }, ref) {
  const mostrados = numeros.slice(0, computador ? 8 : 24)
  const Titulo = computador ? 'span' : 'h2'
  return (
    <div ref={ref} className={`cartao-ponto${computador ? ' cartao-ponto-flutuante' : ' cartao-ponto-folha'}`} role="dialog" aria-label={`Lugar selecionado: ${ponto.nome}`}>
      {!computador && <span className="cartao-ponto-alca" aria-hidden="true" />}
      <div className="cartao-ponto-topo">
        <div className="cartao-ponto-titulos">
          <Titulo className="cartao-ponto-nome">{ponto.nome}</Titulo>
          <span className="cartao-ponto-sub">
            {nomeDaRegiao(ponto.sitios[0]!.regiao)} · {textoDeObjetos(numeros.length)}
          </span>
        </div>
        <button type="button" className="cartao-ponto-fechar" aria-label="Fechar" data-tip={computador ? 'Fechar (Esc)' : 'Fechar'} aria-keyshortcuts="Escape" onClick={aoFechar}>
          <Icon name="fechar" size={18} />
        </button>
      </div>
      <div className="cartao-ponto-sitio">
        <ul className="cartao-ponto-miniaturas" aria-label={`Objetos de ${ponto.nome} nesta busca`}>
          {mostrados.map((n) => {
            const o = resumos.get(n)
            return (
              <li key={n}>
                <LinkComOrigem className="cartao-ponto-miniatura" to={`/item/${encodeURIComponent(n)}`} state={estadoDoCartao(n)} aria-label={`Abrir ${n}`}>
                  <span className="cartao-ponto-imagem">
                    <MiniaturaDoObjeto numero={o?.skc ? o.itemId : n} caminho={o?.miniatura ?? null} alt="" />
                  </span>
                  {!computador && <span className="cartao-ponto-codigo">{n}</span>}
                </LinkComOrigem>
              </li>
            )
          })}
        </ul>
        <button type="button" className="cartao-ponto-abrir cartao-resultado-ver" data-abrir="" onClick={aoVer}>
          {numeros.length === 1 ? 'Ver este objeto' : `Ver estes ${numeroPtBr(numeros.length)} objetos`}
        </button>
      </div>
    </div>
  )
})
