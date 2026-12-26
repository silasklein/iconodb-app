import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { caminhoDaBusca } from '../busca/url'
import { useIrParaBusca } from '../busca/useIrParaBusca'
import { contagens, grupos } from '../banco/consultas'
import { Icon, type IconName } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { ImagemDeCapa } from '../ui/ImagemDeCapa'
import { MarcasDeSincronizacao } from '../ui/IconeDeSincronizacao'
import { Logo } from '../ui/Logo'
import { useCapaDoInicio } from '../imagens-usuario/capaDoInicio'
import { useUrlDoUsuario } from '../imagens-usuario/urls'
import { useNovidadeDosLivros } from '../pacote/novidade'
import { FaixaDosLivros } from '../ui/FaixaDosLivros'
import { useBreakpoint } from '../ui/useBreakpoint'
import { SECOES } from '../ui/secoes'
import { useCarregar } from '../ui/useCarregar'
import { numeroPtBr } from '../ui/numero'
import { PLACEHOLDER_DA_BUSCA } from '../ui/BarraSuperior'
import { alteracoes, textosDoEstado } from '../usuario/textosDaSync'
import { useSincronizacao } from '../usuario/useSincronizacao'
import { CampoDeBusca } from './CampoDeBusca'
import { guardarContagens, lerContagens } from './contagensGuardadas'
import { Menu } from './Menu'
import './Inicio.css'

/** As mesmas seções e os mesmos ícones da barra e do Menu (plano 3); a Revisão fica no Menu, e as notas entram no lugar dela. */
const ENTRADAS: { rotulo: string; para: string; icone: IconName }[] = [
  ...SECOES.filter((s) => s.chave !== 'revisao').map((s) => ({ rotulo: s.rotulo, para: `/${s.chave}`, icone: s.icone })),
  { rotulo: 'Notas', para: '/notas', icone: 'notas' },
]

/** A lista a partir de um lugar sorteado: a primeira é a capa; as seguintes, na ordem, se ela não tiver desenho para mostrar. */
function emOrdemDeSorteio<T>(lista: readonly T[]): T[] {
  const i = Math.floor(Math.random() * lista.length)
  return [...lista.slice(i), ...lista.slice(0, i)]
}

/** O desenho que o usuário pôs na peça e escolheu como primeiro. */
function ImagemDeCapaDoUsuario({ id }: { id: string }) {
  const r = useUrlDoUsuario(id, 'miniatura')
  return r.estado === 'ok' ? <img className="imagem-capa" src={r.url} alt="" decoding="async" /> : null
}

/**
 * O Início (Main.dc.html no celular, PC-Inicio.dc.html no computador). Um só componente:
 * no celular o topo (logo, lupa, menu) é da tela; no computador é a barra superior.
 * A imagem é a capa de um grupo do pacote, sorteada a cada abertura (dado do pacote, nunca do código), com a imagem que o usuário
 * pôs em primeiro lugar nessa peça (`useCapaDoInicio`); um clique nela abre a peça.
 */
export function Inicio() {
  const computador = useBreakpoint() === 'computador'
  const irParaBusca = useIrParaBusca()
  const navegar = useNavigate()
  const [texto, setTexto] = useState('')
  const [menu, setMenu] = useState<{ gatilho: HTMLElement | null } | null>(null)
  const campo = useRef<HTMLDivElement>(null)
  // Main.dc.html: com algo por enviar, um indicador pequeno antes da lupa; ele abre o Menu (seção Sincronização).
  const sync = useSincronizacao()
  const rotuloDoIndicador = `${alteracoes(sync.porEnviar)} por enviar — abrir sincronização`
  const marcaDoIndicador = ((m) => (m === 'nenhuma' ? 'ponto' : m))(textosDoEstado(sync, 'Ctrl+S').marca)
  // Um pacote novo no Dropbox: procurado uma vez por abertura do app, depois que o Início foi desenhado.
  const novidade = useNovidadeDosLivros({ procurarAoAbrir: true })

  const carga = useCarregar(async () => {
    const [c, g] = await Promise.all([contagens(), grupos()])
    guardarContagens(c)
    // uma capa diferente a cada abertura: sorteada entre as capas dos grupos (pedido do usuário de 18/12/2026), só desenhos
    // de traço de peças — nem foto, nem tabela, mapa ou planta do livro (pedido do usuário de 18/12/2026, 12:28)
    // e só as que sabem a peça, para a capa sempre levar a ela (19/12/2026)
    const capas = g.flatMap((x) => (x.capa && x.capa.peca && x.capa.display_mode === 'traco' && x.capa.item ? [{ miniatura: x.capa.miniatura, item: x.capa.item }] : []))
    return { contagens: c, capas: emOrdemDeSorteio(capas) }
  })
  const dados = carga.fase === 'ok' ? carga.dados : null
  const capa = useCapaDoInicio(dados?.capas ?? null)
  const [guardadas] = useState(lerContagens)
  const totais = dados?.contagens ?? (carga.fase === 'carregando' ? guardadas : null)
  const valor = (n: number | undefined) => (n === undefined ? '—' : numeroPtBr(n))

  return (
    <div className="inicio">
      {capa ? (
        // a capa leva à peça que ela mostra (pedido do usuário de 19/12/2026)
        <Link className="inicio-capa inicio-capa-link" to={`/item/${encodeURIComponent(capa.item)}`} aria-label="Abrir a peça da imagem">
          {capa.imagem.tipo === 'usuario' ? <ImagemDeCapaDoUsuario id={capa.imagem.id} /> : <ImagemDeCapa caminho={capa.imagem.caminho} />}
        </Link>
      ) : (
        <div className="inicio-capa" aria-hidden="true" />
      )}

      {!computador && (
        <header className="inicio-topo">
          <Logo scale={2} tone="light" />
          <div className="inicio-topo-icones">
            {sync.porEnviar > 0 && (
              <button
                type="button"
                className="icon-button"
                aria-label={rotuloDoIndicador}
                data-tip={rotuloDoIndicador}
                aria-haspopup="dialog"
                aria-expanded={menu !== null}
                onClick={(e) => setMenu({ gatilho: e.currentTarget })}
              >
                <MarcasDeSincronizacao marca={marcaDoIndicador} />
              </button>
            )}
            <IconButton
              icon="buscar"
              label="Buscar"
              shortcut="/"
              onClick={() => campo.current?.querySelector('input')?.focus()}
            />
            <IconButton
              icon="menu"
              label="Abrir o menu"
              size={22}
              expandido={menu !== null}
              abre="dialog"
              onClick={(e) => setMenu({ gatilho: e.currentTarget })}
            />
          </div>
        </header>
      )}

      <main className="inicio-principal">
        <FaixaDosLivros novidade={novidade} />

        <div className="inicio-titulo">
          <h1>Iconografia do Levante antigo</h1>
          <span className="inicio-filete" aria-hidden="true" />
        </div>

        <dl className="inicio-contagens" role="group" aria-label="O que há no banco">
          <div>
            <dt>Objetos</dt>
            <dd>{valor(totais?.objetos)}</dd>
          </div>
          <div>
            <dt>Hipóteses</dt>
            <dd>{valor(totais?.hipoteses)}</dd>
          </div>
          <div>
            <dt>Verbetes</dt>
            <dd>{valor(totais?.verbetes)}</dd>
          </div>
        </dl>

        <div ref={campo}>
          <CampoDeBusca
            id="busca-inicio"
            variante={computador ? 'inicio' : 'pagina'}
            valor={texto}
            aoMudar={setTexto}
            aoEnviar={irParaBusca}
            navegar={navegar}
            placeholder={PLACEHOLDER_DA_BUSCA}
            atalho
            filtro={{ quantos: 0, aoTocar: () => navegar(`${caminhoDaBusca(texto)}${computador ? '' : '&filtrar=lista'}`) }}
          />
        </div>

        <p className="inicio-resumo">Do Natufiano ao Período Persa. Catálogo pessoal de iconografia do Levante Meridional antigo.</p>

        <nav aria-label="Entradas" className="inicio-entradas">
          {ENTRADAS.map((e) => (
            <Link key={e.para} to={e.para}>
              <Icon name={e.icone} size={24} />
              {e.rotulo}
            </Link>
          ))}
        </nav>
      </main>

      {menu && <Menu variante="folha" gatilho={menu.gatilho} aoFechar={() => setMenu(null)} />}
    </div>
  )
}
