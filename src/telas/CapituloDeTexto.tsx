import { type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { estadoDoGrupo, estadoVindoDoPai, passosAtePai } from '../app/origem'
import { passoDoGrupo } from '../banco/leitura'
import type { GrupoDetalhe, SubcolecaoResumo } from '../banco/tipos'
import { useRotaDaLeitura } from '../leitura/LerNoLivro'
import { OutraVersao } from '../leitura/OutraVersao'
import { NotasDoAlvo } from '../notas/NotasDoAlvo'
import { CartaoDeObjeto } from '../ui/CartaoDeObjeto'
import { numeroPtBr } from '../ui/numero'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { comModificador, temEntradaAnterior } from '../ui/useVoltar'
import { LerNoCapitulo, textoDasPaginas, textoDePecas, useLinhaDaSecao } from './LivroEmCapitulos'
import { rotuloDaSubcolecao } from '../ui/tituloDoGrupo'
import { chaveDaObra, rotuloDaObra, tituloDoGrupo } from './obras'
import { comecoDaIntroducao } from '../leitura/listaDeLiteratura'
import { TrechoDaIntroducao } from './TrechosDaIntroducao'
import './Grupo.css'
import './Subcolecao.css'
import './CapituloDeTexto.css'

const citadas = (n: number) => `${textoDePecas(n)} ${n === 1 ? 'citada' : 'citadas'}`
const secoes = (n: number) => `${numeroPtBr(n)} ${n === 1 ? 'seção' : 'seções'}`

/**
 * O capítulo de texto de um livro de catálogo, e cada seção dele (o IPIAO: «V. Referências bíblicas»; pedido do usuário,
 * 23/12/2026, 20:00: «as we did with the other books»): o caminho, o título com o número do livro, as páginas, «Ler o capítulo»
 * (ou «Ler a seção»), o começo do texto, as seções e as peças que o texto cita. A mesma página nos dois tamanhos.
 */
export function CapituloDeTexto({ g }: { g: GrupoDetalhe }) {
  const computador = useBreakpoint() === 'computador'
  const location = useLocation()
  const navegar = useNavigate()
  const leitura = useRotaDaLeitura(passoDoGrupo, g.id)
  const linhaDaSecao = useLinhaDaSecao(g.publicacao)
  const { pai } = g
  const obra = rotuloDaObra(g.publicacao, g.volume)
  const daObra = `/colecoes?obra=${encodeURIComponent(chaveDaObra(g.publicacao, g.volume))}`
  const titulo = pai ? rotuloDaSubcolecao(g.numero, g.titulo) : tituloDoGrupo(g).texto
  const estado = estadoDoGrupo(g.id, titulo, `${location.pathname}${location.search}`, pai !== null)
  const lista = g.citadas ?? []
  const primeiro = comecoDaIntroducao(g.introducao)
  // o capítulo de um livro do usuário está dentro do livro: «9. Para desvendar…» é capítulo, «9.2 Sobre…» é seção
  const capitulo = !pai || (!!g.emCapitulos && /^\d+\.\s/.test(g.titulo))

  // vinda do capítulo, o link dele volta no histórico (como na subcoleção: sem laço no Voltar)
  const passos = pai ? passosAtePai(location.state, pai.id) : null
  const aoVoltar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (passos === null || e.defaultPrevented || comModificador(e) || !temEntradaAnterior(location)) return
    e.preventDefault()
    void navegar(-passos)
  }
  const daVizinha = pai && passos !== null ? estadoVindoDoPai(pai.id, passos) : undefined
  const vizinha = (s: SubcolecaoResumo, qual: 'anterior' | 'proxima') => (
    <Link className={`subcolecao-${qual}`} to={`/grupo/${encodeURIComponent(s.id)}`} replace state={daVizinha} aria-label={`${qual === 'anterior' ? 'Seção anterior' : 'Próxima seção'}: ${rotuloDaSubcolecao(s.numero, s.titulo)}`}>
      {qual === 'anterior' && <span aria-hidden="true">← </span>}
      <span className="subcolecao-vizinha-texto">{rotuloDaSubcolecao(s.numero, s.titulo)}</span>
      {qual === 'proxima' && <span aria-hidden="true"> →</span>}
    </Link>
  )

  return (
    <div className="subcolecao capitulo-texto">
      {!computador && <TopoDoCelular voltar={{ href: pai ? `#/grupo/${encodeURIComponent(pai.id)}` : `#${daObra}`, ...(pai ? {} : { rotulo: 'Voltar às coleções' }) }} />}
      <main className="subcolecao-corpo">
        <div className="subcolecao-alto">
          <p className="subcolecao-caminho">
            <Link className="subcolecao-etiqueta" to={daObra}>
              {obra}
            </Link>
            {g.periodo && ` › ${g.periodo}`}
            {pai && (
              <>
                {' › '}
                <Link className="subcolecao-pai" to={`/grupo/${encodeURIComponent(pai.id)}`} onClick={aoVoltar}>
                  {tituloDoGrupo(pai).texto}
                </Link>
              </>
            )}
          </p>
          <h1>{titulo}</h1>
          <span className="subcolecao-contagem">
            {[
              g.texto?.paginas ? textoDasPaginas(g.texto.paginas) : null,
              g.subcolecoes.length > 0 ? secoes(g.subcolecoes.length) : null,
              lista.length > 0 ? citadas(lista.length) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {primeiro && <TrechoDaIntroducao className="capitulo-texto-comeco" trecho={primeiro} />}
          <LerNoCapitulo rota={leitura} rotulo={capitulo ? 'Ler o capítulo' : 'Ler a seção'} botao />
          <OutraVersao v={g.versao} paralelos={g.paralelos} sigla={g.publicacao} />
        </div>

        {g.subcolecoes.length > 0 && (
          <section className="grupo-subcolecoes" aria-label={capitulo ? 'Seções do capítulo' : 'Partes da seção'}>
            <div className="grupo-objetos-topo">
              <h2>
                Seções <span className="codigo">{numeroPtBr(g.subcolecoes.length)}</span>
              </h2>
            </div>
            <ul className={g.subcolecoes.some((s) => s.numero) ? 'grupo-subcolecoes-lista' : 'grupo-subcolecoes-lista lista-sem-numeros'}>
              {g.subcolecoes.map((s) => (
                <li key={s.id} className={s.numero.includes('.') ? 'capitulo-texto-dentro' : undefined}>
                  <Link className="grupo-subcolecao" {...linhaDaSecao(s, `/grupo/${encodeURIComponent(s.id)}`, estadoVindoDoPai(g.id))} aria-label={rotuloDaSubcolecao(s.numero, s.titulo)}>
                    <span className="grupo-subcolecao-numero codigo">{s.numero}</span>
                    <span className="grupo-subcolecao-titulo">{s.titulo}</span>
                    <span className="grupo-subcolecao-n">{s.texto?.paginas ? textoDasPaginas(s.texto.paginas) : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {lista.length > 0 && (
          <section className="grupo-objetos subcolecao-objetos" aria-label="Peças citadas">
            <div className="grupo-objetos-topo">
              <h2>
                Peças citadas <span className="codigo">{numeroPtBr(lista.length)}</span>
              </h2>
            </div>
            <div className="grupo-grade">
              {lista.map((o) => (
                <CartaoDeObjeto key={o.numero} objeto={o} grande={computador} state={estado} />
              ))}
            </div>
          </section>
        )}

        <div className="grupo-notas subcolecao-notas">
          <NotasDoAlvo tipo="grupo" ref_={g.id} variante="secao" />
        </div>
      </main>

      {(g.anterior || g.proxima) && (
        <nav className="subcolecao-vizinhas" aria-label="Seções vizinhas">
          {g.anterior && vizinha(g.anterior, 'anterior')}
          {g.proxima && vizinha(g.proxima, 'proxima')}
        </nav>
      )}
    </div>
  )
}
