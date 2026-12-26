import { useId, useState } from 'react'
import { Link } from 'react-router'
import { erroDoNome, excluirBusca, guardadaIgual, guardarBusca, renomearBusca, useBuscasGuardadas, type BuscaGuardada } from '../busca/guardadas'
import type { ParametrosDaBusca } from '../busca/url'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import './BuscasGuardadas.css'

/** As buscas guardadas, por nome: o nome e os filtros por extenso; tocar refaz a busca com o que há agora. */
export function ListaDeGuardadas() {
  const guardadas = useBuscasGuardadas()
  const titulo = useId()
  if (guardadas.length === 0) return null
  return (
    <section className="guardadas" aria-labelledby={titulo}>
      <h2 id={titulo}>Buscas guardadas</h2>
      <ul>
        {guardadas.map((b) => (
          <li key={b.id}>
            <Link className="guardadas-linha" to={`/busca?${b.busca}`}>
              <Icon name="buscaGuardada" size={20} />
              <span className="guardadas-texto">
                <span className="guardadas-nome">{b.nome}</span>
                {b.resumo !== '' && b.resumo !== b.nome && <span className="guardadas-resumo">{b.resumo}</span>}
              </span>
              <Icon name="detalhe" size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** O marcador ao lado da contagem: guarda esta busca com um nome; numa já guardada, muda o nome ou a exclui. */
export function GuardarEstaBusca({ parametros, resumo }: { parametros: ParametrosDaBusca; resumo: string }) {
  const guardada = guardadaIgual(useBuscasGuardadas(), parametros)
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <IconButton
        icon="buscaGuardada"
        label={guardada ? `Busca guardada: ${guardada.nome}` : 'Guardar esta busca'}
        pressionado={guardada !== null}
        expandido={aberto}
        onClick={() => setAberto((a) => !a)}
      />
      {aberto && <Formulario key={guardada?.id ?? 'nova'} guardada={guardada} parametros={parametros} resumo={resumo} aoFechar={() => setAberto(false)} />}
    </>
  )
}

function Formulario({ guardada, parametros, resumo, aoFechar }: { guardada: BuscaGuardada | null; parametros: ParametrosDaBusca; resumo: string; aoFechar: () => void }) {
  const [nome, setNome] = useState(guardada?.nome ?? resumo)
  const [erro, setErro] = useState<string | null>(null)
  const id = useId()
  const gravar = async (acao: () => Promise<unknown>) => {
    setErro(null)
    try {
      await acao()
      aoFechar()
    } catch {
      setErro('Não foi possível guardar; tente de novo.')
    }
  }
  return (
    <form
      className="guardadas-formulario"
      onSubmit={(e) => {
        e.preventDefault()
        const doNome = erroDoNome(nome)
        if (doNome) setErro(doNome)
        else void gravar(() => (guardada ? renomearBusca(guardada.id, nome) : guardarBusca(nome, parametros, resumo)))
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        aoFechar()
      }}
    >
      <label htmlFor={id}>Nome da busca</label>
      <input id={id} value={nome} autoFocus autoComplete="off" aria-invalid={erro !== null} aria-describedby={erro ? `${id}-erro` : undefined} onChange={(e) => setNome(e.target.value)} onFocus={(e) => e.target.select()} />
      {erro && (
        <p id={`${id}-erro`} role="alert">
          {erro}
        </p>
      )}
      <div className="guardadas-acoes">
        <button type="submit" className="busca-botao">
          Guardar
        </button>
        <button type="button" className="busca-link" onClick={aoFechar}>
          Cancelar
        </button>
        {guardada && (
          <button type="button" className="busca-link guardadas-excluir" onClick={() => void gravar(() => excluirBusca(guardada.id))}>
            Excluir
          </button>
        )}
      </div>
    </form>
  )
}
