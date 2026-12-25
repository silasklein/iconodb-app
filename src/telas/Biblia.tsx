import type { ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { capitulosCitados, capitulosNaSeptuaginta, type Filtro, lugaresDoCapitulo, type LivroQueCita, nomeDoCapitulo, nomeDoLivroBiblico, PARTES } from '../banco/passagensBiblicas'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Contagem } from '../ui/Contagem'
import { Espera } from '../ui/Espera'
import { Icon } from '../ui/Icon'
import { Miniatura } from '../ui/Miniatura'
import { numeroPtBr } from '../ui/numero'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import './Biblia.css'

type Capitulos = Map<number, number>

const FILTROS: { chave: Filtro; rotulo: string }[] = [
  { chave: 'todas', rotulo: 'Todas' },
  { chave: 'objetos', rotulo: 'Com objetos' },
  { chave: 'gerais', rotulo: 'Gerais' },
]
/** O filtro vai no endereço (`?ver=objetos`): vale nas três telas, e voltar de um texto encontra-o como estava. */
const comFiltro = (caminho: string, ver: Filtro) => (ver === 'todas' ? caminho : `${caminho}?ver=${ver}`)

/**
 * «Passagens bíblicas» (aprovado em 25/12/2026, 21:47): os livros da Bíblia; em cada um, os capítulos citados, mais escuros onde há mais; e, no capítulo, as figuras e os
 * textos por versículo. Os endereços: `/biblia`, `/biblia/Sl` e `/biblia/Sl/104`. O filtro separa o que fala de um objeto do app do que é geral.
 */
export function Biblia() {
  const { livro, capitulo } = useParams()
  const [parametros] = useSearchParams()
  const ver = FILTROS.find((f) => f.chave === parametros.get('ver'))?.chave ?? 'todas'
  const carga = useCarregar(() => capitulosCitados(ver), `biblia|${ver}`, { manter: true })
  const citados = carga.fase === 'ok' ? carga.dados : null
  const septuaginta = useCarregar(async () => (livro ? await capitulosNaSeptuaginta(livro) : new Map<number, string>()), `lxx|${livro ?? ''}`)
  const lxx = septuaginta.fase === 'ok' ? septuaginta.dados : new Map<number, string>()
  const outro = capitulo ? lxx.get(Number(capitulo)) : undefined
  const capitulos: Capitulos = (livro && citados?.get(livro)) || new Map()
  const aqui = ['/biblia', livro, capitulo].filter(Boolean).join('/')
  const acima = livro
    ? { para: comFiltro(capitulo ? `/biblia/${livro}` : '/biblia', ver), nome: capitulo ? nomeDoLivroBiblico(livro) : 'Passagens bíblicas' }
    : null
  const computador = useBreakpoint() === 'computador'
  return (
    <div className="biblia">
      <TopoDoCelular voltar={{ href: `#${acima?.para ?? '/'}`, rotulo: 'Voltar' }} />
      <main className="biblia-corpo">
        {computador && acima && (
          <Link className="biblia-trilha hit" to={acima.para}>
            <Icon name="voltar" size={18} />
            {acima.nome}
          </Link>
        )}
        <div className="biblia-titulo">
          <div className="biblia-nome">
            <h1>{!livro ? 'Passagens bíblicas' : capitulo ? nomeDoCapitulo(livro, Number(capitulo)) : nomeDoLivroBiblico(livro)}</h1>
            {outro && (
              <span className="biblia-lxx">
                <abbr title="Septuaginta">LXX</abbr> {outro}
              </span>
            )}
          </div>
          {livro && capitulo && <Vizinhos livro={livro} capitulo={Number(capitulo)} capitulos={capitulos} ver={ver} />}
        </div>
        {citados && (
          <nav className="biblia-filtro" aria-label="Ver">
            {FILTROS.map((f) => (
              <Link key={f.chave} to={comFiltro(aqui, f.chave)} replace aria-current={f.chave === ver ? 'true' : undefined}>
                {f.rotulo}
              </Link>
            ))}
          </nav>
        )}
        {citados && livro && capitulo && <Capitulo livro={livro} capitulo={Number(capitulo)} ver={ver} />}
        {carga.fase === 'carregando' && !capitulo && <Espera />}
        {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
        {carga.fase === 'ok' && !citados && <p className="biblia-vazio">Este índice chega com a próxima atualização dos livros.</p>}
        {citados && !livro && <Livros citados={citados} ver={ver} />}
        {citados && livro && !capitulo && <GradeDeCapitulos livro={livro} capitulos={capitulos} lxx={lxx} ver={ver} />}
      </main>
    </div>
  )
}

function Livros({ citados, ver }: { citados: Map<string, Capitulos>; ver: Filtro }) {
  return PARTES.map((p) => {
    const livros = p.livros.filter((l) => citados.has(l))
    return livros.length === 0 ? null : (
      <section key={p.nome} aria-label={p.nome}>
        <h2>{p.nome}</h2>
        <div className="biblia-livros">
          {livros.map((l) => {
            const lugares = numeroPtBr([...citados.get(l)!.values()].reduce((a, b) => a + b, 0))
            return (
              <Link key={l} to={comFiltro(`/biblia/${l}`, ver)} title={nomeDoLivroBiblico(l)} aria-label={`${nomeDoLivroBiblico(l)}, ${lugares}`}>
                <span>{l}</span>
                <small>{lugares}</small>
              </Link>
            )
          })}
        </div>
      </section>
    )
  })
}

/** Três pesos, pela parte do capítulo mais citado do livro. */
const peso = (n: number, maior: number) => (n >= maior * 0.5 ? 3 : n >= maior * 0.2 ? 2 : 1)

function GradeDeCapitulos({ livro, capitulos, lxx, ver }: { livro: string; capitulos: Capitulos; lxx: Map<number, string>; ver: Filtro }) {
  if (capitulos.size === 0) return <p className="biblia-vazio">{ver === 'todas' ? 'Nenhum livro do app cita este.' : NADA}</p>
  const maior = Math.max(...capitulos.values())
  return (
    <>
      <nav className="biblia-capitulos" aria-label="Capítulos">
        {[...capitulos].map(([c, n]) => (
          <Link key={c} to={comFiltro(`/biblia/${livro}/${c}`, ver)} data-peso={peso(n, maior)} aria-label={`${nomeDoCapitulo(livro, c)}, ${numeroPtBr(n)} ${n === 1 ? 'lugar' : 'lugares'}`}>
            {c}
            {lxx.has(c) && <small aria-hidden="true">{lxx.get(c)}</small>}
          </Link>
        ))}
      </nav>
      {lxx.size > 0 && <p className="biblia-nota">Embaixo de cada número, o da Septuaginta.</p>}
    </>
  )
}

const NADA = 'Nada aqui com este filtro.'

/** O capítulo citado antes e o depois, com o mesmo filtro. */
function Vizinhos({ livro, capitulo, capitulos, ver }: { livro: string; capitulo: number; capitulos: Capitulos; ver: Filtro }) {
  const antes = [...capitulos.keys()].findLast((c) => c < capitulo)
  const depois = [...capitulos.keys()].find((c) => c > capitulo)
  const vizinho = (c: number, conteudo: ReactNode) => (
    <Link className="hit" to={comFiltro(`/biblia/${livro}/${c}`, ver)} replace aria-label={nomeDoCapitulo(livro, c)}>
      {conteudo}
    </Link>
  )
  return (
    <nav className="biblia-vizinhos" aria-label="Outros capítulos">
      {antes !== undefined &&
        vizinho(
          antes,
          <>
            <Icon name="anterior" size={16} />
            {antes}
          </>,
        )}
      {depois !== undefined &&
        vizinho(
          depois,
          <>
            {depois}
            <Icon name="proximo" size={16} />
          </>,
        )}
    </nav>
  )
}

function Capitulo({ livro, capitulo, ver }: { livro: string; capitulo: number; ver: Filtro }) {
  const carga = useCarregar(() => lugaresDoCapitulo(livro, capitulo, ver), `biblia|${livro}|${capitulo}|${ver}`)
  return (
    <>
      {carga.fase === 'carregando' && <Espera />}
      {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
      {carga.fase === 'ok' && carga.dados.figuras.length === 0 && carga.dados.versos.length === 0 && <p className="biblia-vazio">{ver === 'todas' ? 'Nenhum livro do app cita este capítulo.' : NADA}</p>}
      {carga.fase === 'ok' && carga.dados.figuras.length > 0 && (
        <section aria-label="Figuras">
          <h2>
            Figuras <Contagem n={carga.dados.figuras.length} um="figura" varios="figuras" className="codigo" />
          </h2>
          <div className="biblia-figuras">
            {carga.dados.figuras.map((f) => (
              <Link key={f.objeto.numero + f.rotulo} to={`/item/${encodeURIComponent(f.objeto.numero)}`}>
                <span className="biblia-figura">{f.objeto.miniatura && <Miniatura caminho={f.objeto.miniatura} alt="" />}</span>
                <strong>{f.rotulo}</strong>
                {f.ara && <span>ARA {f.ara}</span>}
                <span>{f.objeto.tipo}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {carga.fase === 'ok' && carga.dados.versos.length > 0 && (
        <section aria-label="Textos">
          <h2>Textos</h2>
          <dl className="biblia-versos">
            {carga.dados.versos.map((v) => (
              <div key={v.rotulo}>
                <dt>
                  {v.rotulo}
                  {v.ara && <small>ARA {v.ara}</small>}
                </dt>
                <dd>
                  {v.livros.map((l) => (
                    <Lugares key={l.livro} de={l} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  )
}

const PREFIXO = /^(?:p\.|§|nota|nº) /

/** «p. 317 326 nota 431 459»: o «p.» e o «nota» só na primeira vez. */
function Lugares({ de }: { de: LivroQueCita }) {
  return (
    <span className="biblia-lugar">
      <b>{de.livro}</b>
      <span>
        {de.lugares.map((l, k) => {
          const prefixo = PREFIXO.exec(l.rotulo)?.[0]
          const repetido = prefixo !== undefined && k > 0 && de.lugares[k - 1]!.rotulo.startsWith(prefixo)
          return (
            <Link key={l.rota + l.rotulo} to={l.rota} aria-label={`${de.livro}, ${l.rotulo}${l.impresso ? `, que imprime ${l.impresso}` : ''}`}>
              {repetido ? l.rotulo.slice(prefixo.length) : l.rotulo}
              {l.impresso && <small title={`O livro imprime ${l.impresso}`}> ({l.impresso})</small>}
            </Link>
          )
        })}
      </span>
    </span>
  )
}
