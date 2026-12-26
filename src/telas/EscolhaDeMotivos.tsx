import { useMemo, useState, type ReactNode } from 'react'
import type { ResultadoDaBusca } from '../busca/consulta'
import { alternarFiltro, type Filtros } from '../busca/filtros'
import { tabelaDoPacote } from '../busca/fold'
import { motivosDeAgora, motivosPorFaceta, procurarMotivos, type OpcaoDeMotivo } from '../busca/motivos'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { CampoDeFiltro } from '../ui/CampoDeFiltro'
import { Icon } from '../ui/Icon'
import { useSanfona } from '../ui/sanfonas'
import { useCarregar } from '../ui/useCarregar'
import { useEstado } from '../usuario/estado'

interface Props {
  resultado: ResultadoDaBusca | null
  filtros: Filtros
  aoMudar: (filtros: Filtros) => void
  naColuna?: boolean
}

const NENHUM: ReadonlySet<string> = new Set()
const VISIVEIS = 8

/**
 * Escolher motivos (busca avançada, 25/12/2026, 23:58): + pede o motivo, − o exclui («sem leão»). A contagem de cada um é a dos objetos
 * que ficariam com ele (com «Qualquer um», a dos que o têm e cumprem os outros filtros). Percorre-se por faceta do glossário, ou
 * procura-se pelo nome; um motivo vale também pelos termos mais específicos.
 */
export function EscolhaDeMotivos({ resultado, filtros, aoMudar, naColuna = false }: Props) {
  const estado = useEstado((e) => e)
  const [procura, setProcura] = useState('')
  const [lista, setLista] = useState(!naColuna)
  // na coluna, a lista toda só se lê quando a pessoa procura ou a abre
  const ler = lista || procura.trim() !== ''
  const carga = useCarregar(async () => (ler ? { motivos: await motivosDeAgora(estado), tabela: await tabelaDoPacote() } : null), `${ler}`)
  const lido = carga.fase === 'ok' ? carga.dados : null
  const numeros = resultado?.paraMotivos ?? NENHUM
  const achados = useMemo(() => (lido && procura.trim() !== '' ? procurarMotivos(lido.motivos, numeros, procura, lido.tabela) : null), [lido, numeros, procura])
  const facetas = useMemo(() => (lido && lista && procura.trim() === '' ? motivosPorFaceta(lido.motivos, numeros) : []), [lido, lista, numeros, procura])

  const pedidos = filtros.motivo ?? []
  const excluidos = filtros.semMotivo ?? []
  const nome = (id: string) => resultado?.motivos?.[id] ?? id
  const linha = (o: OpcaoDeMotivo) => (
    <LinhaDeMotivo
      key={o.id}
      opcao={o}
      pedido={pedidos.includes(o.id)}
      excluido={excluidos.includes(o.id)}
      aoPedir={() => aoMudar(alternarFiltro(filtros, 'motivo', o.id))}
      aoExcluir={() => aoMudar(alternarFiltro(filtros, 'semMotivo', o.id))}
    />
  )
  const modo = (qualquer: boolean) => {
    const { qualquerMotivo: _, ...resto } = filtros
    aoMudar(qualquer ? { ...resto, qualquerMotivo: true } : resto)
  }

  return (
    <div className="motivos">
      {pedidos.length + excluidos.length > 0 && (
        <div className="motivos-escolhidos">
          {pedidos.map((id) => (
            <button key={id} type="button" className="busca-etiqueta hit" aria-label={`Tirar o motivo ${nome(id)}`} onClick={() => aoMudar(alternarFiltro(filtros, 'motivo', id))}>
              {nome(id)}
              <Icon name="fechar" size={16} />
            </button>
          ))}
          {excluidos.map((id) => (
            <button key={id} type="button" className="busca-etiqueta hit" aria-label={`Deixar de excluir ${nome(id)}`} onClick={() => aoMudar(alternarFiltro(filtros, 'semMotivo', id))}>
              <span>
                <span className="busca-etiqueta-chave">sem</span> {nome(id)}
              </span>
              <Icon name="fechar" size={16} />
            </button>
          ))}
        </div>
      )}
      <CampoDeFiltro rotulo="Procurar um motivo" placeholder={pedidos.length > 0 ? 'outro motivo…' : 'procurar um motivo…'} valor={procura} aoMudar={setProcura} />
      <div className="motivos-modo" role="group" aria-label="Os motivos escolhidos">
        <button type="button" aria-pressed={!filtros.qualquerMotivo} onClick={() => modo(false)}>
          Todos juntos
        </button>
        <button type="button" aria-pressed={filtros.qualquerMotivo === true} onClick={() => modo(true)}>
          Qualquer um
        </button>
      </div>
      {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} mensagem="Não foi possível ler os motivos agora. Tente de novo." />}
      {ler && carga.fase !== 'erro' && (!lido || !resultado) && <p className="filtros-espera">Abrindo os livros…</p>}
      {achados && resultado && (achados.length > 0 ? <div className="motivos-lista">{achados.map(linha)}</div> : <p className="filtros-espera">Nenhum motivo com esse nome nestes objetos.</p>)}
      {!lista && procura.trim() === '' && (
        <button type="button" className="filtros-mais" onClick={() => setLista(true)}>
          Percorrer a lista
        </button>
      )}
      {resultado && facetas.map((f) => <FacetaDeMotivosAberta key={f.codigo} codigo={f.codigo} rotulo={f.rotulo} motivos={f.motivos} linha={linha} />)}
    </div>
  )
}

function FacetaDeMotivosAberta({ codigo, rotulo, motivos, linha }: { codigo: string; rotulo: string; motivos: OpcaoDeMotivo[]; linha: (o: OpcaoDeMotivo) => ReactNode }) {
  const [aberta, alternar] = useSanfona(`motivos:${codigo}`, false)
  const [todos, setTodos] = useState(false)
  const visiveis = todos ? motivos : motivos.slice(0, VISIVEIS)
  return (
    <section className="motivos-faceta" aria-label={rotulo}>
      <button type="button" className="motivos-faceta-topo" aria-expanded={aberta} onClick={alternar}>
        <span>{rotulo}</span>
        <Icon name={aberta ? 'recolher' : 'expandir'} size={18} />
      </button>
      {aberta && (
        <div className="motivos-lista">
          {visiveis.map(linha)}
          {motivos.length > VISIVEIS && (
            <button type="button" className="filtros-mais" aria-expanded={todos} onClick={() => setTodos((t) => !t)}>
              {todos ? 'Mostrar menos' : `Mais ${(motivos.length - VISIVEIS).toLocaleString('pt-BR')}`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function LinhaDeMotivo({ opcao: o, pedido, excluido, aoPedir, aoExcluir }: { opcao: OpcaoDeMotivo; pedido: boolean; excluido: boolean; aoPedir: () => void; aoExcluir: () => void }) {
  return (
    <div className="motivos-linha">
      <span className="motivos-nome">{o.rotulo}</span>
      <span className="filtros-n">{o.n.toLocaleString('pt-BR')}</span>
      <button type="button" className="motivos-botao" aria-pressed={pedido} aria-label={`Com ${o.rotulo}`} onClick={aoPedir}>
        <Icon name={pedido ? 'confirmar' : 'adicionar'} size={20} />
      </button>
      <button type="button" className="motivos-botao" aria-pressed={excluido} aria-label={`Sem ${o.rotulo}`} onClick={aoExcluir}>
        <Icon name="reduzir" size={20} />
      </button>
    </div>
  )
}
