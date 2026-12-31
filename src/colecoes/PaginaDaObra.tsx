import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router'
import { estadoDoGrupo } from '../app/origem'
import { primeiraPecaDaCssl, type Grupo } from '../banco/consultas'
import { comecoDoVolume } from '../banco/leitura'
import { caminhoDoParagrafo } from '../banco/paragrafos'
import { excertoDoLivro, livroDaPublicacao, rotuloDoLivro, volumeNoLivro } from '../leitura/rotulos'
import { pecasDe, pecasDoCapitulo, textoDasPaginas, textoDePecas, useResumoDosCapitulos } from '../telas/LivroEmCapitulos'
import { textoDoIntervalo } from '../telas/LivroEmParagrafos'
import { tituloDoGrupo } from '../telas/obras'
import { rotuloDaSubcolecao } from '../ui/tituloDoGrupo'
import { Icon } from '../ui/Icon'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { Miniatura } from '../ui/Miniatura'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import { caminhoDaObra, type ObraNaTela } from './obrasNaTela'
import '../ui/Tooltip.css'
import '../ui/IconButton.css'
import './PaginaDaObra.css'

/**
 * A página de uma obra nas Coleções (o desenho «depois do clique», aprovado em 23/12/2026, 17:44): o desenho da obra, a sigla, o
 * título publicado, os autores e o ano, o livro aberto (ler), os volumes, e os capítulos com uma imagem cada.
 * No celular o desenho fica ao lado do nome, e o capítulo só de texto é uma linha com as páginas (aprovado em 25/12/2026, 20:23).
 */
export function PaginaDaObra({ obra, volumes, children }: { obra: ObraNaTela; volumes: readonly ObraNaTela[]; children: ReactNode }) {
  const computador = useBreakpoint() === 'computador'
  const ler = useLerAObra(obra)
  const { ficha } = obra
  // o volume está no seletor, e o ano, debaixo do nome: «IPIAO», e não «IPIAO I»; «Keel», e não «Keel 1972»
  const soONome = volumes.length > 1 || (obra.volume !== '' && obra.volume === obra.ano)
  const autores = [ficha?.autores.join('; '), obra.chave === 'CSSL' ? obra.apoio.replace(/^Selos, /, '') : null, obra.ano].filter(Boolean).join(' · ')
  return (
    <div className="obra-pagina">
      <header className={obra.capa ? 'obra-cabeca' : 'obra-cabeca obra-sem-capa'}>
        {computador && (
          <Link className="obra-trilha hit" to="/colecoes">
            <Icon name="voltar" size={18} />
            Coleções
          </Link>
        )}
        {/* a obra só de texto (Leith 2020) não tem capa: o nome começa na margem */}
        {obra.capa && (
          <div className="obra-capa" aria-hidden="true">
            <Miniatura caminho={obra.capa} alt="" />
          </div>
        )}
        <div className="obra-identidade">
          <div className="obra-nome">
            <h1>{soONome ? rotuloDoLivro(livroDaPublicacao(obra.sigla)) : obra.rotulo}</h1>
            {autores && <p className="obra-autores">{autores}</p>}
            {excertoDoLivro(obra.sigla) && <p className="obra-autores">Excerto: {excertoDoLivro(obra.sigla)}</p>}
          </div>
          {ficha?.titulo && (
            <p className="obra-titulo" lang={ficha.lingua}>
              {semQuebraNosSinais(ficha.titulo)}
            </p>
          )}
        </div>
        {(ler || volumes.length > 1) && (
          <div className="obra-acoes">
            {ler && (
              <Link className="icon-button obra-ler tip-start" to={ler.para} state={ler.estado} aria-label={ler.rotulo} data-tip="Ler o livro">
                <Icon name="livro" size={24} />
              </Link>
            )}
            {volumes.length > 1 && (
              <nav className="obra-volumes" aria-label="Volumes">
                {volumes.map((v) => (
                  <Link key={v.chave} to={caminhoDaObra(v.chave)} replace aria-label={v.rotulo} aria-current={v.chave === obra.chave ? 'page' : undefined}>
                    <span>{volumeNoLivro(v.sigla, v.volume)}</span>
                    {v.ano && v.ano !== v.volume && <span className="obra-volume-ano">{v.ano}</span>}
                  </Link>
                ))}
              </nav>
            )}
          </div>
        )}
      </header>
      <div className="obra-corpo">{children}</div>
    </div>
  )
}

/** O espaço francês antes de «:» e de «»», e depois de «: a linha não quebra nele. */
const semQuebraNosSinais = (t: string) => t.replace(/ ([»:;?!])/g, '\u00a0$1').replace(/« /g, '«\u00a0')

interface Leitura {
  para: string
  rotulo: string
  estado?: unknown
}

/**
 * «Ler o livro»: o 1º passo da leitura do volume, o 1º § do livro em parágrafos, ou a 1ª peça da CSSL (as setas dela seguem de sítio
 * em sítio). Sem «Continuar» (pedido do usuário de 18/12/2026, 12:39). Fora das obras de leitura, nada.
 */
function useLerAObra(obra: ObraNaTela): Leitura | null {
  const [g] = obra.grupos
  const carga = useCarregar(async (): Promise<Leitura | null> => {
    if (!g || g.publicacao === 'KLEIN') return null
    if (obra.chave === 'CSSL') {
      const p = await primeiraPecaDaCssl()
      return p
        ? {
            para: `/item/${encodeURIComponent(p.numero)}`,
            rotulo: 'Ler o livro: uma peça por vez, de sítio em sítio',
            estado: estadoDoGrupo(p.grupoId, p.titulo, `/grupo/${encodeURIComponent(p.grupoId)}`),
          }
        : null
    }
    const paragrafos = obra.grupos.flatMap((x) => (x.paragrafos ? [x.paragrafos.primeiro] : []))
    if (paragrafos.length > 0) return { para: caminhoDoParagrafo(g.publicacao, Math.min(...paragrafos)), rotulo: 'Ler o livro' }
    const comeco = await comecoDoVolume(g.publicacao, g.volume)
    return comeco ? { para: comeco, rotulo: 'Ler o livro' } : null
  }, `${obra.chave}|${obra.grupos.length}`)
  return carga.fase === 'ok' ? carga.dados : null
}

const SEM_PERIODO = 'Sem período'

/**
 * Os grupos da obra de catálogo por período, na ordem do livro. O livro em parágrafos ou em capítulos e a CSSL ficam numa seção só,
 * sem título: o capítulo já é a época (Tarefa 26, tela 3).
 */
function porPeriodo(lista: readonly Grupo[]): { periodo: string | null; grupos: Grupo[] }[] {
  if (lista.some((g) => g.paragrafos || g.emCapitulos || g.publicacao === 'CSSL') || lista.every((g) => g.periodo === null)) return [{ periodo: null, grupos: [...lista] }]
  // em sequência: o período que volta (o IPIAO IV: os temas por fase, e então as referências bíblicas da época toda) abre outra seção
  const secoes: { periodo: string; grupos: Grupo[] }[] = []
  for (const g of lista) {
    const periodo = g.periodo ?? SEM_PERIODO
    const ultima = secoes[secoes.length - 1]
    if (ultima?.periodo === periodo) ultima.grupos.push(g)
    else secoes.push({ periodo, grupos: [g] })
  }
  return secoes
}

/** Na ordem do livro, os capítulos seguidos com desenho e os seguidos só de texto: estes são linhas, sem o quadro vazio do desenho. */
export function emBlocos(grupos: readonly Grupo[]): { comImagem: boolean; grupos: Grupo[] }[] {
  const blocos: { comImagem: boolean; grupos: Grupo[] }[] = []
  for (const g of grupos) {
    const comImagem = g.capa !== null
    const ultimo = blocos[blocos.length - 1]
    if (ultimo?.comImagem === comImagem) ultimo.grupos.push(g)
    else blocos.push({ comImagem, grupos: [g] })
  }
  return blocos
}

/** Os capítulos (ou grupos) da obra, cada um com uma imagem dele; a CSSL, os sítios em linhas (são mais de duzentos). */
export function CapitulosDaObra({ obra }: { obra: ObraNaTela }) {
  const computador = useBreakpoint() === 'computador'
  const resumo = useResumoDosCapitulos(obra.grupos.some((g) => g.emCapitulos) ? obra.grupos[0]!.publicacao : '')
  const cssl = obra.chave === 'CSSL'
  // com os capítulos de texto (o IPIAO), a lista é o sumário do livro: todo título leva o número dele («1. Animais»)
  const sumario = obra.grupos.some((g) => g.texto)
  // o volume de vários autores: no computador, uma lista só, na ordem do livro, com quem escreveu cada capítulo
  const artigos = obra.grupos.some((g) => g.autores)
  const nome = (g: Grupo) => (sumario ? rotuloDaSubcolecao(g.numero, g.titulo) : tituloDoGrupo(g).texto)
  const contagem = (g: Grupo): string => {
    if (g.texto) return g.texto.paginas ? textoDasPaginas(g.texto.paginas) : ''
    const r = resumo.get(g.id)
    if (r) return pecasDe(r) > 0 ? textoDePecas(pecasDoCapitulo(g, r)) : r.paginas ? textoDasPaginas(r.paginas) : ''
    if (g.objetos > 0 || !g.paragrafos) return g.emCapitulos ? '' : textoDePecas(g.objetos)
    return textoDoIntervalo(g.paragrafos)
  }
  return (
    <section className={cssl ? 'obra-capitulos obra-sitios' : 'obra-capitulos'} aria-label={cssl ? `Sítios de ${obra.rotulo}` : `Capítulos de ${obra.rotulo}`}>
      {porPeriodo(obra.grupos).map((p) => (
        <Fragment key={p.grupos[0]!.id}>
          {p.periodo !== null && !(p.grupos.length === 1 && nome(p.grupos[0]!) === p.periodo) && <h2>{p.periodo}</h2>}
          {(artigos && computador ? [{ comImagem: true, grupos: p.grupos }] : emBlocos(p.grupos)).map((b) => (
            <div key={b.grupos[0]!.id} className={artigos && computador ? 'obra-grupos obra-artigos' : b.comImagem ? 'obra-grupos' : 'obra-grupos obra-textos'}>
              {b.grupos.map((g) => (
                <Link key={g.id} className="obra-grupo" to={g.leitura ?? `/grupo/${encodeURIComponent(g.id)}`}>
                  {b.comImagem && (!cssl || computador) && (
                    <span className="obra-grupo-capa" aria-hidden="true">
                      {g.capa && (g.capa.peca && g.capa.numero ? <MiniaturaDoObjeto numero={g.capa.numero} caminho={g.capa.miniatura} alt="" soDesenho /> : <Miniatura caminho={g.capa.miniatura} alt="" />)}
                    </span>
                  )}
                  <span className="obra-grupo-texto">
                    <span className="obra-grupo-nome">
                      {nome(g)}
                      {g.autores && <span className="obra-grupo-autores">{g.autores}</span>}
                    </span>
                    <span className="obra-grupo-n">{contagem(g)}</span>
                  </span>
                </Link>
              ))}
            </div>
          ))}
        </Fragment>
      ))}
    </section>
  )
}
