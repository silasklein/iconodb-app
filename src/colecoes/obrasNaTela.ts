/**
 * As obras das Coleções, na ordem em que o app as mostra (a Estante e os Períodos; aprovado pelo usuário em 23/12/2026, 17:44):
 * SKC primeiro, com o mesmo peso das outras; depois os livros, um quadro por livro (`livrosDasObras`; o volume escolhe-se na página
 * dele: pedido de 23/12/2026, 22:03); a CSSL por último.
 */
import { useMemo } from 'react'
import { fichasDasObras, sobrenomes, type FichaDaObra } from '../banco/fichasDasObras'
import type { Grupo } from '../banco/tipos'
import { livroDaPublicacao, PUBLICACOES_SKC, rotuloDoLivro } from '../leitura/rotulos'
import type { CodigoDePeriodo } from '../objetos-skc/numeracao'
import { periodoDoNumero } from '../sitios/periodos'
import { chaveDaObra, rotuloDaObra } from '../telas/obras'
import { numeroPtBr } from '../ui/numero'
import { useCarregar } from '../ui/useCarregar'
import { useObjetosSkc } from './objetosSkc'

/** A chave da obra SKC no endereço (`?obra=SKC`). */
export const OBRA_SKC = 'SKC'
export const caminhoDaObra = (chave: string) => `/colecoes?obra=${encodeURIComponent(chave)}`

export interface Obra {
  chave: string
  sigla: string
  volume: string
  rotulo: string
  /** Os grupos de cima, na ordem do livro (a SKC: as publicações do usuário); vazio enquanto eles não chegam. */
  grupos: Grupo[]
}

export interface ObraNaTela extends Obra {
  ficha: FichaDaObra | null
  capa: string | null
  /** Embaixo da sigla: «Schroer, Keel»; na CSSL, «Selos, 247 sítios»; na SKC, «Meus». */
  apoio: string
  /** «2010»; no livro de vários volumes, do primeiro ao último: «2005–2018». */
  ano: string | null
  pecas: number
  periodos: ReadonlyMap<CodigoDePeriodo, number>
}

const ORDEM: readonly string[] = ['IPIAO', 'GGG', 'IDD', 'KEEL', 'KEELII', 'HERRMANN', 'NUNN', 'UEHLINGER', 'LEITH', 'MESHORER', 'WYSSMANN', 'FREVEL', 'ERLICH', 'FIGUERAS', 'BECK', 'BENSHLOMO', 'PRESS', 'PAZ', 'NEGBI', 'MOOREY', 'BRIFFA', 'DARBY', 'KLETTER', 'HULSTER', 'KAM', 'KATZ', 'MAQ', 'MAQII', 'YAV']
const posicao = (sigla: string) => (sigla === 'CSSL' ? 999 : ORDEM.includes(sigla) ? ORDEM.indexOf(sigla) : ORDEM.length)
/** Na ordem da Estante; os volumes de uma obra ficam na ordem em que vieram (`sort` não troca os iguais). */
const naOrdem = (obras: readonly Obra[]): Obra[] => [...obras].sort((a, b) => posicao(a.sigla) - posicao(b.sigla))

/** As obras só com as fichas: a Estante e os Períodos não esperam a lista de todos os capítulos (3 s na 1ª visita). */
const obrasDasFichas = (fichas: ReadonlyMap<string, FichaDaObra>): Obra[] =>
  naOrdem(
    [...fichas.values()]
      .filter((f) => f.temGrupos && f.sigla !== PUBLICACOES_SKC)
      .map((f) => ({ chave: f.chave, sigla: f.sigla, volume: f.volume, rotulo: rotuloDaObra(f.sigla, f.volume), grupos: [] })),
  )

/** As obras do pacote que têm grupos, na ordem da Estante; as publicações do usuário ficam na SKC, à parte. */
export function obrasDosGrupos(todos: readonly Grupo[]): { obras: Obra[]; publicacoes: Grupo[] } {
  const obras = new Map<string, Obra>()
  const publicacoes: Grupo[] = []
  for (const g of todos) {
    if (g.publicacao === PUBLICACOES_SKC) {
      publicacoes.push(g)
      continue
    }
    const chave = chaveDaObra(g.publicacao, g.volume)
    const obra = obras.get(chave) ?? { chave, sigla: g.publicacao, volume: g.volume, rotulo: rotuloDaObra(g.publicacao, g.volume), grupos: [] }
    obra.grupos.push(g)
    obras.set(chave, obra)
  }
  return { obras: naOrdem([...obras.values()]), publicacoes }
}

/**
 * Os livros da Estante e dos Períodos: os volumes de um livro (o IPIAO, a MAQ, a YAV) num quadro só, com a capa do primeiro, os
 * autores de todos e os anos do primeiro ao último. O link abre o primeiro volume, com os outros no seletor da página.
 */
export function livrosDasObras(obras: readonly ObraNaTela[]): ObraNaTela[] {
  const livros = new Map<string, ObraNaTela[]>()
  for (const o of obras) {
    const livro = livroDaPublicacao(o.sigla)
    livros.set(livro, [...(livros.get(livro) ?? []), o])
  }
  return [...livros].map(([livro, volumes]) => {
    const [primeiro] = volumes
    // o volume que é um ano (os livros de Keel) não entra no nome do quadro: «Keel», com o ano embaixo (pedido do usuário, 25/12/2026)
    if (volumes.length === 1) return /^\d{4}$/.test(primeiro!.volume) ? { ...primeiro!, rotulo: rotuloDoLivro(livro) } : primeiro!
    const anos = [...new Set(volumes.flatMap((v) => (v.ano === null ? [] : [v.ano])))].sort()
    const contas = primeiro!.ficha?.livro
    return {
      ...primeiro!,
      chave: livro,
      rotulo: rotuloDoLivro(livro),
      capa: volumes.find((v) => v.capa)?.capa ?? null,
      apoio: sobrenomes([...new Set(volumes.flatMap((v) => v.ficha?.autores ?? []))]),
      ano: anos.length > 1 ? `${anos[0]}–${anos[anos.length - 1]}` : (anos[0] ?? null),
      pecas: contas?.pecas ?? 0,
      periodos: contas?.periodos ?? new Map(),
    }
  })
}

const capaDosGrupos = (grupos: readonly Grupo[]) => grupos.find((g) => g.capa)?.capa?.miniatura ?? null

/**
 * As obras com a ficha, a capa e as contagens; a SKC soma os objetos do usuário às peças das publicações dele. `dosGrupos` é null
 * enquanto os grupos não chegam: aí as obras saem das fichas. Sem nenhuma das duas, `doPacote` é null (a tela espera); a SKC,
 * que é do usuário, não espera nada.
 */
export function useObrasNaTela(dosGrupos: readonly Obra[] | null, publicacoes: readonly Grupo[]): { skc: ObraNaTela; doPacote: ObraNaTela[] | null } {
  const carga = useCarregar(fichasDasObras)
  const fichas = carga.fase === 'ok' ? carga.dados : null
  const meus = useObjetosSkc()
  return useMemo(() => {
    const obras = dosGrupos ?? (fichas ? obrasDasFichas(fichas) : null)
    const doPacote = (obras ?? []).map((o): ObraNaTela => {
      const ficha = fichas?.get(o.chave) ?? null
      const cssl = o.chave === 'CSSL'
      const sitios = ficha?.sitios ?? o.grupos.length
      return {
        ...o,
        ficha,
        // a capa escolhida; sem ela (pacote de antes), a da primeira peça, só depois de saber que não há escolhida
        capa: ficha ? (ficha.capa ?? capaDosGrupos(o.grupos)) : null,
        apoio: cssl ? `Selos, ${numeroPtBr(sitios)} ${sitios === 1 ? 'sítio' : 'sítios'}` : sobrenomes(ficha?.autores ?? []),
        ano: ficha?.ano ? String(ficha.ano) : null,
        pecas: ficha?.pecas ?? 0,
        periodos: ficha?.periodos ?? new Map(),
      }
    })
    const minhas = fichas?.get(PUBLICACOES_SKC) ?? null
    const periodos = new Map(minhas?.periodos ?? [])
    for (const m of meus) {
      const p = periodoDoNumero(m.numero) ?? m.periodo ?? null
      if (p) periodos.set(p, (periodos.get(p) ?? 0) + 1)
    }
    const skc: ObraNaTela = {
      chave: OBRA_SKC,
      sigla: OBRA_SKC,
      volume: '',
      rotulo: OBRA_SKC,
      grupos: [...publicacoes],
      ficha: null,
      capa: fichas ? (minhas?.capa ?? capaDosGrupos(publicacoes)) : null,
      apoio: 'Meus',
      ano: null,
      pecas: (minhas?.pecas ?? 0) + meus.length,
      periodos,
    }
    return { skc, doPacote: obras && doPacote }
  }, [dosGrupos, publicacoes, fichas, meus])
}
