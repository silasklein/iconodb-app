/**
 * A ficha de cada obra das Coleções (a Estante, os Períodos e a página da obra; aprovado pelo usuário em 23/12/2026, 17:44): o
 * título original, os autores e o ano do volume, a capa e quantas peças ela tem em cada período.
 *
 * - O título é sempre o publicado, nunca traduzido (pedido do usuário de 23/12/2026, 16:53).
 * - A capa vem da tabela `capa_da_obra` do pacote (um desenho a traço escolhido por obra); sem a tabela (um pacote de antes), a
 *   tela mostra a da primeira peça da obra.
 * - As peças contam uma vez cada (o objeto, não o item); o período é o do número dela, como no resto do app.
 */
import { livroDaPublicacao } from '../leitura/rotulos'
import { chaveDaObra } from '../telas/obras'
import { CODIGOS_DE_PERIODO } from '../sitios/periodos'
import type { CodigoDePeriodo } from '../objetos-skc/numeracao'
import { ESQUEMA_DA_CSSL } from './arquivos'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas } from './cliente'
import { temColuna, temTabelaDaCssl } from './consultas'
import { DAS_COLECOES_DA_CSSL } from './consultas/cssl'
import { LINGUA_PADRAO } from './linguas'

export interface FichaDaObra {
  /** A chave das Coleções («IPIAO-IV», «GGG», «CSSL»). */
  chave: string
  sigla: string
  volume: string
  /** O título publicado, na língua dele; null se o pacote não o tem. */
  titulo: string | null
  lingua: string
  /** «Schroer, Silvia» */
  autores: string[]
  ano: number | null
  /** O caminho da capa no pacote; null sem capa escolhida. */
  capa: string | null
  /** Quantas peças a obra tem (com e sem período). */
  pecas: number
  periodos: ReadonlyMap<CodigoDePeriodo, number>
  /** As mesmas contas para o livro inteiro (o IPIAO, a MAQ, a YAV), com a peça que está em dois volumes contada uma vez. */
  livro: Contas
  /** Se a obra tem capítulos (grupos) no pacote; sem eles, ela não entra nas Coleções. */
  temGrupos: boolean
  /** Só na CSSL: de quantos sítios são as peças só dela. */
  sitios: number
}

export interface Contas {
  pecas: number
  periodos: ReadonlyMap<CodigoDePeriodo, number>
}

type L = Record<string, unknown>
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const lista = (v: unknown): string[] => {
  try {
    const x: unknown = JSON.parse(String(v ?? '[]'))
    return Array.isArray(x) ? x.filter((a): a is string => typeof a === 'string') : []
  } catch {
    return []
  }
}
const CODIGOS: ReadonlySet<string> = new Set(CODIGOS_DE_PERIODO)

/** A CSSL não é um livro do pacote: o título dela é o do corpus on-line. */
const TITULO_DA_CSSL = 'Corpus of Stamp Seals from the Southern Levant'

let guardadas: { geracao: number; fichas: Promise<Map<string, FichaDaObra>> } | null = null
aoReabrir(() => {
  guardadas = null
})

/** As fichas pela chave da obra. Guardadas até o pacote mudar. */
export function fichasDasObras(): Promise<Map<string, FichaDaObra>> {
  const geracao = geracaoDoBanco()
  if (guardadas?.geracao !== geracao) {
    const fichas = lerFichas()
    guardadas = { geracao, fichas }
    // uma leitura que falhou não fica guardada: a próxima tenta de novo
    fichas.catch(() => {
      if (guardadas?.fichas === fichas) guardadas = null
    })
  }
  return guardadas.fichas
}

async function lerFichas(): Promise<Map<string, FichaDaObra>> {
  const fichas = new Map<string, FichaDaObra>()
  const capas = await lerCapas()
  const contar = (chave: string, linhas: readonly L[]) => {
    const f = fichas.get(chave)
    if (f) Object.assign(f, somar(linhas))
  }
  for (const { sigla, esquema: esq } of await publicacoesAbertas()) {
    // cada obra de um autor (Leith 1997, Leith 2000) tem o título dela; os volumes de um livro só, o do livro
    const titulo = (await temColuna(esq, 'volume', 'title')) ? 'coalesce(v.title, p.title)' : 'p.title'
    const volumes = await executar<L>(
      `SELECT v.volume, coalesce(v.year, p.year) AS ano, coalesce(v.authors, p.authors) AS autores, ${titulo} AS titulo, p.language AS lingua,
              EXISTS (SELECT 1 FROM ${esq}.author_group g WHERE coalesce(g.volume, '') = coalesce(v.volume, '')) AS tem_grupos
         FROM ${esq}.volume v JOIN ${esq}.publication p ON p.sigla = v.publication ORDER BY v.ordinal`,
    )
    for (const v of volumes) {
      const chave = chaveDaObra(sigla, texto(v.volume) ?? '')
      fichas.set(chave, {
        chave,
        sigla,
        volume: texto(v.volume) ?? '',
        titulo: texto(v.titulo),
        lingua: texto(v.lingua) ?? LINGUA_PADRAO,
        autores: lista(v.autores),
        ano: Number(v.ano) || null,
        capa: capas.get(chave) ?? null,
        pecas: 0,
        periodos: new Map(),
        livro: SEM_CONTAS,
        temGrupos: Number(v.tem_grupos) === 1,
        sitios: 0,
      })
    }
    const pecas = await executar<L>(
      `SELECT coalesce(i.volume, '') AS volume, substr(om.object_id, 1, 2) AS periodo, count(DISTINCT om.object_id) AS n
         FROM main.object_member om JOIN ${esq}.item i ON i.id = om.item_id
        WHERE om.publication = $sigla GROUP BY 1, 2`,
      { $sigla: sigla },
    )
    const porVolume = new Map<string, L[]>()
    for (const l of pecas) {
      const chave = chaveDaObra(sigla, texto(l.volume) ?? '')
      porVolume.set(chave, [...(porVolume.get(chave) ?? []), l])
    }
    for (const [chave, linhas] of porVolume) contar(chave, linhas)
  }
  const publicacoes = [...new Set([...fichas.values()].map((f) => f.sigla))]
  const porLivro = new Map<string, L[]>()
  for (const l of await executar<L>(
    `SELECT p.value ->> 'livro' AS livro, substr(om.object_id, 1, 2) AS periodo, count(DISTINCT om.object_id) AS n
       FROM json_each($publicacoes) p JOIN main.object_member om ON om.publication = p.value ->> 'sigla' GROUP BY 1, 2`,
    { $publicacoes: JSON.stringify(publicacoes.map((sigla) => ({ sigla, livro: livroDaPublicacao(sigla) }))) },
  ))
    porLivro.set(String(l.livro), [...(porLivro.get(String(l.livro)) ?? []), l])
  for (const f of fichas.values()) f.livro = somar(porLivro.get(livroDaPublicacao(f.sigla)) ?? [])
  if (await temTabelaDaCssl('cssl_ligacao')) {
    const chave = 'CSSL'
    const [r] = await executar<L>(
      `SELECT count(DISTINCT r.sitio_uuid) AS n FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
        WHERE ${DAS_COLECOES_DA_CSSL} AND g.objeto IS NOT NULL`,
    )
    const sitios = Number(r?.n) || 0
    fichas.set(chave, {
      chave,
      sigla: chave,
      volume: '',
      titulo: TITULO_DA_CSSL,
      lingua: 'en',
      autores: [],
      ano: null,
      capa: capas.get(chave) ?? null,
      pecas: 0,
      periodos: new Map(),
      livro: SEM_CONTAS,
      temGrupos: sitios > 0,
      sitios,
    })
    contar(chave, await executar<L>(`SELECT substr(objeto, 1, 2) AS periodo, count(DISTINCT objeto) AS n FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE objeto IS NOT NULL GROUP BY 1`))
  }
  return fichas
}

const SEM_CONTAS: Contas = { pecas: 0, periodos: new Map() }

function somar(linhas: readonly L[]): Contas {
  const periodos = new Map<CodigoDePeriodo, number>()
  let pecas = 0
  for (const l of linhas) {
    const n = Number(l.n) || 0
    pecas += n
    const p = String(l.periodo ?? '')
    if (n > 0 && CODIGOS.has(p)) periodos.set(p as CodigoDePeriodo, n)
  }
  return { pecas, periodos }
}

async function lerCapas(): Promise<Map<string, string>> {
  const [t] = await executar<L>(`SELECT count(*) AS n FROM main.sqlite_master WHERE type = 'table' AND name = 'capa_da_obra'`)
  if (!Number(t?.n)) return new Map()
  const linhas = await executar<L>('SELECT obra, imagem FROM main.capa_da_obra')
  return new Map(linhas.flatMap((l) => (texto(l.obra) && texto(l.imagem) ? [[String(l.obra), String(l.imagem)] as const] : [])))
}

/** «Schroer, Silvia; Keel, Othmar» → «Schroer, Keel»; mais de três, «Kletter et al.». */
export function sobrenomes(autores: readonly string[]): string {
  const s = autores.map((a) => a.split(',')[0]!.trim()).filter(Boolean)
  return s.length > 2 ? `${s[0]} et al.` : s.join(', ')
}
