import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { quantosFiltros } from '../busca/filtros'
import { lerParametros, montarParametros, caminhoDaBusca } from '../busca/url'
import { CampoDeBusca } from '../telas/CampoDeBusca'
import { Menu } from '../telas/Menu'
import { BotaoDeSincronizacao } from './BotaoDeSincronizacao'
import { IconButton } from './IconButton'
import { Logo } from './Logo'
import { textoDePendencias } from './numero'
import { SECOES, secaoDoCaminho } from './secoes'
import { usePendencias } from './usePendencias'
import './BarraSuperior.css'

export const PLACEHOLDER_DA_BUSCA = 'termo, sítio ou número…'
const ESPERA_AO_DIGITAR_MS = 250

interface Props {
  /** Mostra o campo de busca ao centro (padrão). O Início do computador tem o próprio campo e o dispensa. */
  busca?: boolean
}

/**
 * A barra superior das telas de computador (48 px, PC-*): à esquerda o logo SKC (leva ao Início),
 * ao centro a busca sempre visível, à direita os ícones Coleções, Glossário, Sítios, Bibliografia,
 * Revisão (um ponto, com "<N> pendências" na dica), Sincronização (a marca diz o estado; abre o painel) e Menu.
 *
 * Os atalhos `g` + letra valem no app todo (AtalhosGlobais). Na Busca, o campo da barra é o campo
 * da busca: digitar atualiza `q` no endereço (preservando escopo e filtros); nas outras telas,
 * Enter leva à Busca. A cor segue o tema da tela (branca nas de consulta, escura nas de item).
 */
export function BarraSuperior({ busca = true }: Props) {
  const { pathname } = useLocation()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const pend = usePendencias()
  const secao = secaoDoCaminho(pathname)
  const [menu, setMenu] = useState<{ gatilho: HTMLElement | null } | null>(null)

  const naBusca = pathname === '/busca'
  const qDoEndereco = naBusca ? lerParametros(params).q : ''
  const [texto, setTexto] = useState(qDoEndereco)
  const ultimoEnviado = useRef(qDoEndereco)
  // O endereço mudou por fora (voltar, limpar filtros, sair da Busca): o campo acompanha.
  useEffect(() => {
    if (qDoEndereco !== ultimoEnviado.current) {
      ultimoEnviado.current = qDoEndereco
      setTexto(qDoEndereco)
    }
  }, [qDoEndereco])

  // Lê os parâmetros de agora, na hora de gravar: a espera de digitação não desfaz o que outro toque mudou.
  const gravar = useRef((_q: string) => {})
  gravar.current = (q: string) => {
    if (!naBusca) return // nunca escreve ?q= numa rota que não é a Busca (derrubaria ?obra= e afins)
    ultimoEnviado.current = q
    setParams((anterior) => montarParametros({ ...lerParametros(anterior), q }), { replace: true })
  }
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Trocar de tela cancela a espera pendente (e o desmonte também).
  useEffect(() => () => clearTimeout(espera.current), [pathname])

  const aoMudar = (novo: string) => {
    setTexto(novo)
    if (!naBusca) return
    clearTimeout(espera.current)
    espera.current = setTimeout(() => gravar.current(novo), novo === '' ? 0 : ESPERA_AO_DIGITAR_MS)
  }
  const aoEnviar = (enviado: string) => {
    clearTimeout(espera.current)
    if (naBusca) gravar.current(enviado)
    else navegar(caminhoDaBusca(enviado))
  }
  // Escolher uma sugestão sai da Busca: a espera pendente da digitação não pode mais gravar ?q=. (A navegação vai numa
  // transição; se a espera vencer antes de a tela trocar, o ?q= levaria de volta à Busca.)
  const irPara = (caminho: string) => {
    clearTimeout(espera.current)
    navegar(caminho)
  }

  // Os filtros estão na coluna da Busca: noutra tela, leva a ela (com o que está escrito); nela, leva o foco à coluna.
  const irAosFiltros = () => {
    if (!naBusca) navegar(caminhoDaBusca(texto))
    else document.querySelector<HTMLElement>('.busca-facetas button, .busca-facetas input')?.focus()
  }

  const rotuloDaRevisao = pend && pend.total > 0 ? `Revisão, ${textoDePendencias(pend.total)}` : 'Revisão'
  return (
    <header className="barra-superior">
      <div className="barra-esquerda">
        <a className="barra-logo tip-start" href="#/" aria-label="Início" data-tip="Início (g i)" aria-keyshortcuts="g i">
          <Logo scale={2} tone="atual" />
        </a>
      </div>
      <div className="barra-centro">
        {busca && (
          <CampoDeBusca
            id="busca-barra"
            variante="barra"
            valor={texto}
            aoMudar={aoMudar}
            aoEnviar={aoEnviar}
            navegar={irPara}
            placeholder={PLACEHOLDER_DA_BUSCA}
            atalho
            filtro={{ quantos: naBusca ? quantosFiltros(lerParametros(params).filtros) : 0, aoTocar: irAosFiltros }}
          />
        )}
      </div>
      <nav className="barra-direita" aria-label="Navegação">
        {/* No Início, os quatro já estão como links embaixo da busca (auditoria de UI de 04/12/2026, I-1). */}
        {pathname !== '/' &&
          SECOES.filter((s) => s.chave !== 'revisao').map((s) => (
            <IconButton key={s.chave} icon={s.icone} label={s.rotulo} shortcut={s.atalho} href={`#/${s.chave}`} atual={secao === s.chave} />
          ))}
        <IconButton
          icon="revisao"
          label={rotuloDaRevisao}
          shortcut="g r"
          href="#/revisao"
          atual={secao === 'revisao'}
          ponto={pend !== null && pend.total > 0}
        />
        <BotaoDeSincronizacao />
        <IconButton
          icon="menu"
          label="Menu"
          size={22}
          expandido={menu !== null}
          abre="dialog"
          onClick={(e) => setMenu({ gatilho: e.currentTarget })}
        />
      </nav>
      {menu && <Menu variante="popover" gatilho={menu.gatilho} aoFechar={() => setMenu(null)} />}
    </header>
  )
}
