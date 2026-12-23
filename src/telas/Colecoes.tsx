import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { grupos, livrosEmCapitulos, primeiraPecaDaCssl, type Grupo } from '../banco/consultas'
import { obrasDeLeitura } from '../banco/leitura'
import { caminhoDoParagrafo } from '../banco/paragrafos'
import { BotaoDaLeitura } from '../leitura/LerNoLivro'
import { estadoDoGrupo } from '../app/origem'
import { PainelSkc } from '../colecoes/PainelSkc'
import { PUBLICACOES_SKC } from '../leitura/rotulos'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Miniatura } from '../ui/Miniatura'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import { numeroPtBr } from '../ui/numero'
import { chaveDaObra, rotuloDaObra, tituloDoGrupo } from './obras'
import { textoDeFiguras, textoDeParagrafos, textoDeSecoes, textoDoIntervalo } from './LivroEmParagrafos'
import { pecasDe, textoDoCapitulo, useResumoDosCapitulos } from './LivroEmCapitulos'
import './Colecoes.css'

const SEM_PERIODO = 'Sem período'

interface Obra {
  chave: string
  rotulo: string
  grupos: Grupo[]
}

/** As obras do pacote (uma aba cada), na ordem em que os grupos vêm. */
function obrasDosGrupos(todos: Grupo[]): Obra[] {
  const obras = new Map<string, Obra>()
  for (const g of todos) {
    const chave = chaveDaObra(g.publicacao, g.volume)
    const obra = obras.get(chave) ?? { chave, rotulo: rotuloDaObra(g.publicacao, g.volume), grupos: [] }
    obra.grupos.push(g)
    obras.set(chave, obra)
  }
  return [...obras.values()]
}

/** Os grupos da obra por período, na ordem do livro. */
function porPeriodo(lista: Grupo[]): { periodo: string; grupos: Grupo[] }[] {
  const secoes = new Map<string, Grupo[]>()
  for (const g of lista) {
    const periodo = g.periodo ?? SEM_PERIODO
    secoes.set(periodo, [...(secoes.get(periodo) ?? []), g])
  }
  return [...secoes].map(([periodo, grupos]) => ({ periodo, grupos }))
}

const plural = (n: number, um: string, varios: string) => `${numeroPtBr(n)} ${n === 1 ? um : varios}`

/**
 * Coleções (Colecoes.dc.html e Grupos.dc.html no celular, PC-Grupos.dc.html no computador).
 * A aba SKC vem primeiro: os objetos e as coleções do usuário (`PainelSkc`); depois, uma aba por obra do
 * pacote, com os grupos da autora por período. A aba escolhida fica no endereço (?obra=…).
 */
export function Colecoes() {
  const [params] = useSearchParams()
  const computador = useBreakpoint() === 'computador'
  const carga = useCarregar(async () => ({ grupos: await grupos(), capitulos: await livrosEmCapitulos() }))
  const todas = useMemo(() => (carga.fase === 'ok' ? obrasDosGrupos(carga.dados.grupos) : []), [carga])
  // as publicações do usuário ficam na aba SKC, com os objetos e as coleções dele, não numa aba de livro (23/12/2026)
  const obras = useMemo(() => todas.filter((o) => o.chave !== PUBLICACOES_SKC), [todas])
  const publicacoes = todas.find((o) => o.chave === PUBLICACOES_SKC)?.grupos
  const aba = obras.find((o) => o.chave === params.get('obra')) ?? null
  // O livro em capítulos (a Nunn; Tarefa 24a, tela 5): os capítulos, como o livro em parágrafos.
  const emCapitulos = aba !== null && carga.fase === 'ok' && aba.grupos.some((g) => carga.dados.capitulos.has(g.publicacao))
  // Com ?obra= ainda carregando não se sabe a aba: nem o painel SKC nem aba marcada até chegarem as obras.
  const esperandoObra = carga.fase === 'carregando' && params.get('obra') !== null

  return (
    <div className="colecoes">
      <TopoDoCelular voltar={{ href: '#/' }} />

      <main>
        <div className="colecoes-cabecalho">
          <h1>Coleções</h1>
          <span className="colecoes-apoio">
            {computador ? 'As suas coleções e os grupos de cada obra, na ordem da autora' : aba ? 'Por obra, com os grupos da autora na ordem dela' : 'Por obra; em SKC, os meus objetos, publicações e coleções'}
          </span>
        </div>

        <nav aria-label="Obras" className="colecoes-abas">
          <Link className="hit" to="/colecoes" replace aria-current={aba === null && !esperandoObra ? 'page' : undefined}>
            SKC
          </Link>
          {obras.map((o) => (
            <Link key={o.chave} className="hit" to={`/colecoes?obra=${encodeURIComponent(o.chave)}`} replace aria-current={aba?.chave === o.chave ? 'page' : undefined}>
              {o.rotulo}
            </Link>
          ))}
        </nav>

        {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}

        {aba === null ? (
          carga.fase !== 'erro' && !esperandoObra && <PainelSkc publicacoes={publicacoes} />
        ) : aba.chave === 'CSSL' ? (
          <SitiosDaCssl obra={aba} computador={computador} />
        ) : emCapitulos ? (
          <CapitulosDoLivroEmCapitulos obra={aba} computador={computador} />
        ) : aba.grupos.some((g) => g.paragrafos !== null) ? (
          <CapitulosDoLivro obra={aba} computador={computador} />
        ) : (
          <section className="colecoes-corpo" aria-label={`Grupos de ${aba.rotulo}`}>
            {computador ? (
              <div className="colecoes-resumo">
                <span>{aba.rotulo} · Grupos da autora</span>
                {/* «Ler o livro» à direita das contagens, no mesmo lugar em todas as obras */}
                <span className="colecoes-resumo-direita">
                  <span className="codigo">
                    {plural(aba.grupos.length, 'grupo', 'grupos')} · {plural(aba.grupos.reduce((s, g) => s + g.objetos, 0), 'objeto', 'objetos')}
                  </span>
                  <LeituraDaObra obra={aba} />
                </span>
              </div>
            ) : (
              <LeituraDaObra obra={aba} />
            )}
            <div className="colecoes-periodos">
              {porPeriodo(aba.grupos).map((p) => (
                <section key={p.periodo} className="colecoes-periodo">
                  <div className="colecoes-secao-titulo">
                    <h2>{p.periodo}</h2>
                  </div>
                  {p.grupos.map((g) => (
                    <Link key={g.id} className="colecoes-grupo" to={`/grupo/${encodeURIComponent(g.id)}`}>
                      {computador && (
                        <span className="colecoes-miniatura">
                          <Miniatura caminho={g.capa?.miniatura ?? null} alt="" />
                        </span>
                      )}
                      <span className="colecoes-grupo-texto">
                        <span className="colecoes-grupo-nome">{tituloDoGrupo(g).texto}</span>
                        <span className="colecoes-grupo-n codigo">
                          {numeroPtBr(g.objetos)}
                          {(computador || g.subcolecoes > 0) && <span className="colecoes-unidade"> {g.objetos === 1 ? 'objeto' : 'objetos'}</span>}
                          {g.subcolecoes > 0 && <span className="colecoes-unidade"> · {plural(g.subcolecoes, 'subcoleção', 'subcoleções')}</span>}
                        </span>
                      </span>
                    </Link>
                  ))}
                </section>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

/**
 * «Ler o livro» na aba de cada obra de leitura, sempre no mesmo lugar (à direita das contagens; no celular, acima da
 * lista): abre o 1º passo do volume. Sem «Continuar» na primeira tela da obra (pedido do usuário de 18/12/2026, 12:39: a
 * posição guardada é por obra e aparecia na aba de outro volume, ex. «IPIAO II: 346» no IPIAO IV). Fora das obras de
 * leitura, nada.
 */
function LeituraDaObra({ obra }: { obra: Obra }) {
  const [g] = obra.grupos
  const sigla = g?.publicacao ?? ''
  const volume = g?.volume ?? ''
  const carga = useCarregar(async () => {
    const doVolume = (await obrasDeLeitura()).find((o) => o.sigla === sigla)?.volumes.find((v) => v.volume === volume)
    return doVolume ? { primeiro: doVolume.primeiro } : null
  }, `${sigla}|${volume}`)
  if (carga.fase !== 'ok' || carga.dados === null) return null
  return (
    <div className="leitura-botoes colecoes-leitura">
      <BotaoDaLeitura para={carga.dados.primeiro} rotulo="Ler o livro" />
    </div>
  )
}

/**
 * A aba da CSSL (pedido do usuário, 18/12/2026): os sítios como os capítulos dos outros livros, consecutivos e lado a lado, na
 * ordem do corpus; «Ler o livro» abre a primeira peça, e as setas da peça seguem uma a uma, de um sítio ao seguinte.
 */
function SitiosDaCssl({ obra, computador }: { obra: Obra; computador: boolean }) {
  const primeira = useCarregar(primeiraPecaDaCssl)
  const objetos = obra.grupos.reduce((t, g) => t + g.objetos, 0)
  const ler =
    primeira.fase === 'ok' && primeira.dados ? (
      <div className="leitura-botoes colecoes-leitura">
        <BotaoDaLeitura
          para={`/item/${encodeURIComponent(primeira.dados.numero)}`}
          rotulo="Ler o livro"
          rotuloAcessivel="Ler o livro: uma peça por vez, de sítio em sítio"
          estado={estadoDoGrupo(primeira.dados.grupoId, primeira.dados.titulo, `/grupo/${encodeURIComponent(primeira.dados.grupoId)}`)}
        />
      </div>
    ) : null
  return (
    <section className="colecoes-corpo" aria-label={`Sítios de ${obra.rotulo}`}>
      {computador ? (
        <div className="colecoes-resumo">
          <span>{obra.rotulo} · sítios, como capítulos, na ordem do corpus</span>
          <span className="colecoes-resumo-direita">
            <span className="codigo">
              {plural(obra.grupos.length, 'sítio', 'sítios')} · {plural(objetos, 'objeto', 'objetos')}
            </span>
            {ler}
          </span>
        </div>
      ) : (
        ler
      )}
      <div className="colecoes-capitulos">
        {obra.grupos.map((g) => (
          <Link key={g.id} className="colecoes-grupo colecoes-capitulo" to={`/grupo/${encodeURIComponent(g.id)}`}>
            {computador && (
              <span className="colecoes-miniatura">
                {g.capa ? (
                  <Miniatura caminho={g.capa.miniatura} alt="" />
                ) : (
                  <span className="colecoes-sem-figura" aria-hidden="true">
                    §
                  </span>
                )}
              </span>
            )}
            <span className="colecoes-grupo-texto">
              <span className="colecoes-grupo-nome">{tituloDoGrupo(g).texto}</span>
              <span className="colecoes-grupo-n">{plural(g.objetos, 'objeto', 'objetos')}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

/**
 * A aba do livro em parágrafos (o GGG; Tarefa 26, tela 3): os capítulos na ordem do livro, sem cabeçalho de período (o
 * capítulo já é a época), cada um com «N figuras · N seções · §§ a–b»; o capítulo sem figura mostra «§» no lugar da miniatura.
 */
function CapitulosDoLivro({ obra, computador }: { obra: Obra; computador: boolean }) {
  const figuras = obra.grupos.reduce((s, g) => s + g.objetos, 0)
  // «Ler o livro» no mesmo lugar das outras obras: abre o primeiro § do livro (pedido do usuário de 18/12/2026, 12:39)
  const primeiro = obra.grupos.reduce<number | null>((m, g) => (g.paragrafos && (m === null || g.paragrafos.primeiro < m) ? g.paragrafos.primeiro : m), null)
  const ler = primeiro === null ? null : (
    <div className="leitura-botoes colecoes-leitura">
      <BotaoDaLeitura para={caminhoDoParagrafo(obra.grupos[0]!.publicacao, primeiro)} rotulo="Ler o livro" />
    </div>
  )
  const paragrafos = obra.grupos.reduce((s, g) => s + (g.paragrafos?.total ?? 0), 0)
  return (
    <section className="colecoes-corpo" aria-label={`Capítulos de ${obra.rotulo}`}>
      {computador ? (
        <div className="colecoes-resumo">
          <span>{obra.rotulo} · capítulos do livro, com as seções dentro</span>
          <span className="colecoes-resumo-direita">
            <span className="codigo">
              {plural(obra.grupos.length, 'capítulo', 'capítulos')} · {textoDeFiguras(figuras)} · {textoDeParagrafos(paragrafos)}
            </span>
            {ler}
          </span>
        </div>
      ) : (
        ler
      )}
      <div className="colecoes-capitulos">
        {obra.grupos.map((g) => (
          <Link key={g.id} className="colecoes-grupo colecoes-capitulo" to={`/grupo/${encodeURIComponent(g.id)}`}>
            {computador && (
              <span className="colecoes-miniatura">
                {g.capa ? (
                  <Miniatura caminho={g.capa.miniatura} alt="" />
                ) : (
                  <span className="colecoes-sem-figura" aria-hidden="true">
                    §
                  </span>
                )}
              </span>
            )}
            <span className="colecoes-grupo-texto">
              <span className="colecoes-grupo-nome">{tituloDoGrupo(g).texto}</span>
              <span className="colecoes-grupo-n">
                {[textoDeFiguras(g.objetos), g.subcolecoes > 0 ? textoDeSecoes(g.subcolecoes) : null, g.paragrafos ? textoDoIntervalo(g.paragrafos) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

/**
 * A aba do livro em capítulos (a Nunn; Tarefa 24a, tela 5): os capítulos na ordem do livro, sem cabeçalho de período, cada um
 * com «N peças · N seções · catálogo Gl. a–b», «N figuras · N seções · pp. a–b» ou «N sítios · pp. a–b»; «Ler o livro» e
 * «Continuar» como no GGG e no IPIAO (q5 A). O capítulo sem figura mostra «§» no lugar da miniatura.
 */
function CapitulosDoLivroEmCapitulos({ obra, computador }: { obra: Obra; computador: boolean }) {
  const resumo = useResumoDosCapitulos(obra.grupos[0]?.publicacao ?? '')
  const doGrupo = (g: Grupo) => resumo.get(g.id)
  const figuras = obra.grupos.reduce((t, g) => t + (doGrupo(g)?.figuras ?? 0), 0)
  const catalogo = obra.grupos.reduce((t, g) => t + (doGrupo(g)?.catalogo ?? 0), 0)
  return (
    <section className="colecoes-corpo" aria-label={`Capítulos de ${obra.rotulo}`}>
      {computador ? (
        <div className="colecoes-resumo">
          <span>{obra.rotulo} · capítulos do livro, com as seções dentro</span>
          <span className="colecoes-resumo-direita">
            <span className="codigo">
              {plural(obra.grupos.length, 'parte', 'partes')} · {plural(figuras, 'figura', 'figuras')} · {plural(catalogo, 'peça do catálogo', 'peças do catálogo')}
            </span>
            <LeituraDaObra obra={obra} />
          </span>
        </div>
      ) : (
        <LeituraDaObra obra={obra} />
      )}
      <div className="colecoes-capitulos">
        {obra.grupos.map((g) => {
          const r = doGrupo(g)
          return (
            <Link key={g.id} className="colecoes-grupo colecoes-capitulo" to={`/grupo/${encodeURIComponent(g.id)}`}>
              {computador && (
                <span className="colecoes-miniatura">
                  {g.capa && r && pecasDe(r) > 0 ? (
                    <Miniatura caminho={g.capa.miniatura} alt="" />
                  ) : (
                    <span className="colecoes-sem-figura" aria-hidden="true">
                      §
                    </span>
                  )}
                </span>
              )}
              <span className="colecoes-grupo-texto">
                <span className="colecoes-grupo-nome">{tituloDoGrupo(g).texto}</span>
                <span className="colecoes-grupo-n">{r ? textoDoCapitulo(r) : ''}</span>
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
