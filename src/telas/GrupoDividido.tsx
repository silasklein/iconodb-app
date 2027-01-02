import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { estadoDoGrupo } from '../app/origem'
import { grupo, type GrupoDetalhe, type ObjetoResumo, type SubcolecaoResumo, type TextoDaIntroducao } from '../banco/consultas'
import { passoDoGrupo } from '../banco/leitura'
import { BotaoDaLeitura, useRotaDaLeitura } from '../leitura/LerNoLivro'
import { OutraVersao } from '../leitura/OutraVersao'
import { FIGURAS_MARCADAS, PUBLICACOES_SKC } from '../leitura/rotulos'
import { NotasDoAlvo } from '../notas/NotasDoAlvo'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { CartaoDeObjeto } from '../ui/CartaoDeObjeto'
import { useCarregar } from '../ui/useCarregar'
import { comModificador } from '../ui/useVoltar'
import { numeroPtBr, textoDeObjetos as objetos, textoDeSubcolecoes as subcolecoes } from '../ui/numero'
import { TrechosDaIntroducao } from './TrechosDaIntroducao'
import { caminhoNoGrupo, chaveDaObra, rotuloDaObra, rotuloDaSubcolecao, tituloDoGrupo } from './obras'
import { useParametrosNaUrl } from './useParametrosNaUrl'
import {
  LerOsParagrafos,
  ParagrafosDaSecao,
  numeroDaSecao,
  rotuloDaSecao,
  rotuloDaSecaoNaLista,
  rotuloDoCapitulo,
  textoDeFiguras,
  textoDeParagrafos,
  textoDeSecoes,
  textoDoIntervalo,
  tituloDaSecao,
} from './LivroEmParagrafos'
import {
  AbbildungenDoGrupo,
  LerNoCapitulo,
  detalheDaSubcolecao,
  numeroNaLista,
  partesDaLista,
  rotuloDaSubcolecaoNoLivro,
  rotuloDoCapituloNoLivro,
  textoDaPublicacao,
  textoDaSubcolecaoAberta,
  textoDePecas,
  textoDoCapitulo,
  ehLivro,
  tituloNaLista,
  useLinhaDaSecao,
  useResumoDosCapitulos,
} from './LivroEmCapitulos'
import type { ResumoNoCapitulo } from '../banco/leitura'
import { PecasCitadas } from './PecasCitadas'
import './LivroEmParagrafos.css'
import './Grupo.css'
import './GrupoDividido.css'

/**
 * O grupo com subcoleções no computador (quadro «Mac» do canvas das subcoleções): à esquerda (380 px, presa abaixo da
 * barra, com a sua rolagem) a trilha, o período, o título, «N objetos · M subcoleções», «Ler a introdução» e a lista
 * («Todos» e as subcoleções, a escolhida invertida); à direita, a grade da escolhida. Escolher não troca de rota: grava
 * `?sub=<id>` com `replace`, que sobrevive ao recarregar e ao voltar do objeto. Um `sub` que não é do grupo vale «Todos».
 */
export function GrupoDividido({ g }: { g: GrupoDetalhe }) {
  const { valores, definir } = useParametrosNaUrl(['sub'] as const)
  const sub = g.subcolecoes.find((s) => s.id === valores.sub) ?? null

  // Um clique simples troca a grade no lugar; com modificador, o link abre a escolhida noutra aba.
  const escolher = (e: MouseEvent<HTMLAnchorElement>, id: string | null) => {
    if (e.defaultPrevented || comModificador(e)) return
    e.preventDefault()
    definir({ sub: id })
    // Com a página rolada (a grade de «Todos» é longa), a grade nova começa do alto; a lista fica presa.
    if (window.scrollY > 0) window.scrollTo(0, 0)
  }

  // O capítulo do livro em parágrafos (Tarefa 26): seções, figuras e §§ no lugar de subcoleções e objetos.
  const livro = g.paragrafos !== null
  // O capítulo do livro em capítulos (a Nunn; Tarefa 24a, tela 5b): as seções e os blocos do catálogo, e as peças.
  const capitulos = !!g.emCapitulos
  const resumo = useResumoDosCapitulos(capitulos ? g.publicacao : '')
  const anuncio = capitulos
    ? sub
      ? `${tituloNaLista(sub)}, ${textoDePecas(sub.objetos)}`
      : `Todas as peças do capítulo, ${textoDePecas(g.objetos)}`
    : sub
    ? livro
      ? rotuloDaSecaoNaLista(sub)
      : rotuloDaSubcolecao(sub)
    : livro
      ? `Todas as figuras do capítulo, ${textoDeFiguras(g.objetos)}`
      : `Todos os objetos, ${objetos(g.objetos)}`

  return (
    <main className="grupo-dividido">
      {capitulos ? (
        <LateralDoCapitulo g={g} resumo={resumo} escolhida={sub?.id ?? null} aoEscolher={escolher} />
      ) : (
        <Lateral g={g} escolhida={sub?.id ?? null} aoEscolher={escolher} />
      )}
      <div className="grupo-dividido-principal">
        {sub && capitulos ? (
          <PainelDoBloco key={sub.id} pai={g} sub={sub} resumo={resumo.get(sub.id)} />
        ) : sub ? (
          livro ? (
            <PainelDaSecao key={sub.id} pai={g} sub={sub} />
          ) : (
            <PainelDaSubcolecao key={sub.id} pai={g.id} sub={sub} />
          )
        ) : (
          <>
            {!(capitulos && g.objetos === 0 && (g.abbildungen?.length ?? 0) > 0) && (
              <Grade rotulo={capitulos ? 'Peças do capítulo' : livro ? 'Figuras do capítulo' : 'Objetos do grupo'} itens={g.itens} estado={estadoDoGrupo(g.id, tituloDoGrupo(g).texto, caminhoNoGrupo(g.id))}>
                <div className="grupo-objetos-topo">
                  <h2>
                    {capitulos ? 'Todas as peças' : livro ? 'Todas as figuras' : 'Todos os objetos'} <span className="codigo">{numeroPtBr(g.objetos)}</span>
                  </h2>
                </div>
              </Grade>
            )}
            {/* as Abbildungen do capítulo, à parte das peças (Tarefa 25b da Nunn; decisão 106) */}
            {capitulos && <AbbildungenDoGrupo lista={g.abbildungen} estado={estadoDoGrupo(g.id, tituloDoGrupo(g).texto, caminhoNoGrupo(g.id))} />}
            <div className="grupo-dividido-notas">
              <NotasDoAlvo tipo="grupo" ref_={g.id} variante="secao" />
            </div>
          </>
        )}
      </div>
      <div className="so-leitor" aria-live="polite" aria-atomic="true">
        {anuncio}
      </div>
    </main>
  )
}

function Lateral({
  g,
  escolhida,
  aoEscolher,
}: {
  g: GrupoDetalhe
  escolhida: string | null
  aoEscolher: (e: MouseEvent<HTMLAnchorElement>, id: string | null) => void
}) {
  const [lendo, setLendo] = useState(false)
  const idIntro = useId()
  const coluna = useRef<HTMLDivElement>(null)
  const obra = chaveDaObra(g.publicacao, g.volume)
  const livro = g.paragrafos
  // «Ler no livro» (Tarefa 5 da leitura): o 1º passo do grupo; o capítulo do livro em parágrafos tem o «Ler o capítulo» dele.
  const leitura = useRotaDaLeitura(passoDoGrupo, livro ? null : g.id)

  // Ao montar (de volta do objeto, ao recarregar, vindo de `/grupo/<sub>` ou do «No livro»), a escolhida aparece na
  // lista: só a rolagem da coluna se ajusta (a da janela é a que se restaura, e o foco não muda). Depois, quem escolhe
  // clica numa linha que já está à vista.
  useLayoutEffect(() => {
    const c = coluna.current
    const linha = c?.querySelector<HTMLElement>('.grupo-dividido-lista [aria-current]')
    if (!c || !linha) return
    const caixa = c.getBoundingClientRect()
    const r = linha.getBoundingClientRect()
    const folga = 16
    if (r.bottom > caixa.bottom) c.scrollTop += r.bottom - caixa.bottom + folga
    else if (r.top < caixa.top) c.scrollTop -= caixa.top - r.top + folga
  }, [])

  return (
    <div className="grupo-dividido-lateral" ref={coluna}>
      <nav aria-label="Trilha">
        <Link className="grupo-dividido-trilha" to={`/colecoes?obra=${encodeURIComponent(obra)}`}>
          <span aria-hidden="true">‹</span>
          Coleções · {rotuloDaObra(g.publicacao, g.volume)}
        </Link>
      </nav>
      {livro ? (
        <span className="grupo-dividido-periodo">{rotuloDoCapitulo(rotuloDaObra(g.publicacao, g.volume), g.numero, g.paragrafos)}</span>
      ) : (
        g.periodo && <span className="grupo-dividido-periodo">{g.periodo}</span>
      )}
      <h1>{tituloDoGrupo(g).texto}</h1>
      <span className="grupo-dividido-contagem">
        {livro
          ? `${textoDeFiguras(g.objetos)} · ${textoDeParagrafos(livro.total)} · ${textoDeSecoes(g.subcolecoes.length)}`
          : `${objetos(g.objetos)} · ${subcolecoes(g.subcolecoes.length)}`}
      </span>
      {livro && <LerOsParagrafos sigla={g.publicacao} intervalo={livro} rotulo="Ler o capítulo" />}
      {!livro && (g.introducao.length > 0 || leitura) && (
        <>
          <div className="leitura-botoes grupo-dividido-botoes">
            {g.introducao.length > 0 && (
              <button type="button" className="grupo-dividido-ler hit" aria-expanded={lendo} aria-controls={lendo ? idIntro : undefined} onClick={() => setLendo((v) => !v)}>
                {lendo ? 'Recolher a introdução' : 'Ler a introdução'}
              </button>
            )}
            {leitura && <BotaoDaLeitura para={leitura} rotulo="Ler no livro" cheio />}
          </div>
          {lendo && (
            <section id={idIntro} className="grupo-dividido-introducao" aria-label="Introdução do grupo">
              <TrechosDaIntroducao trechos={g.introducao} />
            </section>
          )}
        </>
      )}

      <nav className="grupo-dividido-lista" aria-label={livro ? 'Seções' : 'Subcoleções'}>
        <ul>
          <li>
            <Linha
              to={caminhoNoGrupo(g.id)}
              numero={livro ? 'Todas' : 'Todos'}
              titulo={livro ? 'Todas as figuras do capítulo' : 'Todos os objetos do grupo'}
              n={g.objetos}
              atual={escolhida === null}
              onClick={(e) => aoEscolher(e, null)}
              rotulo={livro ? `Todas as figuras do capítulo, ${textoDeFiguras(g.objetos)}` : undefined}
            />
          </li>
          {g.subcolecoes.map((s) => (
            <li key={s.id}>
              <Linha
                to={caminhoNoGrupo(g.id, s.id)}
                numero={livro && s.numero ? numeroDaSecao(s.numero) : s.numero}
                titulo={s.titulo}
                detalhe={livro && s.paragrafos ? textoDoIntervalo(s.paragrafos) : undefined}
                n={s.objetos}
                atual={escolhida === s.id}
                onClick={(e) => aoEscolher(e, s.id)}
                rotulo={livro ? rotuloDaSecaoNaLista(s) : rotuloDaSubcolecao(s)}
              />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

/**
 * A coluna da esquerda do capítulo do livro em capítulos (a Nunn; Tarefa 24a, tela 5b): «Nunn · Capítulo 3», o título, a linha do
 * capítulo, «Ler o capítulo pp. a–b, em sequência» e a lista: «Todas as peças do capítulo», as seções (com as páginas) e, abaixo do
 * cabeçalho do catálogo («C. Catálogo»), os blocos (com a faixa e quantos sem figura).
 */
function LateralDoCapitulo({
  g,
  resumo,
  escolhida,
  aoEscolher,
}: {
  g: GrupoDetalhe
  resumo: ReadonlyMap<string, ResumoNoCapitulo>
  escolhida: string | null
  aoEscolher: (e: MouseEvent<HTMLAnchorElement>, id: string | null) => void
}) {
  const obra = chaveDaObra(g.publicacao, g.volume)
  const r = resumo.get(g.id)
  const { secoes, blocos } = partesDaLista(g.subcolecoes, resumo)
  const linhaDaSecao = useLinhaDaSecao(g.publicacao)
  const linha = (s: SubcolecaoResumo) => {
    // o capítulo de um livro tem a página dele, com as seções; a seção de texto, o texto; as outras se escolhem na lista
    const daSecao = linhaDaSecao(s, s.texto ? caminhoNoGrupo(s.id) : caminhoNoGrupo(g.id, s.id)).to
    return (
    <li key={s.id}>
      <Linha
        to={daSecao}
        numero={numeroNaLista(s.numero)}
        titulo={s.titulo}
        detalhe={detalheDaSubcolecao(resumo.get(s.id))}
        n={s.objetos || null}
        atual={escolhida === s.id}
        onClick={(e) => daSecao === caminhoNoGrupo(g.id, s.id) && aoEscolher(e, s.id)}
        rotulo={s.objetos > 0 ? `${tituloNaLista(s)}, ${textoDePecas(s.objetos)}` : tituloNaLista(s)}
      />
    </li>
    )
  }
  return (
    <div className="grupo-dividido-lateral">
      <nav aria-label="Trilha">
        <Link className="grupo-dividido-trilha" to={`/colecoes?obra=${encodeURIComponent(obra)}`}>
          <span aria-hidden="true">‹</span>
          Coleções · {rotuloDaObra(g.publicacao, g.volume)}
        </Link>
      </nav>
      <span className="grupo-dividido-periodo">{rotuloDoCapituloNoLivro(g.publicacao, g.numero)}</span>
      <h1>{tituloDoGrupo(g).texto}</h1>
      {g.autores && <p className="grupo-autores">{g.autores}</p>}
      <span className="grupo-dividido-contagem">{!r ? textoDePecas(g.objetos) : g.publicacao === PUBLICACOES_SKC || FIGURAS_MARCADAS.has(g.publicacao) ? textoDaPublicacao(g, r) : textoDoCapitulo(r)}</span>
      <LerNoCapitulo rota={r?.leitura ?? null} rotulo={ehLivro(g) ? 'Ler o livro' : 'Ler o capítulo'} paginas={r?.paginas ?? null} />
      <OutraVersao v={g.versao} paralelos={g.paralelos} sigla={g.publicacao} />
      <nav className={g.subcolecoes.some((s) => s.numero) ? 'grupo-dividido-lista' : 'grupo-dividido-lista lista-sem-numeros'} aria-label="Seções e blocos">
        <ul>
          <li>
            <Linha
              to={caminhoNoGrupo(g.id)}
              numero="Todas"
              titulo={ehLivro(g) ? 'Todas as peças do livro' : 'Todas as peças do capítulo'}
              n={g.objetos}
              atual={escolhida === null}
              onClick={(e) => aoEscolher(e, null)}
              rotulo={`Todas as peças do capítulo, ${textoDePecas(g.objetos)}`}
            />
          </li>
          {secoes.map(linha)}
          {blocos.map((b) => [
            <li key={`cabecalho|${b.cabecalho.texto}`}>
              <span className="grupo-dividido-grupo-titulo" lang={b.cabecalho.lang}>
                {b.cabecalho.texto}
              </span>
            </li>,
            ...b.subcolecoes.map(linha),
          ])}
        </ul>
      </nav>
    </div>
  )
}

/**
 * A seção ou o bloco do catálogo escolhido, à direita (a Nunn; Tarefa 24a, tela 5b): «Nunn · Kap. 3 · C. Catálogo», o título com
 * o número, «21 peças · Gl. 1–20 · 2 sem figura no livro», «Ler o bloco» (ou «Ler a seção»), e «Peças do bloco» (ou da seção).
 */
function PainelDoBloco({ pai, sub, resumo }: { pai: GrupoDetalhe; sub: SubcolecaoResumo; resumo: ResumoNoCapitulo | undefined }) {
  const carga = useCarregar(() => grupo(sub.id), sub.id)
  const titulo = tituloNaLista(sub)
  const bloco = !!resumo?.cabecalho
  const estado = estadoDoGrupo(sub.id, titulo, caminhoNoGrupo(pai.id, sub.id), true)
  const abbildungen = (carga.fase === 'ok' ? carga.dados?.abbildungen : undefined) ?? []
  const citadas = carga.fase === 'ok' ? carga.dados?.citadas : undefined
  return (
    <>
      <div className="grupo-dividido-secao">
        <span className="grupo-dividido-periodo">{rotuloDaSubcolecaoNoLivro(pai.publicacao, pai.numero, resumo)}</span>
        <h2 className="grupo-dividido-secao-titulo">{titulo}</h2>
        <span className="grupo-dividido-n">{textoDaSubcolecaoAberta(resumo, sub.objetos)}</span>
        <LerNoCapitulo rota={resumo?.leitura ?? null} rotulo={bloco ? 'Ler o bloco' : 'Ler a seção'} botao />
      </div>
      {carga.fase === 'erro' ? (
        <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />
      ) : (
        // a seção só com Abbildungen (Tarefa 25b da Nunn): sem a grade vazia das peças
        !citadas?.length &&
        !(sub.objetos === 0 && abbildungen.length > 0) && (
          <Grade rotulo={bloco ? 'Peças do bloco' : 'Peças da seção'} itens={carga.fase === 'ok' ? (carga.dados?.itens ?? []) : []} ocupada={carga.fase === 'carregando'} estado={estado}>
            <div className="grupo-objetos-topo">
              <h2>
                {bloco ? 'Peças do bloco' : 'Peças da seção'} <span className="codigo">{numeroPtBr(sub.objetos)}</span>
              </h2>
            </div>
          </Grade>
        )
      )}
      <PecasCitadas lista={citadas} estado={estado} grande dividida />
      <AbbildungenDoGrupo lista={abbildungen} estado={estado} />
      <div className="grupo-dividido-notas">
        <NotasDoAlvo tipo="grupo" ref_={sub.id} variante="secao" />
      </div>
    </>
  )
}

function Linha(p: {
  to: string
  numero: string
  titulo: string
  /** Sob o título: os §§ da seção (o livro em parágrafos). */
  detalhe?: string
  /** Quantas peças; null: não se diz. */
  n: number | null
  atual: boolean
  rotulo?: string
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <Link
      className="grupo-dividido-linha"
      to={p.to}
      onClick={p.onClick}
      aria-current={p.atual ? 'true' : undefined}
      aria-label={p.rotulo ?? `${p.titulo}, ${objetos(p.n ?? 0)}`}
    >
      <span className="grupo-dividido-linha-numero codigo">{p.numero}</span>
      <span className="grupo-dividido-linha-titulo">
        {p.titulo}
        {p.detalhe && <span className="secao-intervalo">{p.detalhe}</span>}
      </span>
      {p.n !== null && <span className="grupo-dividido-linha-n">{numeroPtBr(p.n)}</span>}
    </Link>
  )
}

/**
 * A subcoleção escolhida, à direita: o número, o título, «N objetos», «Ler a introdução» dela e a grade. O cabeçalho vem
 * da lista do grupo (aparece já); a introdução e os objetos chegam com `grupo(sub.id)`.
 */
function PainelDaSubcolecao({ pai, sub }: { pai: string; sub: SubcolecaoResumo }) {
  const carga = useCarregar(() => grupo(sub.id), sub.id)
  const [lendo, setLendo] = useState(false)
  const idIntro = useId()
  const trechos: TextoDaIntroducao[] = carga.fase === 'ok' ? (carga.dados?.introducao ?? []) : []
  const leitura = useRotaDaLeitura(passoDoGrupo, sub.id)
  const estado = estadoDoGrupo(sub.id, sub.titulo, caminhoNoGrupo(pai, sub.id), true)
  const cabecalho = (
    <div className="grupo-dividido-cabecalho">
      <span className="grupo-dividido-numero codigo">{sub.numero}</span>
      <h2>{sub.titulo}</h2>
      <span className="grupo-dividido-n">{objetos(sub.objetos)}</span>
      {(trechos.length > 0 || leitura) && (
        <span className="leitura-botoes grupo-dividido-botoes">
          {trechos.length > 0 && (
            <button
              type="button"
              className="grupo-dividido-ler hit"
              aria-expanded={lendo}
              aria-controls={lendo ? idIntro : undefined}
              aria-label={lendo ? 'Recolher a introdução da subcoleção' : 'Ler a introdução da subcoleção'}
              onClick={() => setLendo((v) => !v)}
            >
              {lendo ? 'Recolher a introdução' : 'Ler a introdução'}
            </button>
          )}
          {leitura && <BotaoDaLeitura para={leitura} rotulo="Ler no livro" rotuloAcessivel={`Ler no livro: subcoleção ${sub.numero || sub.titulo}`} cheio />}
        </span>
      )}
    </div>
  )

  return (
    <>
      {carga.fase === 'erro' ? (
        <>
          {cabecalho}
          <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />
        </>
      ) : (
        <Grade
          rotulo={`Objetos da subcoleção ${sub.numero}`.trim()}
          itens={carga.fase === 'ok' ? (carga.dados?.itens ?? []) : []}
          ocupada={carga.fase === 'carregando'}
          estado={estado}
        >
          {cabecalho}
          {lendo && (
            <section id={idIntro} className="grupo-dividido-introducao grupo-dividido-introducao-sub" aria-label="Introdução da subcoleção">
              <TrechosDaIntroducao trechos={trechos} />
            </section>
          )}
        </Grade>
      )}
      <div className="grupo-dividido-notas">
        <NotasDoAlvo tipo="grupo" ref_={sub.id} variante="secao" />
      </div>
    </>
  )
}

/**
 * A seção do livro em parágrafos escolhida, à direita (Tarefa 26, tela 3): «TESTEG · Seção 1», o título com o número, «N figuras ·
 * §§ a–b», «Ler a seção» (o primeiro §), «§§ desta seção» com a primeira frase de cada um, e «Figuras da seção».
 */
function PainelDaSecao({ pai, sub }: { pai: GrupoDetalhe; sub: SubcolecaoResumo }) {
  const carga = useCarregar(() => grupo(sub.id), sub.id)
  const titulo = tituloDaSecao(sub)
  const estado = estadoDoGrupo(sub.id, titulo, caminhoNoGrupo(pai.id, sub.id), true)
  const paragrafos = carga.fase === 'ok' ? (carga.dados?.paragrafosDaSecao ?? []) : []
  const citadas = carga.fase === 'ok' ? carga.dados?.citadas : undefined
  return (
    <>
      <div className="grupo-dividido-secao">
        <span className="grupo-dividido-periodo">{rotuloDaSecao(rotuloDaObra(pai.publicacao, pai.volume), sub.numero)}</span>
        <h2 className="grupo-dividido-secao-titulo">{titulo}</h2>
        <span className="grupo-dividido-n">{[textoDeFiguras(sub.objetos), sub.paragrafos ? textoDoIntervalo(sub.paragrafos) : null].filter(Boolean).join(' · ')}</span>
        {sub.paragrafos && <LerOsParagrafos sigla={pai.publicacao} intervalo={sub.paragrafos} rotulo="Ler a seção" botao />}
      </div>
      {carga.fase === 'erro' ? (
        <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />
      ) : (
        <>
          <ParagrafosDaSecao sigla={pai.publicacao} paragrafos={paragrafos} />
          {citadas?.length ? (
            <PecasCitadas lista={citadas} estado={estado} grande dividida />
          ) : (
            <Grade rotulo="Figuras da seção" itens={carga.fase === 'ok' ? (carga.dados?.itens ?? []) : []} ocupada={carga.fase === 'carregando'} estado={estado}>
              <div className="grupo-objetos-topo">
                <h2>
                  Figuras da seção <span className="codigo">{numeroPtBr(sub.objetos)}</span>
                </h2>
              </div>
            </Grade>
          )}
        </>
      )}
      <div className="grupo-dividido-notas">
        <NotasDoAlvo tipo="grupo" ref_={sub.id} variante="secao" />
      </div>
    </>
  )
}

function Grade({
  rotulo,
  itens,
  estado,
  ocupada = false,
  children,
}: {
  rotulo: string
  itens: ObjetoResumo[]
  estado: ReturnType<typeof estadoDoGrupo>
  ocupada?: boolean
  children: ReactNode
}) {
  return (
    <section className="grupo-dividido-objetos" aria-label={rotulo} aria-busy={ocupada || undefined}>
      {children}
      <div className="grupo-grade grupo-dividido-grade">
        {itens.map((o) => (
          <CartaoDeObjeto key={o.numero} objeto={o} grande state={estado} />
        ))}
      </div>
    </section>
  )
}
