import { useId } from 'react'
import { Link } from 'react-router'
import { resumoDosCapitulos, secoesDeTexto, type ResumoNoCapitulo } from '../banco/leitura'
import type { AbbildungDoGrupo, GrupoDetalhe, SubcolecaoResumo } from '../banco/tipos'
import { FIGURAS_MARCADAS, rotuloDoLivro } from '../leitura/rotulos'
import { Icon } from '../ui/Icon'
import { numeroPtBr } from '../ui/numero'
import { numeroComoImpresso, rotuloDaSubcolecao } from '../ui/tituloDoGrupo'
import { useCarregar } from '../ui/useCarregar'
import { linguaDaObra, linguaDoId } from '../banco/linguas'
import { abreviaturaDoCapitulo } from '../leitura/ordemDosCapitulos'
import './LivroEmParagrafos.css'
import './LivroEmCapitulos.css'

/*
 * O livro em capítulos nas Coleções (a Nunn; Tarefa 24a, tela 5 aprovada, decisão 110 q5 A): o capítulo é o grupo de cima, a
 * seção e o bloco do catálogo são as subcoleções; «Ler o livro», «Ler o capítulo», «Ler a seção» e «Ler o bloco» abrem a leitura
 * (como no GGG). O livro aparece como «Nunn», não pela sigla.
 */

const contar = (n: number, um: string, varios: string) => `${numeroPtBr(n)} ${n === 1 ? um : varios}`
export const textoDePecas = (n: number) => contar(n, 'peça', 'peças')
const textoDeFiguras = (n: number) => contar(n, 'figura', 'figuras')
const textoDeSecoes = (n: number) => contar(n, 'seção', 'seções')
const textoDeSitios = (n: number) => contar(n, 'sítio', 'sítios')

/** «pp. 47–49», ou «p. 47» quando é uma só. */
export const textoDasPaginas = (p: NonNullable<ResumoNoCapitulo['paginas']>) => (p.de === p.ate ? `p. ${p.de}` : `pp. ${p.de}–${p.ate}`)

/** Todas as peças do grupo (o catálogo e as figuras). */
export const pecasDe = (r: ResumoNoCapitulo) => r.catalogo + r.figuras
/** As peças do capítulo: no Keel, os objetos, como na lista delas (a mesma peça pode estar em duas figuras, e a planta e o mapa não são peças). */
export const pecasDoCapitulo = (g: { publicacao: string; objetos: number }, r: ResumoNoCapitulo) => (FIGURAS_MARCADAS.has(g.publicacao) && g.objetos > 0 ? g.objetos : pecasDe(r))

/**
 * A linha do capítulo na aba da obra e no alto da página dele: com catálogo, «41 peças · 3 seções · catálogo Gl. 1–40»; o
 * Apêndice, «2 sítios · pp. 197–251»; com figuras, «24 figuras · 3 seções · pp. 35–81»; sem peças, «pp. 7–12 · 3 seções».
 */
export function textoDoCapitulo(r: ResumoNoCapitulo): string {
  const secoes = r.secoes > 0 ? textoDeSecoes(r.secoes) : null
  const paginas = r.paginas ? textoDasPaginas(r.paginas) : null
  const partes =
    r.catalogo > 0
      ? [textoDePecas(pecasDe(r)), secoes, r.faixa ? `catálogo ${r.faixa}` : null]
      : r.sitios > 0
        ? [textoDeSitios(r.sitios), paginas]
        : r.figuras > 0
          ? [textoDeFiguras(r.figuras), secoes, paginas]
          : [paginas, secoes]
  return partes.filter(Boolean).join(' · ')
}

/** «Gl. 1–20 · 2 sem figura» (o bloco do catálogo) ou «pp. 82–95» (a seção): o detalhe sob o título da linha. */
export function detalheDaSubcolecao(r: ResumoNoCapitulo | undefined): string | undefined {
  if (!r) return undefined
  if (r.cabecalho) return [r.faixa, r.semFigura > 0 ? `${numeroPtBr(r.semFigura)} sem figura` : null].filter(Boolean).join(' · ') || undefined
  return r.paginas ? textoDasPaginas(r.paginas) : undefined
}

/** «21 peças · Gl. 1–20 · 2 sem figura no livro» (o bloco aberto) ou «12 peças · pp. 82–95» (a seção aberta). */
export function textoDaSubcolecaoAberta(r: ResumoNoCapitulo | undefined, objetos: number): string {
  if (!r) return textoDePecas(objetos)
  if (r.cabecalho) return [textoDePecas(objetos), r.faixa, r.semFigura > 0 ? `${numeroPtBr(r.semFigura)} sem figura no livro` : null].filter(Boolean).join(' · ')
  // a seção só de texto: as páginas bastam (antes, «0 peças»)
  return [objetos || !r.paginas ? textoDePecas(objetos) : null, r.paginas ? textoDasPaginas(r.paginas) : null].filter(Boolean).join(' · ')
}

/** O número da seção ou do bloco como o livro imprime, com o ponto: «A.», «A. I. 1.». */
export const numeroNaLista = (numero: string) => (numero ? `${numeroComoImpresso(numero.replace(/\.$/, ''))}.` : '')

/** O título da seção ou do bloco com o número: «A. I. 1. O primeiro grupo». */
export const tituloNaLista = (s: Pick<SubcolecaoResumo, 'numero' | 'titulo'>) => rotuloDaSubcolecao(s.numero, s.titulo)

/** «Nunn · Capítulo 3»; o capítulo sem número (a Introdução, o Apêndice), só o livro. */
export const rotuloDoCapituloNoLivro = (sigla: string, numero: string | null) => [rotuloDoLivro(sigla), numero ? `Capítulo ${numero.replace(/\.$/, '')}` : null].filter(Boolean).join(' · ')

/** «Nunn · Kap. 3 · C. Catálogo» (o bloco) ou «Nunn · Kap. 3» (a seção): o rótulo de cima da subcoleção aberta. */
export function rotuloDaSubcolecaoNoLivro(sigla: string, numeroDoCapitulo: string | null, r: ResumoNoCapitulo | undefined): string {
  return [rotuloDoLivro(sigla), numeroDoCapitulo ? `${abreviaturaDoCapitulo(linguaDaObra(sigla))} ${numeroDoCapitulo.replace(/\.$/, '')}` : null, r?.cabecalho?.texto ?? null].filter(Boolean).join(' · ')
}

/** O grupo de cima é um livro inteiro do usuário, com capítulos que têm as suas seções («2025b. O código devorado»)? Nos outros livros, o grupo de cima é o capítulo. */
export const ehLivro = (g: Pick<GrupoDetalhe, 'publicacao' | 'emCapitulos' | 'subcolecoes'>): boolean => g.publicacao === 'KLEIN' && !!g.emCapitulos && g.subcolecoes.some((s) => s.texto)

/** A linha de uma publicação do usuário, e a de um capítulo do Keel: «72 peças · 12 capítulos · pp. 13–416» (o número de figura não é um catálogo). */
export const textoDaPublicacao = (g: Pick<GrupoDetalhe, 'publicacao' | 'objetos' | 'emCapitulos' | 'subcolecoes'>, r: ResumoNoCapitulo): string =>
  [
    g.objetos > 0 ? textoDePecas(g.objetos) : null,
    ehLivro(g) ? `${numeroPtBr(capitulosDoLivro(g))} capítulos` : r.secoes > 0 ? textoDeSecoes(r.secoes) : null,
    r.paginas ? textoDasPaginas(r.paginas) : null,
  ]
    .filter(Boolean)
    .join(' · ')

/** Os capítulos numerados do livro (fora os agradecimentos, a apresentação e as referências). */
export const capitulosDoLivro = (g: Pick<GrupoDetalhe, 'subcolecoes'>): number => g.subcolecoes.filter((s) => /^\d+\.?\s/.test(s.titulo)).length

/** O resumo de cada grupo do livro (`resumoDosCapitulos`), quando chega; vazio enquanto carrega ou com erro. */
export function useResumoDosCapitulos(sigla: string): ReadonlyMap<string, ResumoNoCapitulo> {
  const carga = useCarregar(() => resumoDosCapitulos(sigla), sigla)
  return carga.fase === 'ok' ? carga.dados : VAZIO
}
const VAZIO: ReadonlyMap<string, ResumoNoCapitulo> = new Map()

/**
 * Para onde leva a linha de uma seção: a de texto abre logo o texto (relato do usuário, 26/12/2026); as outras (o capítulo com seções, o
 * bloco do catálogo), a página delas. A seção sem peça já traz a rota (`s.leitura`); a que lê peças no texto, quando a ordem do livro chega.
 * A de texto vai sem a marca «veio do capítulo»: a leitura volta pelo histórico.
 */
export function useLinhaDaSecao(sigla: string): (s: SubcolecaoResumo, pagina: string, estado?: unknown) => { to: string; state?: unknown } {
  const carga = useCarregar(() => secoesDeTexto(sigla), sigla)
  const textos = carga.fase === 'ok' ? carga.dados : null
  return (s, pagina, estado) => {
    const texto = s.leitura ?? textos?.get(s.id)
    return texto ? { to: texto } : { to: pagina, state: estado }
  }
}

/**
 * «Ler o capítulo pp. 82–124, em sequência» (o link de texto do capítulo) ou «Ler a seção», «Ler o bloco» (o botão contornado):
 * abre o 1º passo do grupo na leitura. Sem passo, nada.
 */
export function LerNoCapitulo({ rota, rotulo, paginas = null, botao = false }: { rota: string | null; rotulo: string; paginas?: ResumoNoCapitulo['paginas']; botao?: boolean }) {
  if (!rota) return null
  return (
    <Link className={botao ? 'ler-paragrafos ler-paragrafos-botao' : 'ler-paragrafos'} to={rota}>
      <Icon name="livro" size={botao ? 18 : 16} />
      <span className="ler-paragrafos-rotulo">{rotulo}</span>
      {!botao && paginas && <span className="ler-paragrafos-intervalo"> {textoDasPaginas(paginas)}, em sequência</span>}
    </Link>
  )
}

/**
 * As subcoleções em ordem, separadas: as seções primeiro, e então cada cabeçalho do catálogo («C. Catálogo») com os blocos
 * dele (tela 5b da Nunn).
 */
export function partesDaLista(subcolecoes: readonly SubcolecaoResumo[], resumo: ReadonlyMap<string, ResumoNoCapitulo>) {
  const secoes = subcolecoes.filter((s) => !resumo.get(s.id)?.cabecalho)
  const blocos = new Map<string, { cabecalho: NonNullable<ResumoNoCapitulo['cabecalho']>; subcolecoes: SubcolecaoResumo[] }>()
  for (const s of subcolecoes) {
    const c = resumo.get(s.id)?.cabecalho
    if (!c) continue
    const atual = blocos.get(c.texto) ?? { cabecalho: c, subcolecoes: [] }
    atual.subcolecoes.push(s)
    blocos.set(c.texto, atual)
  }
  return { secoes, blocos: [...blocos.values()] }
}

/**
 * O bloco «Abbildungen» do capítulo ou da seção (Tarefa 25b da Nunn; decisão 106): as Abbildungen não são peças e ficam fora da
 * grade e das contagens; cada uma aparece aqui com o rótulo impresso («Nunn Abb. 5») e o título da legenda, e abre a página dela.
 * Sem Abbildungen, nada. `estado`: o do grupo, como nos cartões (o Voltar da página da figura volta aqui).
 */
export function AbbildungenDoGrupo({ lista, estado, className }: { lista: readonly AbbildungDoGrupo[] | undefined; estado?: unknown; className?: string }) {
  const id = useId()
  if (!lista || lista.length === 0) return null
  return (
    <section className={['grupo-subcolecoes', 'abbildungen-do-grupo', className].filter(Boolean).join(' ')} aria-labelledby={id}>
      <div className="grupo-objetos-topo">
        <h2 id={id}>
          {/* «Abbildungen» é a palavra do livro alemão (a Nunn); a MAQ (francês) e a KATZ (inglês) têm pranchas e figuras: «Figuras» */}
          {linguaDoId(lista[0]!.itemId) === 'de' ? <span lang="de">Abbildungen</span> : 'Figuras'} <span className="codigo">{numeroPtBr(lista.length)}</span>
        </h2>
      </div>
      <ul className="grupo-subcolecoes-lista">
        {lista.map((a) => (
          <li key={a.itemId}>
            <Link className="grupo-subcolecao abbildung-do-grupo" to={`/item/${encodeURIComponent(a.itemId)}`} state={estado}>
              <span className="grupo-subcolecao-numero codigo">{a.rotulo}</span>
              <span className="grupo-subcolecao-titulo" lang={a.lang}>
                {a.titulo ?? ''}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
