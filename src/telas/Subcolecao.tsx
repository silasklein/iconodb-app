import { useId, useState, type MouseEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { estadoDoGrupo, estadoVindoDoPai, passosAtePai } from '../app/origem'
import { passoDoGrupo } from '../banco/leitura'
import type { GrupoDetalhe, SubcolecaoResumo, TextoDaIntroducao } from '../banco/tipos'
import { BotaoDaLeitura, useRotaDaLeitura } from '../leitura/LerNoLivro'
import { OutraVersao } from '../leitura/OutraVersao'
import { NotasDoAlvo } from '../notas/NotasDoAlvo'
import { CartaoDeObjeto } from '../ui/CartaoDeObjeto'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { comModificador, temEntradaAnterior } from '../ui/useVoltar'
import { numeroPtBr, textoDeObjetos as objetos } from '../ui/numero'
import { rotuloDoLivro } from '../leitura/rotulos'
import { caminhoNoGrupo, rotuloDaObra, tituloDoGrupo } from './obras'
import { comecoDaIntroducao } from '../leitura/listaDeLiteratura'
import { TrechoDaIntroducao, TrechosDaIntroducao } from './TrechosDaIntroducao'
import { LerOsParagrafos, ParagrafosDaSecao, textoDeFiguras, textoDoIntervalo, tituloDaSecao } from './LivroEmParagrafos'
import { AbbildungenDoGrupo, LerNoCapitulo, textoDaSubcolecaoAberta, tituloNaLista, useResumoDosCapitulos } from './LivroEmCapitulos'
import './Grupo.css'
import { PecasCitadas } from './PecasCitadas'
import './Subcolecao.css'

const rotuloDaVizinha = (s: SubcolecaoResumo) => `${s.numero} ${s.titulo}`

interface Props {
  g: GrupoDetalhe
  /** O grupo de cima (`g.pai`, já não nulo). */
  pai: NonNullable<GrupoDetalhe['pai']>
}

/**
 * A página da subcoleção (schema 9; quadro «Subcolecao» do canvas das subcoleções): o topo do celular (Voltar à tela de antes,
 * lupa e Menu), o link do grupo de cima, o rótulo (obra · período · número), o título, «N objetos · subcoleção n de total», a
 * caixa da introdução, a grade e, no pé, a anterior e a próxima, que trocam a entrada do histórico (como no objeto, R20).
 * Os cartões levam a subcoleção como contexto (`origem.subcolecao`).
 */
export function Subcolecao({ g, pai }: Props) {
  const computador = useBreakpoint() === 'computador'
  const location = useLocation()
  const navegar = useNavigate()
  const caminho = `/grupo/${encodeURIComponent(g.id)}`
  const estado = estadoDoGrupo(g.id, g.titulo, caminho, true)

  // Vinda do grupo, o link do grupo de cima volta no histórico: o grupo reaparece como estava, e o voltar dele não cai de novo
  // aqui. Sem a marca (de um objeto, da busca), ele abre o grupo por cima; o voltar das duas telas é o do histórico, sem laço
  // (relato do usuário, 23/12/2026: antes o único voltar daqui abria o grupo, e o do grupo tornava aqui, sem fim).
  const passos = passosAtePai(location.state, pai.id)
  const aoVoltar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (passos === null || e.defaultPrevented || comModificador(e) || !temEntradaAnterior(location)) return
    e.preventDefault()
    void navegar(-passos)
  }
  const estadoDaVizinha = passos === null ? undefined : estadoVindoDoPai(pai.id, passos)

  // O bloco do catálogo ou a seção do livro em capítulos (a Nunn; Tarefa 24a, tela 5b): o resumo dele (só esse livro o pede).
  const resumo = useResumoDosCapitulos(g.emCapitulos ? g.publicacao : '').get(g.id)

  // No computador a subcoleção abre dentro do grupo, escolhida na lista (GrupoDividido).
  if (computador) return <Navigate replace to={caminhoNoGrupo(pai.id, g.id)} />

  // A seção do livro em parágrafos (Tarefa 26, tela 3): «Ler a seção», «§§ desta seção» e as figuras, no lugar da introdução.
  const livro = g.paragrafos
  const obra = rotuloDaObra(g.publicacao, g.volume)
  // o fim do caminho: o bloco do catálogo (a Nunn) ou o número da subcoleção (o IPIAO); nas outras, o número já está no título
  const noCaminho = g.emCapitulos ? (resumo?.cabecalho?.texto ?? null) : livro ? null : g.numero

  return (
    <div className="subcolecao">
      <TopoDoCelular voltar={{ href: `#/grupo/${encodeURIComponent(pai.id)}` }} />
      <main className="subcolecao-corpo">
        <div className="subcolecao-alto">
          {/* o caminho numa linha só (pedido do usuário, 23/12/2026): «MAQ II › Pranchas anexas, I a VI» */}
          <p className="subcolecao-caminho">
            <span className="subcolecao-etiqueta">{g.emCapitulos ? rotuloDoLivro(g.publicacao) : livro ? obra : [obra, g.periodo].filter(Boolean).join(' · ')}</span>
            {' › '}
            <Link className="subcolecao-pai" to={`/grupo/${encodeURIComponent(pai.id)}`} onClick={aoVoltar}>
              {tituloDoGrupo(pai).texto}
            </Link>
            {noCaminho && ` › ${noCaminho}`}
          </p>
          <h1>{g.emCapitulos ? tituloNaLista({ numero: g.numero ?? '', titulo: g.titulo }) : livro ? tituloDaSecao(g) : g.titulo}</h1>
          <span className="subcolecao-contagem">
            {g.emCapitulos
              ? textoDaSubcolecaoAberta(resumo, g.objetos)
              : livro
              ? [textoDeFiguras(g.objetos), textoDoIntervalo(livro)].join(' · ')
              : [objetos(g.objetos), g.posicao ? `subcoleção ${numeroPtBr(g.posicao.n)} de ${numeroPtBr(g.posicao.total)}` : null].filter(Boolean).join(' · ')}
          </span>
          {livro && <LerOsParagrafos sigla={g.publicacao} intervalo={livro} rotulo="Ler a seção" botao />}
          {g.emCapitulos && <LerNoCapitulo rota={resumo?.leitura ?? null} rotulo={resumo?.cabecalho ? 'Ler o bloco' : 'Ler a seção'} botao />}
          <OutraVersao v={g.versao} paralelos={g.paralelos} sigla={g.publicacao} />
        </div>

        {g.emCapitulos ? null : livro ? (
          <div className="subcolecao-paragrafos">
            <ParagrafosDaSecao sigla={g.publicacao} paragrafos={g.paragrafosDaSecao} />
          </div>
        ) : (
          <Introducao grupoId={g.id} numero={g.numero} trechos={g.introducao} />
        )}

        {/* a seção do livro em capítulos só com Abbildungen (Tarefa 25b da Nunn): sem a grade vazia das peças */}
        <PecasCitadas lista={g.citadas} estado={estado} />
        {!g.citadas?.length && !(g.emCapitulos && g.objetos === 0 && (g.abbildungen?.length ?? 0) > 0) && (
          <section className="grupo-objetos subcolecao-objetos" aria-label={g.emCapitulos ? (resumo?.cabecalho ? 'Peças do bloco' : 'Peças da seção') : livro ? 'Figuras da seção' : 'Objetos da subcoleção'}>
            <div className="grupo-objetos-topo">
              <h2>
                {g.emCapitulos ? (resumo?.cabecalho ? 'Peças do bloco' : 'Peças da seção') : livro ? 'Figuras da seção' : 'Objetos'} <span className="codigo">{numeroPtBr(g.objetos)}</span>
              </h2>
            </div>
            <div className="grupo-grade">
              {g.itens.map((o) => (
                <CartaoDeObjeto key={o.numero} objeto={o} state={estado} />
              ))}
            </div>
          </section>
        )}
        <AbbildungenDoGrupo lista={g.abbildungen} estado={estado} />

        <div className="grupo-notas subcolecao-notas">
          <NotasDoAlvo tipo="grupo" ref_={g.id} variante="secao" />
        </div>
      </main>

      {(g.anterior || g.proxima) && (
        <nav className="subcolecao-vizinhas" aria-label="Subcoleções vizinhas">
          {g.anterior && (
            <Link
              className="subcolecao-anterior"
              to={`/grupo/${encodeURIComponent(g.anterior.id)}`}
              replace
              state={estadoDaVizinha}
              aria-label={`Subcoleção anterior: ${rotuloDaVizinha(g.anterior)}`}
            >
              <span aria-hidden="true">← </span>
              <span className="subcolecao-vizinha-texto">{rotuloDaVizinha(g.anterior)}</span>
            </Link>
          )}
          {g.proxima && (
            <Link
              className="subcolecao-proxima"
              to={`/grupo/${encodeURIComponent(g.proxima.id)}`}
              replace
              state={estadoDaVizinha}
              aria-label={`Próxima subcoleção: ${rotuloDaVizinha(g.proxima)}`}
            >
              <span className="subcolecao-vizinha-texto">{rotuloDaVizinha(g.proxima)}</span>
              <span aria-hidden="true"> →</span>
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}

/**
 * A caixa da introdução: o rótulo, o primeiro trecho e «Ler a introdução», que abre todos no lugar (um parágrafo cada,
 * com os avisos de tradução do grupo). Sem trechos, não há caixa.
 * Ao lado do botão, «Ler no livro» (Tarefa 5 da leitura) abre o 1º passo da subcoleção na leitura; sem trechos e com passo,
 * ele fica sozinho, sem a caixa.
 */
function Introducao({ grupoId, numero, trechos }: { grupoId: string; numero: string | null; trechos: TextoDaIntroducao[] }) {
  const [lendo, setLendo] = useState(false)
  const idRotulo = useId()
  const idTexto = useId()
  const leitura = useRotaDaLeitura(passoDoGrupo, grupoId)
  const primeiro = comecoDaIntroducao(trechos)
  const lerNoLivro = leitura && <BotaoDaLeitura para={leitura} rotulo="Ler no livro" cheio />
  if (!primeiro) return lerNoLivro ? <div className="leitura-botoes subcolecao-botoes-sozinhos">{lerNoLivro}</div> : null
  return (
    <section className="subcolecao-introducao" aria-labelledby={idRotulo}>
      <span className="subcolecao-introducao-rotulo" id={idRotulo}>
        {numero ? `Introdução · o texto do autor sobre ${numero}` : 'Introdução'}
      </span>
      <div id={idTexto} className={lendo ? 'subcolecao-introducao-texto' : 'subcolecao-introducao-texto subcolecao-resumo'}>
        {lendo ? <TrechosDaIntroducao trechos={trechos} /> : <TrechoDaIntroducao trecho={primeiro} />}
      </div>
      <div className="leitura-botoes">
        <button type="button" className="subcolecao-ler hit" aria-expanded={lendo} aria-controls={idTexto} onClick={() => setLendo((v) => !v)}>
          {lendo ? 'Recolher a introdução' : 'Ler a introdução'}
        </button>
        {lerNoLivro}
      </div>
    </section>
  )
}
