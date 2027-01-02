/**
 * As consultas da leitura de uma obra de catálogo (o IPIAO no formato do §; Tarefa 3 do plano «O IPIAO lido no formato do §»).
 * Só o SQL e a montagem: a ordem vem de `ordemDaObra` (src/leitura/ordem.ts), calculada uma vez por obra e por pacote aberto
 * (`geracaoDoBanco`, e esquecida em `aoReabrir`); o detalhe de um passo, sob demanda.
 *
 * Uma obra de leitura é a publicação aberta que tem entradas de catálogo (`item.kind = 'catalog'`), não é livro em parágrafos
 * (`livrosEmParagrafos`) e não é tradução (`publication.translation_of`). Os trechos do volume são os de locator `<vol>.S.<p>`
 * e kind `running_text`, `period_overview` ou `caption`; as entradas, as do catálogo do volume.
 */
import { rotaDaEntrada, rotaDoTrecho } from './rotasDaLeitura'
import { ehListaDeLiteratura, type ObraDaLista } from '../leitura/listaDeLiteratura'
import { aoReabrir, executar, geracaoDoBanco, publicacoesAbertas, type PublicacaoAberta } from './cliente'
import { linguaDaObra } from './linguas'
import { diferencasDe, paralelosDaSecao, versaoDaSecao } from '../leitura/versaoNova'
import { edicaoInglesa, inglesDosTrechos, tituloEmIngles } from '../leitura/inglesDoUsuario'
import { letrasDosTrechos } from '../texto/letraDoLivro'
import {
  apelidosDosItens,
  caminhoDasLinhas,
  caminhoDoGrupo,
  caminhoDoTrecho,
  colunaDoCaminho,
  grafiasDoPacote,
  hipotesesDosTrechos,
  livrosEmCapitulos,
  livrosEmParagrafos,
  numerosDosItens,
  resumosDosItens,
  tabelaDoComum,
  temColuna,
  temSubcolecoes,
  termos,
  trechosDoLivro,
} from './consultas'
import { caminhoDoParagrafo, dividirEmFrases, fraseDaCitacao, fraseQueCitaAPeca, numeroDoParagrafo, semChamadas } from './paragrafos'
import { formatarReferencias } from './referencias'
import type {
  EstadoDaTraducao,
  GrupoNoCaminho,
  LinhaDaLeitura,
  LugarDoAchado,
  ParteDaTrilha,
  ObraDeLeitura,
  PassoDetalhe,
  ReferenciaDaSecao,
  ReferenciaDoParagrafo,
  RemissaoDaSecao,
  SecaoDetalhe,
  SecaoQueCita,
  TituloNaLingua,
  VizinhoDaLeitura,
} from './tipos'
import { escalaDasMedidas, medidaEmPortugues } from '../leitura/linksDaSecao'
import { FIGURAS_MARCADAS, livroComVolume, LIVROS_PELOS_NOMES, outraObraDoAutor, pecaNoLivro, PUBLICACOES_SKC, semORotulo } from '../leitura/rotulos'
import { cabecalhosQueComecam, prefixoComum, trilhaDoPasso, type GrupoDaTrilha } from '../leitura/trilha'
import { numeroComoImpresso } from '../ui/tituloDoGrupo'
import { entradasDoMapa, MAPAS_DO_LIVRO } from '../leitura/mapasDoLivro'
import { chaveDaEntradaComSerie, lugaresDasLidas, ordemDoLivroEmCapitulos, type EntradaDoCapitulo, type GrupoDoCapitulo, type TrechoDoCapitulo } from '../leitura/ordemDosCapitulos'
import {
  ordemDaObra,
  paginaDoLocator,
  partesDoVolume,
  type EntradaParaOrdem,
  type ParteDoVolume,
  type GrupoParaOrdem,
  type PassoDaLeitura,
  type TipoDeTexto,
  type TrechoParaOrdem,
  type VolumeParaOrdem,
} from '../leitura/ordem'

type L = Record<string, unknown>

const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
const ids = (lista: readonly string[]) => JSON.stringify(lista)
const EM_IDS = '(SELECT value FROM json_each($ids))'
const cmpTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export { rotaDaEntrada, rotaDoTrecho }

/** A rota da peça na leitura: o passo dela ou, na peça lida no texto corrido, o trecho que a lê. */
const rotaDaPeca = (ordem: OrdemDaObra, itemId: string, i: number) => {
  const trecho = ordem.trechoDaPeca.get(itemId)
  return trecho !== undefined && ordem.passos[i]!.tipo === 'texto' ? rotaDoTrecho(ordem.sigla, trecho) : rotaDoPasso(ordem.sigla, ordem.passos[i]!)
}
const rotaDoPasso = (sigla: string, p: PassoDaLeitura) => (p.tipo === 'texto' ? rotaDoTrecho(sigla, p.chave) : rotaDaEntrada(sigla, p.chave))

/**
 * O rótulo do volume e da obra no título: «TESTE I» (a publicação e o volume, como `origemDe` e o caminho do §); a Nunn é
 * «Nunn», não a sigla (`rotuloDoLivro`, Tarefa 23 da Nunn).
 */
const rotuloDoVolume = (sigla: string, volume: string) => livroComVolume(sigla, volume)

/** Os rótulos das linhas da entrada (q3 A): a descrição e os campos 3–5. */
const ROTULO_DA_DESCRICAO = 'Descrição'
const ROTULO_DO_CAMPO: Record<number, string> = {
  3: '3 · Local e contexto do achado',
  4: '4 · Época e datação',
  5: '5 · Suporte, material e estado',
}
const ROTULO_DA_LEGENDA = 'Mapa'
/** A legenda de uma Abb. no passo da seção do livro em capítulos. */
const ROTULO_DA_LEGENDA_DA_ABB = 'Legenda'

const KINDS_DA_LEITURA = ['running_text', 'period_overview', 'caption'] as const

// ---------------------------------------------------------------------------
// As obras de leitura e a ordem (uma vez por pacote)
// ---------------------------------------------------------------------------

interface VolumeDaObra {
  volume: string
  /** `page_offsets` do volume: [[início, deslocamento], …]; [] sem a coluna. */
  deslocamentos: [number, number][]
  /** `volume.year`, ou o ano da publicação; null sem nenhum (Tarefa 6: o ano no cabeçalho do alemão). */
  ano: number | null
}

interface ParteDaLegenda extends ParteDoVolume {
  volume: string
  numero: number
}

interface OrdemDaObra {
  sigla: string
  esquema: string
  volumes: VolumeDaObra[]
  passos: PassoDaLeitura[]
  /** Cada trecho de introdução → o índice do passo de texto que o contém. */
  porTrecho: Map<string, number>
  /** A chave da entrada («95a») → o índice do passo. */
  porEntrada: Map<string, number>
  /** O item da entrada → o índice do passo; a peça lida no texto corrido, o da seção que a lê. */
  porItem: Map<string, number>
  /** A peça sem passo próprio → o trecho da seção que a lê (`lugaresDasLidas`); vazio fora do livro em capítulos. */
  trechoDaPeca: Map<string, string>
  /** O mesmo, pela chave da entrada (o endereço que a peça tinha). */
  trechoDaEntrada: Map<string, string>
  /** Os grupos da obra (todos os volumes). */
  grupos: Map<string, GrupoParaOrdem>
  /**
   * Cada legenda (`caption`) → a parte do volume em que ela está (as entradas do mapa dela; § 9 do desenho), com o volume e o
   * número da parte nele (1, 2, …; para a conferência). As legendas da mesma parte têm o mesmo objeto. Na ordem de leitura.
   */
  parteDaLegenda: Map<string, ParteDaLegenda>
  /** O esquema tem `dating_ebw` e `dating.subject_id` (os pacotes de antes podem não ter: as entradas ficam sem código). */
  temEbw: boolean
  /** Livro em capítulos (a Nunn): os passos são as seções e as entradas G e K (src/leitura/ordemDosCapitulos.ts). */
  capitulos: boolean
  /** `p.heading_path` (pacote 12) ou `NULL`: o caminho de títulos das linhas. */
  colunaDoCaminho: string
}

let obrasGuardadas: { motor: number; pedido: Promise<PublicacaoAberta[]> } | null = null
let ordensGuardadas: { motor: number; porSigla: Map<string, Promise<OrdemDaObra | null>> } | null = null
let resumosGuardados: { motor: number; porSigla: Map<string, Promise<ReadonlyMap<string, ResumoNoCapitulo>>> } | null = null
aoReabrir(() => {
  obrasGuardadas = null
  ordensGuardadas = null
  resumosGuardados = null
})

/** As publicações abertas que são obras de leitura, na ordem de `publicacoesAbertas()`. Uma vez por pacote. */
function publicacoesDeLeitura(): Promise<PublicacaoAberta[]> {
  const motor = geracaoDoBanco()
  if (obrasGuardadas?.motor === motor) return obrasGuardadas.pedido
  const pedido = (async () => {
    const emParagrafos = await livrosEmParagrafos()
    const saida: PublicacaoAberta[] = []
    for (const p of await publicacoesAbertas()) {
      if (emParagrafos.has(p.sigla)) continue
      const traducao = (await temColuna(p.esquema, 'publication', 'translation_of'))
        ? `(SELECT translation_of FROM ${p.esquema}.publication WHERE sigla = $sigla)`
        : 'NULL'
      const [l] = await executar<L>(
        `SELECT EXISTS (SELECT 1 FROM ${p.esquema}.item WHERE kind = 'catalog' AND publication = $sigla) AS tem, ${traducao} AS original`,
        { $sigla: p.sigla },
      )
      if (n(l?.tem) && !s(l?.original)) saida.push(p)
    }
    return saida
  })()
  const entrada = { motor, pedido }
  obrasGuardadas = entrada
  pedido.catch(() => {
    if (obrasGuardadas === entrada) obrasGuardadas = null
  })
  return pedido
}

/**
 * As obras de leitura que podem ter estes ids, pela sigla que todo id do pacote leva («PA-YAV-…», «GR-YAV-…», «YAV-001»): só a ordem delas é calculada
 * (28/12/2026: a de todos os livros, na primeira peça e na primeira busca, demorava segundos).
 */
async function obrasDosIds(idsDoPacote: readonly string[]): Promise<PublicacaoAberta[]> {
  const siglas = new Set(idsDoPacote.map((id) => /^(?:(?:PA|GR)-)?([^-]+)-/.exec(id)?.[1]))
  return (await publicacoesDeLeitura()).filter((p) => siglas.has(p.sigla))
}

/** Há alguma obra de leitura no pacote? (Sem calcular a ordem de nenhuma.) */
export const haObraDeLeitura = async (): Promise<boolean> => (await publicacoesDeLeitura()).length > 0

/** A ordem da obra `sigla` e os índices dela; null se não é obra de leitura. Uma vez por obra e por pacote. */
function ordemGuardada(sigla: string): Promise<OrdemDaObra | null> {
  const motor = geracaoDoBanco()
  if (ordensGuardadas?.motor !== motor) ordensGuardadas = { motor, porSigla: new Map() }
  const cache = ordensGuardadas.porSigla
  const guardado = cache.get(sigla)
  if (guardado) return guardado
  const pedido = (async () => {
    const pub = (await publicacoesDeLeitura()).find((p) => p.sigla === sigla)
    return pub ? lerOrdem(pub) : null
  })()
  cache.set(sigla, pedido)
  pedido.catch(() => {
    if (cache.get(sigla) === pedido) cache.delete(sigla)
  })
  return pedido
}

/** Os volumes da obra: os de `volume`, na ordem de `ordinal`, e depois os que só os itens citam; sem a tabela, os dos itens. */
async function volumesDaObra(esq: string, sigla: string): Promise<VolumeDaObra[]> {
  const temVolume = await temColuna(esq, 'volume', 'ordinal')
  const [temDeslocamentos, temAno] = temVolume ? await Promise.all([temColuna(esq, 'volume', 'page_offsets'), temColuna(esq, 'volume', 'year')]) : [false, false]
  const [tabela, dosItens, publicacao] = await Promise.all([
    temVolume
      ? executar<L>(
          `SELECT volume, ordinal, ${temDeslocamentos ? 'page_offsets' : 'NULL AS page_offsets'}, ${temAno ? 'year' : 'NULL AS year'} FROM ${esq}.volume WHERE publication = $sigla`,
          { $sigla: sigla },
        )
      : Promise.resolve([]),
    executar<L>(`SELECT DISTINCT volume FROM ${esq}.item WHERE kind = 'catalog' AND publication = $sigla`, { $sigla: sigla }),
    executar<L>(`SELECT year FROM ${esq}.publication WHERE sigla = $sigla`, { $sigla: sigla }),
  ])
  const anoDaPublicacao = n(publicacao[0]?.year)
  tabela.sort((a, b) => (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0) || cmpTexto(s(a.volume)!, s(b.volume)!))
  const saida: VolumeDaObra[] = tabela.map((l) => ({ volume: s(l.volume)!, deslocamentos: deslocamentosDe(l.page_offsets), ano: n(l.year) ?? anoDaPublicacao }))
  const vistos = new Set(saida.map((v) => v.volume))
  const extras = dosItens.map((l) => s(l.volume)).filter((v): v is string => !!v && !vistos.has(v))
  for (const v of extras.sort(cmpTexto)) saida.push({ volume: v, deslocamentos: [], ano: anoDaPublicacao })
  return saida
}

/** `volume.page_offsets` ([[início, deslocamento], …]); o valor estragado vale []. */
function deslocamentosDe(texto: unknown): [number, number][] {
  if (typeof texto !== 'string') return []
  try {
    const v = JSON.parse(texto) as unknown
    if (!Array.isArray(v)) return []
    return v.filter((f): f is [number, number] => Array.isArray(f) && typeof f[0] === 'number' && typeof f[1] === 'number')
  } catch {
    return []
  }
}

/** A página impressa de uma entrada: `text_page` mais o deslocamento da última faixa cujo início é ≤ `text_page`. */
function paginaImpressa(textPage: number | null, deslocamentos: readonly [number, number][]): number | null {
  if (textPage === null) return null
  let melhor: [number, number] | null = null
  for (const f of deslocamentos) if (f[0] <= textPage && (melhor === null || f[0] >= melhor[0])) melhor = f
  return textPage + (melhor?.[1] ?? 0)
}

async function lerOrdem(pub: PublicacaoAberta): Promise<OrdemDaObra> {
  if ((await livrosEmCapitulos()).has(pub.sigla)) return lerOrdemDosCapitulos(pub)
  const { esquema: esq, sigla } = pub
  const [sub, coluna] = await Promise.all([temSubcolecoes(), colunaDoCaminho(esq)])
  const [volumes, trechosL, entradasL, gruposDosItensL, gruposL] = await Promise.all([
    volumesDaObra(esq, sigla),
    executar<L>(
      `SELECT p.id, p.kind, p.page, p.locator, p.ordinal, ${coluna} AS heading_path FROM ${esq}.passage p
       WHERE p.publication = $sigla AND p.kind IN (${KINDS_DA_LEITURA.map((k) => `'${k}'`).join(', ')}) AND p.locator GLOB '*.S.*'`,
      { $sigla: sigla },
    ),
    executar<L>(
      `SELECT i.id, i.number, i.suffix, i.volume,
         coalesce(i.text_page, (SELECT min(p.page) FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
                                WHERE pi.item_id = i.id AND pi.role = 'describes'), 0) AS pagina
       FROM ${esq}.item i WHERE i.kind = 'catalog' AND i.publication = $sigla`,
      { $sigla: sigla },
    ),
    executar<L>(
      `SELECT gi.item_id, g.id, g.ordinal, ${sub ? 'g.parent_id' : 'NULL AS parent_id'}
       FROM ${esq}.author_group_item gi JOIN ${esq}.author_group g ON g.id = gi.group_id WHERE g.publication = $sigla`,
      { $sigla: sigla },
    ),
    executar<L>(
      `SELECT g.id, g.volume, g.ordinal, g.intro_passage_id,
         ${sub ? `g.parent_id, (SELECT ap.passage_id FROM ${esq}.author_group_passage ap WHERE ap.group_id = g.id ORDER BY ap.ordinal, ap.passage_id LIMIT 1) AS primeiro` : 'NULL AS parent_id, NULL AS primeiro'}
       FROM ${esq}.author_group g WHERE g.publication = $sigla`,
      { $sigla: sigla },
    ),
  ])

  // o grupo mais interno de cada entrada: a subcoleção, quando ela está numa; depois a menor posição e o menor id
  const grupoDoItem = new Map<string, L>()
  const melhorGrupo = (a: L, b: L) =>
    Number(!!s(b.parent_id)) - Number(!!s(a.parent_id)) || (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0) || cmpTexto(s(a.id)!, s(b.id)!)
  for (const l of gruposDosItensL) {
    const atual = grupoDoItem.get(s(l.item_id)!)
    if (!atual || melhorGrupo(l, atual) < 0) grupoDoItem.set(s(l.item_id)!, l)
  }

  // os grupos em ordem estável: os de cima pela posição, depois as subcoleções (pela posição do pai e pela delas)
  const ordinalDe = new Map(gruposL.map((l) => [s(l.id)!, n(l.ordinal) ?? 0]))
  const chaveDoGrupo = (l: L): [number, number, number, string] => {
    const pai = s(l.parent_id)
    return pai ? [1, ordinalDe.get(pai) ?? 0, n(l.ordinal) ?? 0, s(l.id)!] : [0, n(l.ordinal) ?? 0, 0, s(l.id)!]
  }
  gruposL.sort((a, b) => {
    const x = chaveDoGrupo(a)
    const y = chaveDoGrupo(b)
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || cmpTexto(x[3], y[3])
  })
  const grupos = new Map<string, GrupoParaOrdem & { volume: string }>()
  for (const l of gruposL) {
    const paiId = s(l.parent_id)
    // o começo do grupo de cima é o `intro_passage_id`; o da subcoleção, o 1º trecho de `author_group_passage`
    const comeco = paiId ? (s(l.primeiro) ?? s(l.intro_passage_id)) : (s(l.intro_passage_id) ?? s(l.primeiro))
    grupos.set(s(l.id)!, { id: s(l.id)!, paiId, comeco, volume: s(l.volume) ?? '' })
  }

  const volumesParaOrdem: VolumeParaOrdem[] = volumes.map(({ volume }) => {
    const prefixo = `${volume}.S.`
    const trechos: TrechoParaOrdem[] = trechosL
      .filter((l) => s(l.locator)!.startsWith(prefixo) && paginaDoLocator(s(l.locator)!) !== null)
      .map((l) => ({
        id: s(l.id)!,
        kind: s(l.kind) as TrechoParaOrdem['kind'],
        pagina: n(l.page) ?? paginaDoLocator(s(l.locator)!)!,
        locator: s(l.locator)!,
        ordinal: n(l.ordinal) ?? 0,
        caminho: caminhoDoTrecho(l.heading_path, sigla) ?? [],
      }))
    const entradas: EntradaParaOrdem[] = entradasL
      .filter((l) => s(l.volume) === volume)
      .map((l) => ({
        itemId: s(l.id)!,
        numero: n(l.number) ?? 0,
        sufixo: s(l.suffix) ?? '',
        pagina: n(l.pagina) ?? 0,
        grupo: s(grupoDoItem.get(s(l.id)!)?.id),
      }))
    const doVolume = [...grupos.values()].filter((g) => g.volume === volume).map(({ id, paiId, comeco }) => ({ id, paiId, comeco }))
    return { volume, trechos, entradas, grupos: doVolume }
  })

  const passos = ordemDaObra(volumesParaOrdem)
  const parteDaLegenda = new Map<string, ParteDaLegenda>()
  for (const v of volumesParaOrdem)
    partesDoVolume(v).forEach((p, i) => {
      const parte = { ...p, volume: v.volume, numero: i + 1 }
      for (const l of p.legendas) parteDaLegenda.set(l, parte)
    })
  const temEbw = (await temColuna(esq, 'dating_ebw', 'ebw_code')) && (await temColuna(esq, 'dating', 'subject_id'))
  return {
    sigla,
    esquema: esq,
    volumes,
    passos,
    ...indices(passos),
    grupos,
    parteDaLegenda,
    temEbw,
    trechoDaPeca: new Map(),
    trechoDaEntrada: new Map(),
    capitulos: false,
    colunaDoCaminho: coluna,
  }
}

/** Os índices de cada trecho (todos os do passo de texto), de cada chave de entrada e de cada item de entrada. */
function indices(passos: readonly PassoDaLeitura[]) {
  const porTrecho = new Map<string, number>()
  const porEntrada = new Map<string, number>()
  const porItem = new Map<string, number>()
  passos.forEach((p, i) => {
    if (p.tipo === 'texto') for (const t of p.trechos) porTrecho.set(t, i)
    else {
      if (!porEntrada.has(p.chave)) porEntrada.set(p.chave, i)
      porItem.set(p.itemId, i)
    }
  })
  return { porTrecho, porEntrada, porItem }
}

/**
 * A ordem do livro em capítulos (a Nunn; Tarefa 22 da Nunn): os trechos corridos, as notas e as legendas com o caminho de
 * títulos; as entradas (os itens de catálogo e as figuras com descrição de catálogo) com o apelido de catálogo; os grupos com os
 * trechos e os itens em ordem. As páginas já impressas (`volume.page_offsets`). `ordemDoLivroEmCapitulos` faz o resto.
 */
async function lerOrdemDosCapitulos(pub: PublicacaoAberta): Promise<OrdemDaObra> {
  const { esquema: esq, sigla } = pub
  const [volumes, caminho] = await Promise.all([volumesDaObra(esq, sigla), colunaDoCaminho(esq)])
  const volume = volumes[0]?.volume ?? ''
  const deslocamentos = volumes[0]?.deslocamentos ?? []
  const comCaminho = await temColuna(esq, 'item', 'heading_path')
  const [trechosL, entradasL, lidasL, gruposL, trechosDosGrupos, itensDosGrupos] = await Promise.all([
    executar<L>(
      `SELECT p.id, p.kind, p.locator, p.page, ${caminho} AS heading_path,
         CASE WHEN p.kind = 'running_text' AND p.text GLOB '§ [0-9]*' THEN CAST(substr(p.text, 3, 5) AS INTEGER) END AS paragrafo
       FROM ${esq}.passage p WHERE p.publication = $sigla AND p.kind IN ('running_text', 'footnote', 'caption')`,
      { $sigla: sigla },
    ),
    executar<L>(
      `SELECT i.id, i.number, i.suffix, i.series, coalesce(i.text_page, 0) AS pagina, ${comCaminho ? 'i.heading_path' : 'NULL'} AS heading_path,
         (SELECT a.alias FROM ${esq}.item_alias a WHERE a.item_id = i.id AND a.kind = 'catalogo' ORDER BY a.rowid LIMIT 1) AS apelido
       FROM ${esq}.item i WHERE i.publication = $sigla AND (i.kind = 'catalog' OR i.id IN (
         SELECT pi.item_id FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
         WHERE pi.role = 'describes' AND p.kind = 'catalog_description'))`,
      { $sigla: sigla },
    ),
    // as peças de catálogo que o texto corrido (ou a legenda da figura: o Keel) lê, sem descrição de catálogo à parte; a que só uma nota lê, na nota
    executar<L>(
      // cada lista de peças sai uma vez (`IN`), e não peça por peça: `passage_item` não tem índice por peça, e com 1.500 peças eram 2 s (28/12/2026)
      `WITH descrita AS (SELECT pi.item_id, pi.passage_id, p.kind FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id WHERE pi.role = 'describes')
       SELECT d.item_id, d.passage_id FROM descrita d JOIN ${esq}.item i ON i.id = d.item_id
       WHERE i.kind = 'catalog' AND i.publication = $sigla
         AND (d.kind IN ('running_text', 'caption') OR (d.kind = 'footnote' AND d.item_id NOT IN (SELECT item_id FROM descrita WHERE kind IN ('running_text', 'caption'))))
         AND d.item_id NOT IN (SELECT item_id FROM descrita WHERE kind = 'catalog_description')`,
      { $sigla: sigla },
    ),
    executar<L>(`SELECT id, parent_id, ordinal, intro_passage_id, volume, title_pt FROM ${esq}.author_group WHERE publication = $sigla`, { $sigla: sigla }),
    executar<L>(`SELECT group_id, passage_id FROM ${esq}.author_group_passage ORDER BY group_id, ordinal, passage_id`),
    executar<L>(`SELECT group_id, item_id FROM ${esq}.author_group_item ORDER BY group_id, ordinal, item_id`),
  ])
  const agrupar = (linhas: L[], campo: string) => {
    const m = new Map<string, string[]>()
    for (const l of linhas) {
      const g = s(l.group_id)!
      const doGrupo = m.get(g)
      if (doGrupo) doGrupo.push(s(l[campo])!)
      else m.set(g, [s(l[campo])!])
    }
    return m
  }
  const trechosPorGrupo = agrupar(trechosDosGrupos, 'passage_id')
  const itensPorGrupo = agrupar(itensDosGrupos, 'item_id')
  const trechos: TrechoDoCapitulo[] = trechosL.map((l) => ({
    id: s(l.id)!,
    kind: s(l.kind) as TrechoDoCapitulo['kind'],
    locator: s(l.locator)!,
    pagina: paginaImpressa(n(l.page), deslocamentos) ?? 0,
    caminho: caminhoDoTrecho(l.heading_path, sigla) ?? [],
    paragrafo: n(l.paragrafo),
  }))
  const lidaEm = new Map<string, string[]>()
  for (const l of lidasL) lidaEm.set(s(l.item_id)!, [...(lidaEm.get(s(l.item_id)!) ?? []), s(l.passage_id)!])
  const entradas: EntradaDoCapitulo[] = entradasL.map((l) => ({
    itemId: s(l.id)!,
    numero: n(l.number) ?? 0,
    sufixo: s(l.suffix) ?? '',
    serie: s(l.series) ?? '',
    pagina: paginaImpressa(n(l.pagina), deslocamentos) ?? 0,
    apelido: s(l.apelido),
    lidaEm: lidaEm.get(s(l.id)!) ?? [],
    caminho: caminhoDoTrecho(l.heading_path, sigla) ?? [],
  }))
  const grupos: GrupoDoCapitulo[] = gruposL.map((l) => ({
    id: s(l.id)!,
    paiId: s(l.parent_id),
    ordinal: n(l.ordinal) ?? 0,
    trechos: trechosPorGrupo.get(s(l.id)!) ?? [],
    itens: itensPorGrupo.get(s(l.id)!) ?? [],
    volume: s(l.volume) ?? '',
    titulo: s(l.title_pt) ?? '',
  }))
  // o catálogo em que cada entrada é uma seção («1994-KAT.0427»): a peça de que o livro só dá os dados, sem descrição, fica nessa seção, e não num passo a mais
  const secaoDaEntrada = new Map(
    grupos.flatMap((g) => {
      const t = g.trechos.find((id) => /-KAT\.\d+-txt-1$/.test(id))
      return t ? g.itens.map((i) => [i, t] as const) : []
    }),
  )
  for (const e of entradas) if (e.lidaEm!.length === 0 && secaoDaEntrada.has(e.itemId)) e.lidaEm = [secaoDaEntrada.get(e.itemId)!]
  const passos = ordemDoLivroEmCapitulos({ volume, trechos, entradas, grupos, lingua: linguaDaObra(sigla), pelosNomes: LIVROS_PELOS_NOMES.includes(sigla) })
  const mapas = indices(passos)
  // a peça lida no texto: o endereço de entrada dela (um link guardado) e o «No livro» levam ao trecho que a lê
  const trechoDaPeca = lugaresDasLidas({ trechos, entradas }, passos, mapas.porTrecho)
  const trechoDaEntrada = new Map<string, string>()
  for (const e of entradas) {
    const i = mapas.porTrecho.get(trechoDaPeca.get(e.itemId) ?? '')
    if (i === undefined || mapas.porItem.has(e.itemId)) continue
    mapas.porItem.set(e.itemId, i)
    const chave = chaveDaEntradaComSerie(e.serie, e.numero, e.sufixo)
    if (mapas.porEntrada.has(chave)) continue
    mapas.porEntrada.set(chave, i)
    trechoDaEntrada.set(chave, trechoDaPeca.get(e.itemId)!)
  }
  const gruposParaOrdem = new Map<string, GrupoParaOrdem>(
    gruposL.map((l) => {
      const paiId = s(l.parent_id)
      const primeiro = trechosPorGrupo.get(s(l.id)!)?.[0] ?? null
      return [s(l.id)!, { id: s(l.id)!, paiId, comeco: paiId ? (primeiro ?? s(l.intro_passage_id)) : (s(l.intro_passage_id) ?? primeiro) }]
    }),
  )
  return {
    sigla,
    esquema: esq,
    volumes,
    passos,
    ...mapas,
    trechoDaPeca,
    trechoDaEntrada,
    grupos: gruposParaOrdem,
    parteDaLegenda: new Map(),
    temEbw: false,
    capitulos: true,
    colunaDoCaminho: caminho,
  }
}

/** As obras de leitura abertas, com os volumes na ordem de `volume.ordinal` e a rota do 1º passo de cada um. */
export async function obrasDeLeitura(): Promise<ObraDeLeitura[]> {
  const saida: ObraDeLeitura[] = []
  for (const pub of await publicacoesDeLeitura()) {
    const ordem = await ordemGuardada(pub.sigla)
    if (!ordem) continue
    const volumes = ordem.volumes.flatMap(({ volume }) => {
      const primeiro = ordem.passos.find((p) => p.volume === volume)
      return primeiro ? [{ volume, rotulo: rotuloDoVolume(pub.sigla, volume), primeiro: rotaDoPasso(pub.sigla, primeiro) }] : []
    })
    if (volumes.length > 0) saida.push({ sigla: pub.sigla, volumes })
  }
  return saida
}

/** A rota do 1º passo de um volume, para o botão «Ler o livro» da página da obra: só a ordem desta obra (28/12/2026: a de todas demorava segundos). */
export async function comecoDoVolume(sigla: string, volume: string): Promise<string | null> {
  const primeiro = (await ordemGuardada(sigla))?.passos.find((p) => p.volume === volume)
  return primeiro ? rotaDoPasso(sigla, primeiro) : null
}

/** A ordem de leitura da obra (§ 3 do desenho), do volume I ao último; null se `sigla` não é obra de leitura aberta. */
export async function ordemDaLeitura(sigla: string): Promise<PassoDaLeitura[] | null> {
  return (await ordemGuardada(sigla))?.passos ?? null
}

// ---------------------------------------------------------------------------
// O passo (sob demanda)
// ---------------------------------------------------------------------------

const estadoDe = (v: unknown) => (s(v) as EstadoDaTraducao | null) ?? null
const desatualizadaDe = (v: unknown) => v === true || n(v) === 1

/** A linha DE | PT de um trecho; com `sigla`, o caminho de títulos dele (q6 da decisão 93; sem a sigla do nível 0). */
const linhaDoTrecho = (l: L, rotulo: string | null, sigla?: string): LinhaDaLeitura => ({
  id: s(l.id)!,
  rotulo,
  texto: s(l.text) ?? '',
  portugues: s(l.texto),
  termos: termos(l.termos),
  estado: estadoDe(l.translation_state),
  desatualizada: desatualizadaDe(l.translation_stale),
  ...(sigla !== undefined ? { caminho: caminhoDoTrecho(l.heading_path, sigla) } : {}),
})

const SQL_TRECHOS = (esq: string, caminho = 'NULL') => `
  SELECT p.id, p.kind, p.ordinal, p.text, p.translation_state, p.translation_stale, r.texto, r.termos, ${caminho} AS heading_path
  FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id IN ${EM_IDS}`

/** As obras das listas «Literatur», na ordem do livro. */
const SQL_OBRAS_DAS_LISTAS = (esq: string) => `
  SELECT passage_id, raw, bib_entry_id FROM ${esq}.bib_ref WHERE passage_id IN ${EM_IDS} AND bib_entry_id IS NOT NULL ORDER BY id`

const SQL_DESCRICOES = (esq: string) => `
  SELECT p.id, p.kind, p.ordinal, p.text, p.translation_state, p.translation_stale, r.texto, r.termos
  FROM ${esq}.passage_item pi JOIN ${esq}.passage p ON p.id = pi.passage_id
  LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
  WHERE pi.role = 'describes' AND pi.item_id = $item AND p.kind = 'catalog_description'`

const porOrdinal = (a: L, b: L) => (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0) || cmpTexto(s(a.id)!, s(b.id)!)

/** Os trechos do passo de texto, na ordem do passo, com o caminho de títulos; a legenda leva o rótulo «Mapa». */
async function linhasDoTexto(ordem: OrdemDaObra, trechos: readonly string[]): Promise<LinhaDaLeitura[]> {
  const linhas = await executar<L>(SQL_TRECHOS(ordem.esquema, ordem.colunaDoCaminho), { $ids: ids(trechos) })
  const porId = new Map(linhas.map((l) => [s(l.id)!, l]))
  const listas = trechos.filter(ehListaDeLiteratura)
  const citadas = listas.length > 0 ? await executar<L>(SQL_OBRAS_DAS_LISTAS(ordem.esquema), { $ids: ids(listas) }) : []
  return trechos.flatMap((id) => {
    const l = porId.get(id)
    if (!l) return []
    const linha = linhaDoTrecho(l, l.kind === 'caption' ? ROTULO_DA_LEGENDA : null, ordem.sigla)
    const obras = citadas.flatMap((c) => (s(c.passage_id) === id ? [{ bruto: s(c.raw)!, bibId: s(c.bib_entry_id)! }] : []))
    return [obras.length > 0 ? { ...linha, obras } : linha]
  })
}

/** As descrições da entrada (`passage_item 'describes'`, `catalog_description`), em ordem. */
async function descricoesDe(esq: string, itemId: string): Promise<L[]> {
  return (await executar<L>(SQL_DESCRICOES(esq), { $item: itemId })).sort(porOrdinal)
}

/**
 * Os rótulos das linhas da entrada do livro em capítulos (tela 1b da Nunn): o selo não tem o campo 4 (o período é do
 * capítulo), e as medidas (campo 6, com a escala da prancha) entram.
 */
const ROTULO_DO_CAMPO_NOS_CAPITULOS: Record<number, string> = { 3: 'Local do achado', 5: 'Tipo e material', 6: 'Medidas' }

/** As linhas da entrada: a descrição e os campos 3, 4 e 5 (no livro em capítulos, 3, 5 e 6); o campo vazio não aparece. */
async function linhasDaEntrada(esq: string, itemId: string, descricoes: readonly L[], capitulos = false, serie = ''): Promise<LinhaDaLeitura[]> {
  const rotulos = capitulos ? ROTULO_DO_CAMPO_NOS_CAPITULOS : ROTULO_DO_CAMPO
  const campos = await executar<L>(
    `SELECT cf.unit_id, cf.category, cf.literal, cf.translation_state, cf.translation_stale, r.texto, r.termos
     FROM ${esq}.catalog_field cf LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = cf.unit_id
     WHERE cf.item_id = $item AND cf.category IN (${Object.keys(rotulos).join(', ')})`,
    { $item: itemId },
  )
  campos.sort((a, b) => (n(a.category) ?? 0) - (n(b.category) ?? 0))
  return [
    ...descricoes.map((l) => linhaDoTrecho(l, ROTULO_DA_DESCRICAO)),
    ...campos
      .filter((l) => (s(l.literal) ?? '').trim() !== '')
      .map((l): LinhaDaLeitura => {
        const linha: LinhaDaLeitura = {
          id: s(l.unit_id)!,
          rotulo: rotulos[n(l.category)!]!,
          texto: s(l.literal)!,
          portugues: s(l.texto),
          termos: termos(l.termos),
          estado: estadoDe(l.translation_state),
          desatualizada: desatualizadaDe(l.translation_stale),
        }
        return capitulos && n(l.category) === 6 ? medidasDaEntrada(linha, serie === 'G') : linha
      }),
  ]
}

/** Só números e «x»: as medidas que dispensam tradução (o português as mostra com «×»). */
const SO_NUMEROS = /^[\d\s,.xX×]+$/

/**
 * As medidas da entrada do livro em capítulos (tela 1b da Nunn): a escala da prancha que o processamento junta a elas
 * («(prancha 2:1)») sai do alemão (não é do livro) e vai à parte; o português é a tradução, se houver, ou as próprias medidas
 * quando são só números («1,9 × 1,4 × 0,6 cm»); senão («Maße?»), nenhum. A unidade: o catálogo G da Nunn dá as medidas em
 * centímetros (uma nota do capítulo do catálogo diz que as medidas são em centímetros), e o campo não a repete; `emCentimetros` a põe no
 * português (revisão da Tarefa 23, menor 1). Nas outras séries, sem unidade.
 */
function medidasDaEntrada(linha: LinhaDaLeitura, emCentimetros: boolean): LinhaDaLeitura {
  const original = escalaDasMedidas(linha.texto)
  const traduzida = linha.portugues !== null ? escalaDasMedidas(linha.portugues) : null
  const { medida, escala } = traduzida ?? original
  const portugues = SO_NUMEROS.test(medida) ? `${medidaEmPortugues(medida)}${emCentimetros ? ' cm' : ''}` : (traduzida?.medida ?? null)
  return { ...linha, texto: original.medida, portugues, escala }
}

/** As figuras que estes trechos citam (`passage_item 'mentions'`), menos as de `fora`, uma por objeto, na ordem das fontes. */
async function figurasCitadas(esq: string, trechos: readonly string[], fora: readonly string[] = []) {
  if (trechos.length === 0) return []
  const linhas = await executar<L>(`SELECT DISTINCT item_id FROM ${esq}.passage_item WHERE role = 'mentions' AND passage_id IN ${EM_IDS}`, {
    $ids: ids(trechos),
  })
  const itens = linhas.map((l) => s(l.item_id)!).filter((id) => !fora.includes(id))
  return resumosDosItens(itens, 'fonte')
}

/**
 * As menções destes trechos (`passage_item 'mentions'`), menos as de `fora`, item por item, com o número e a letra no livro, o
 * volume do item (o nome acessível da remissão a outro volume) e o objeto: o que liga os números do catálogo no texto. Em ordem
 * de número e letra.
 */
async function referenciasDe(esq: string, trechos: readonly string[], fora: readonly string[] = []): Promise<ReferenciaDoParagrafo[]> {
  if (trechos.length === 0) return []
  const linhas = await executar<L>(
    `SELECT DISTINCT pi.item_id, i.number, i.suffix, i.volume FROM ${esq}.passage_item pi JOIN ${esq}.item i ON i.id = pi.item_id
     WHERE pi.role = 'mentions' AND pi.passage_id IN ${EM_IDS}`,
    { $ids: ids(trechos) },
  )
  const doPasso = linhas.filter((l) => !fora.includes(s(l.item_id)!))
  const objetos = await numerosDosItens(doPasso.map((l) => s(l.item_id)!))
  return doPasso
    .map((l) => ({
      itemId: s(l.item_id)!,
      objeto: objetos.get(s(l.item_id)!)!,
      numero: n(l.number) ?? 0,
      sufixo: s(l.suffix) ?? '',
      ...(s(l.volume) ? { volume: s(l.volume)! } : {}),
    }))
    .sort((a, b) => a.numero - b.numero || cmpTexto(a.sufixo, b.sufixo) || cmpTexto(a.itemId, b.itemId))
}

/** A primeira frase do passo: a do português do 1º trecho (ou da descrição, na entrada), ou a do original sem tradução. */
async function fraseDoPasso(esq: string, p: PassoDaLeitura): Promise<string | null> {
  const [l] = p.tipo === 'texto' ? await executar<L>(SQL_TRECHOS(esq), { $ids: ids([p.chave]) }) : await descricoesDe(esq, p.itemId)
  if (!l) return null
  // sem as chamadas de nota: no pé, a frase não tem as notas (Tarefa 23 da Nunn)
  const frase = dividirEmFrases(s(l.texto) ?? s(l.text) ?? '')[0]
  return frase === undefined ? null : semChamadasDeNota(frase)
}

/**
 * A frase sem as chamadas de nota (os algarismos sobrescritos colados ao fim de uma palavra, «época.³»). A marca de edição
 * antes do ano («Autor ²1999», comum nas citações dos livros) fica: o sobrescrito seguido de algarismo não é chamada (revisão da
 * Tarefa 23, Important 1).
 */
export const semChamadasDeNota = (frase: string): string => frase.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?!\d)/gu, '')

const rotuloDaEntrada = (sigla: string, p: Extract<PassoDaLeitura, { tipo: 'entrada' }>) =>
  formatarReferencias([{ obra: rotuloDoVolume(sigla, p.volume), numero: p.numero, sufixo: p.sufixo, abb: false }])

/**
 * O título do passo: «TESTE I, p. 10» (texto) ou «TESTE I: 1» (entrada, decisão 39); no livro em capítulos, «Kap. 2 · B. III. 2»
 * (a seção) ou «TESTEN Gl. 12» (a entrada, pelo apelido de catálogo).
 */
const tituloDoPasso = (sigla: string, p: PassoDaLeitura) =>
  p.tipo === 'texto'
    ? (p.titulo ?? `${rotuloDoVolume(sigla, p.volume)}, p. ${p.pagina}`)
    : p.apelido
      ? // o apelido que já começa pelo volume («1972, vinheta final», a peça do Keel sem texto) não o repete
        pecaNoLivro(sigla, p.volume, p.apelido)
      : rotuloDaEntrada(sigla, p)

/**
 * O lugar do livro em capítulos `sigla` de onde veio o achado «do texto» do item `itemId` (Tarefa 25a da Nunn; `LugarDoAchado`):
 * com o trecho (`assertion.passage_id`), a seção que o contém; sem trecho e com o localizador do campo do achado da entrada
 * (`<item>#3`), a entrada do item. null: a obra não é livro em capítulos aberto, ou o passo não está na leitura (o achado tirado
 * do crédito fica com «pelo crédito»).
 */
export async function lugarDoAchado(sigla: string, itemId: string, trechoId: string | null, localizador: string | null): Promise<LugarDoAchado | null> {
  const ordem = await ordemGuardada(sigla)
  if (!ordem?.capitulos) return null
  const i = trechoId !== null ? ordem.porTrecho.get(trechoId) : localizador === `${itemId}#3` ? ordem.porItem.get(itemId) : undefined
  if (i === undefined) return null
  const p = ordem.passos[i]!
  return {
    tipo: p.tipo === 'texto' ? 'secao' : 'entrada',
    titulo: tituloDoPasso(sigla, p),
    rota: trechoId !== null ? rotaDoTrecho(sigla, trechoId) : rotaDoPasso(sigla, p),
  }
}

/**
 * Onde o livro diz a hipótese (24/12/2026), a «Origem» do painel como link: o § do livro em parágrafos, o trecho corrido na
 * leitura da obra ou, na descrição do catálogo, a entrada da peça descrita (que pode não ser a da hipótese). null: o livro não tem
 * leitura (a CSSL, o KAM) ou o trecho não está nela.
 */
export async function rotaDaOrigem(sigla: string | null, trechoId: string | null): Promise<string | null> {
  if (sigla === null || trechoId === null) return null
  const pub = (await publicacoesAbertas()).find((p) => p.sigla === sigla)
  if (!pub) return null
  if ((await livrosEmParagrafos()).has(sigla)) {
    const [t] = await executar<L>(`SELECT locator FROM ${pub.esquema}.passage WHERE id = $id`, { $id: trechoId })
    const numero = numeroDoParagrafo(s(t?.locator))
    return numero === null ? null : caminhoDoParagrafo(sigla, numero)
  }
  const ordem = await ordemGuardada(sigla)
  if (!ordem) return null
  if (ordem.porTrecho.has(trechoId)) return rotaDoTrecho(sigla, trechoId)
  const [descrita] = await executar<L>(`SELECT item_id FROM ${pub.esquema}.passage_item WHERE passage_id = $id AND role = 'describes' LIMIT 1`, { $id: trechoId })
  const item = s(descrita?.item_id)
  const i = item === null ? undefined : ordem.porItem.get(item)
  return item === null || i === undefined ? null : rotaDaPeca(ordem, item, i)
}

/**
 * O lugar de um trecho corrido na leitura da obra, para quem o cita de fora («Citada em», passo 2 do plano geral): no livro em
 * capítulos, a seção («MAQ II · 4. II. 1»); no catálogo, a página impressa do trecho («IPIAO II · p. 49»). null: não está na leitura.
 */
export async function lugarDoTrecho(sigla: string, trechoId: string, pagina: number | null): Promise<{ titulo: string; rota: string } | null> {
  const ordem = await ordemGuardada(sigla)
  const i = ordem?.porTrecho.get(trechoId)
  if (!ordem || i === undefined) return null
  const p = ordem.passos[i]!
  const rota = rotaDoTrecho(sigla, trechoId)
  if (p.tipo !== 'texto') return { titulo: tituloDoPasso(sigla, p), rota }
  const livro = rotuloDoVolume(sigla, p.volume)
  if (p.titulo) return { titulo: `${livro} · ${p.titulo}`, rota }
  const impressa = paginaImpressa(pagina, ordem.volumes.find((v) => v.volume === p.volume)?.deslocamentos ?? []) ?? p.pagina
  return { titulo: `${livro} · p. ${impressa}`, rota }
}

/**
 * O rótulo curto do vizinho de uma seção (Tarefa 23 da Nunn; tela 1, «‹ B. III. 1»): sem o começo («Kap. 2», «Anhang») que
 * ele tem em comum com o título do passo atual; de outro capítulo, o título inteiro.
 */
export function rotuloCurto(atual: string, vizinho: string): string {
  const cabeca = atual.split(' · ')[0]
  const i = vizinho.indexOf(' · ')
  return i > 0 && vizinho.slice(0, i) === cabeca ? vizinho.slice(i + 3) : vizinho
}

/**
 * O vizinho: «p. 10» no mesmo volume, «TESTE II, p. 4» no outro; a entrada, «TESTE I: 2»; a seção, o título dela (curto ao
 * lado de outra seção do mesmo capítulo, `rotuloCurto`).
 */
async function vizinho(ordem: OrdemDaObra, p: PassoDaLeitura | undefined, volume: string, atual?: PassoDaLeitura): Promise<VizinhoDaLeitura | null> {
  if (!p || outraObraDoAutor(ordem.sigla, volume, p.volume)) return null
  const rotulo =
    p.tipo === 'entrada' || p.titulo
      ? p.tipo === 'texto' && p.titulo && atual?.tipo === 'texto' && atual.titulo
        ? rotuloCurto(atual.titulo, p.titulo)
        : tituloDoPasso(ordem.sigla, p)
      : p.volume === volume
        ? `p. ${p.pagina}`
        : `${rotuloDoVolume(ordem.sigla, p.volume)}, p. ${p.pagina}`
  return {
    rota: rotaDoPasso(ordem.sigla, p),
    rotulo,
    tipo: p.tipo === 'texto' ? p.rotulo : 'entrada',
    frase: await fraseDoPasso(ordem.esquema, p),
  }
}

/**
 * Um passo da leitura: o que contém o trecho `{ trecho }` (rolado até ele) ou o da entrada `{ entrada }` («95a»). null: a obra
 * não é de leitura, ou o pacote não tem o passo (link velho, trecho que sumiu, número que não há).
 */
export async function passoDaLeitura(sigla: string, alvo: { trecho: string } | { entrada: string }): Promise<PassoDetalhe | null> {
  const ordem = await ordemGuardada(sigla)
  if (!ordem) return null
  const i = 'trecho' in alvo ? ordem.porTrecho.get(alvo.trecho) : ordem.porEntrada.get(alvo.entrada)
  if (i === undefined) return null
  const p = ordem.passos[i]!
  const esq = ordem.esquema
  const obra = rotuloDoVolume(sigla, p.volume)
  // o endereço de entrada da peça que o texto corrido lê: a seção, no trecho que a lê
  const trechoAlvo = 'trecho' in alvo ? alvo.trecho : p.tipo === 'texto' ? (ordem.trechoDaEntrada.get(alvo.entrada) ?? null) : null

  // o 1º passo do mesmo bloco (texto) ou da 1ª entrada do mesmo grupo (entrada), no mesmo volume
  const mesmoConjunto = (q: PassoDaLeitura) =>
    q.volume === p.volume &&
    (p.tipo === 'texto' ? q.tipo === 'texto' && q.bloco === p.bloco : q.tipo === 'entrada' && q.grupo === p.grupo)
  const inicio = p.posicao.n > 1 ? ordem.passos.find(mesmoConjunto) : undefined

  const [caminho, anterior, seguinte, corpo] = await Promise.all([
    p.grupo ? caminhoDoGrupo(esq, p.grupo) : Promise.resolve({ caminho: [], grupos: [] }),
    vizinho(ordem, ordem.passos[i - 1], p.volume, p),
    vizinho(ordem, ordem.passos[i + 1], p.volume, p),
    p.tipo === 'texto' ? (ordem.capitulos ? corpoDaSecao(ordem, i) : corpoDoTexto(ordem, p)) : corpoDaEntrada(ordem, p),
  ])

  const de: PassoDetalhe['posicao']['de'] =
    p.tipo === 'texto' ? 'bloco' : p.grupo !== null && ordem.grupos.get(p.grupo)?.paiId ? 'subcolecao' : 'grupo'
  const extras = await extrasDoPasso(ordem, p, corpo, caminho.grupos)
  return {
    sigla,
    // o artigo do usuário em português é o próprio original: a língua é a dos trechos, não a da obra
    lingua: corpo.secao?.trechos[0]?.lingua ?? linguaDaObra(sigla),
    volume: p.volume,
    obra,
    ano: ordem.volumes.find((v) => v.volume === p.volume)?.ano ?? null,
    tipo: p.tipo,
    rotuloDoTipo: p.tipo === 'texto' ? p.rotulo : 'entrada',
    titulo: tituloDoPasso(sigla, p),
    pagina: corpo.pagina,
    caminho: caminho.caminho,
    grupos: caminho.grupos,
    linhas: corpo.linhas,
    figuras: corpo.figuras,
    entrada: corpo.entrada,
    referencias: corpo.referencias,
    posicao: { n: p.posicao.n, total: p.posicao.total, de },
    inicio: inicio ? rotaDoPasso(sigla, inicio) : null,
    alvo: trechoAlvo,
    anterior,
    seguinte,
    secao: corpo.secao ?? null,
    ...extras,
  }
}

type Corpo = Pick<PassoDetalhe, 'pagina' | 'linhas' | 'figuras' | 'entrada' | 'referencias'> & { secao?: SecaoDetalhe }

// ---------------------------------------------------------------------------
// A trilha, os títulos em português e o que a entrada do livro em capítulos mostra a mais (Tarefa 23 da Nunn)
// ---------------------------------------------------------------------------

/**
 * O `unit_id` do português de um título do caminho (`TI-<sigla>-<título alemão impresso>`, em `unit_pt_render`): o caminho
 * que o processamento usa para os títulos abaixo dos grupos sem mudar o schema 12 (`iconodb.translate.anchors.id_do_titulo`).
 */
export const idDoTitulo = (sigla: string, titulo: string) => `TI-${sigla}-${titulo}`

/**
 * Os grupos e os títulos em português do livro inteiro, lidos uma vez (28/12/2026): a busca pede o lugar de cada trecho achado, e com uma consulta por
 * trecho «Bes» fazia 6.000 delas e levava segundos.
 */
interface TabelasDoLivro {
  grupos: ReadonlyMap<string, L>
  titulos: ReadonlyMap<string, string>
  /** O 1º passo de cada começo de caminho (`rota` de `trilhaNaObra`), achado uma vez. */
  rotas: Map<string, string | null>
}
const tabelasGuardadas = new WeakMap<OrdemDaObra, Promise<TabelasDoLivro>>()
function tabelasDoLivro(ordem: OrdemDaObra): Promise<TabelasDoLivro> {
  const guardadas = tabelasGuardadas.get(ordem)
  if (guardadas) return guardadas
  const esq = ordem.esquema
  const pedido = (async (): Promise<TabelasDoLivro> => {
    const sub = await temSubcolecoes()
    const [grupos, titulos] = await Promise.all([
      executar<L>(
        sub
          ? `SELECT g.id, g.publication, g.volume, g.title_pt, g.title_de, g.path, g.parent_id, g.numero, coalesce(f.quantas, 0) AS subcolecoes FROM ${esq}.author_group g
             LEFT JOIN (SELECT parent_id, count(*) AS quantas FROM ${esq}.author_group WHERE parent_id IS NOT NULL GROUP BY parent_id) f ON f.parent_id = g.id`
          : `SELECT g.id, g.publication, g.volume, g.title_pt, g.title_de, g.path, NULL AS parent_id, NULL AS numero, 0 AS subcolecoes FROM ${esq}.author_group g`,
      ),
      // todos os «TI-<sigla>-…»: «.» é o sinal logo depois de «-»
      executar<L>(`SELECT unit_id, texto FROM ${esq}.unit_pt_render WHERE unit_id >= $de AND unit_id < $ate`, { $de: `TI-${ordem.sigla}-`, $ate: `TI-${ordem.sigla}.` }),
    ])
    return { grupos: new Map(grupos.map((l) => [s(l.id)!, l])), titulos: new Map(titulos.map((l) => [s(l.unit_id)!, s(l.texto) ?? ''])), rotas: new Map() }
  })()
  tabelasGuardadas.set(ordem, pedido)
  pedido.catch(() => tabelasGuardadas.delete(ordem))
  return pedido
}

/** O caminho do grupo do passo (`caminhoDoGrupo`), pelas tabelas do livro. */
async function caminhoNoLivro(ordem: OrdemDaObra, grupo: string) {
  const { grupos } = await tabelasDoLivro(ordem)
  const g = grupos.get(grupo)
  const pai = grupos.get(s(g?.parent_id) ?? '')
  return caminhoDasLinhas(g ? (pai ? [pai, g] : [g]) : [])
}

/** O português dos títulos (`idDoTitulo`), os que o pacote tem; o vazio não conta. */
async function titulosEmPortugues(esq: string, sigla: string, titulos: Iterable<string>): Promise<Map<string, string>> {
  const lista = [...new Set(titulos)]
  const saida = new Map<string, string>()
  if (lista.length === 0) return saida
  const linhas = await executar<L>(`SELECT unit_id, texto FROM ${esq}.unit_pt_render WHERE unit_id IN ${EM_IDS}`, {
    $ids: ids(lista.map((t) => idDoTitulo(sigla, t))),
  })
  const porId = new Map(linhas.map((l) => [s(l.unit_id)!, s(l.texto) ?? '']))
  for (const t of lista) {
    const pt = porId.get(idDoTitulo(sigla, t))?.trim()
    if (pt) saida.set(t, pt)
  }
  return saida
}

/** Os grupos do passo com o caminho (sem a sigla) e o número: a profundidade deles na trilha. */
async function gruposDaTrilha(ordem: OrdemDaObra, grupos: readonly GrupoNoCaminho[]): Promise<(GrupoDaTrilha & { caminho: string[] })[]> {
  if (grupos.length === 0) return []
  const porId = (await tabelasDoLivro(ordem)).grupos
  return grupos.map((g) => {
    const l = porId.get(g.id)
    const caminho = caminhoDoTrecho(l?.path, ordem.sigla) ?? []
    return { id: g.id, rotulo: g.rotulo, profundidade: caminho.length, numero: s(l?.numero), caminho }
  })
}

/** O período em português de um título do nível de cima (o da obra de catálogo: «Allgemeine Einleitung» → «Introdução geral»). */
async function periodoDoTitulo(ordem: OrdemDaObra, titulo: string): Promise<string | null> {
  const [l] = await executar<L>(
    `SELECT period_pt FROM ${ordem.esquema}.author_group WHERE publication = $sigla AND period_pt IS NOT NULL AND json_extract(path, '$[0]') = $t
     ORDER BY ordinal, id LIMIT 1`,
    { $sigla: ordem.sigla, $t: titulo },
  )
  return s(l?.period_pt)?.trim() || null
}

const mesmoCaminho = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((t, k) => b[k] === t)

type Extras = Pick<PassoDetalhe, 'trilha' | 'subtitulo' | 'conjunto' | 'bloco' | 'prancha' | 'semFigura'>

/** A trilha do passo e o título de cada nível de um caminho na língua da página (`trilhaNaObra`). */
interface TrilhaNaObra {
  trilha: ParteDaTrilha[]
  tituloDe: (caminho: readonly string[], j: number) => TituloNaLingua
  doPasso: (GrupoDaTrilha & { caminho: string[] })[]
}

/**
 * A trilha do passo `p` (src/leitura/trilha.ts): no livro em capítulos, a seção (`caminhoDaSecao`) até o título acima dela e a
 * entrada pelo caminho do item; na obra de catálogo, o passo sem grupo pelos títulos comuns às `caminhos` das linhas (tela 6), e
 * o passo com grupo só pelos grupos. Serve à página da leitura e aos lugares do livro fora dela (Tarefa 24a da Nunn).
 */
async function trilhaNaObra(
  ordem: OrdemDaObra,
  p: PassoDaLeitura,
  grupos: readonly GrupoNoCaminho[],
  caminhoDaSecao: string[] | null,
  caminhos: readonly (readonly string[] | null | undefined)[],
): Promise<TrilhaNaObra> {
  const esq = ordem.esquema
  const sigla = ordem.sigla
  const doPasso = await gruposDaTrilha(ordem, grupos)
  let niveis: string[] = []
  if (caminhoDaSecao) {
    niveis = caminhoDaSecao.length > 1 ? caminhoDaSecao.slice(0, -1) : [...caminhoDaSecao]
  } else if (ordem.capitulos && p.tipo === 'entrada') {
    if (await temColuna(esq, 'item', 'heading_path')) {
      const [l] = await executar<L>(`SELECT heading_path FROM ${esq}.item WHERE id = $item`, { $item: p.itemId })
      niveis = caminhoDoTrecho(l?.heading_path, sigla) ?? []
    }
  } else if (!ordem.capitulos && p.tipo === 'texto' && p.grupo === null) {
    niveis = prefixoComum(caminhos)
  }
  const titulos = [...niveis, ...(caminhoDaSecao ?? [])]
  const tabelas = await tabelasDoLivro(ordem)
  const pt = new Map(titulos.flatMap((t) => (tabelas.titulos.get(idDoTitulo(sigla, t))?.trim() ? [[t, tabelas.titulos.get(idDoTitulo(sigla, t))!.trim()] as const] : [])))
  const periodo = !ordem.capitulos && niveis.length > 0 && !pt.has(niveis[0]!) ? await periodoDoTitulo(ordem, niveis[0]!) : null
  const grupoDe = (caminho: readonly string[]) => doPasso.find((g) => mesmoCaminho(g.caminho, caminho))
  /** O título do nível `j` de `caminho`: o do grupo desse caminho, o português dele, o período (o 1º da obra de catálogo) ou o alemão. */
  const tituloDe = (caminho: readonly string[], j: number): TituloNaLingua => {
    const de = caminho[j]!
    const g = grupoDe(caminho.slice(0, j + 1))
    if (g) return { texto: g.rotulo }
    const traduzido = pt.get(de) ?? (j === 0 ? periodo : null)
    return traduzido ? { texto: traduzido } : { texto: de, lang: linguaDaObra(sigla) }
  }
  // no livro em capítulos, o título sem grupo leva à 1ª seção dele
  const rota = (j: number): string | null => {
    if (!ordem.capitulos) return null
    const prefixo = niveis.slice(0, j + 1)
    const chave = JSON.stringify(prefixo)
    const guardada = tabelas.rotas.get(chave)
    if (guardada !== undefined) return guardada
    const q = ordem.passos.find((x) => x.tipo === 'texto' && x.caminho && prefixo.every((t, k) => x.caminho![k] === t))
    const achada = q ? rotaDoPasso(sigla, q) : null
    tabelas.rotas.set(chave, achada)
    return achada
  }
  const daTrilha = caminhoDaSecao ? doPasso.filter((g) => g.profundidade <= niveis.length) : doPasso
  const trilha: ParteDaTrilha[] = trilhaDoPasso(niveis, daTrilha, (_, j) => tituloDe(niveis, j), rota)
  return { trilha, tituloDe, doPasso }
}

/**
 * A trilha (src/leitura/trilha.ts) e o que vai com ela (veja `PassoDetalhe`): no livro em capítulos, a seção até o título
 * acima dela (o dela vai abaixo do título do passo) e a entrada pelo caminho do item; na obra de catálogo, o passo sem grupo
 * pelos títulos comuns às linhas (tela 6), e o passo com grupo só pelos grupos (como antes).
 */
async function extrasDoPasso(ordem: OrdemDaObra, p: PassoDaLeitura, corpo: Corpo, grupos: readonly GrupoNoCaminho[]): Promise<Extras> {
  const esq = ordem.esquema
  const sigla = ordem.sigla
  const secao = corpo.secao
  const caminhoDaSecao = ordem.capitulos && p.tipo === 'texto' && secao ? secao.caminho : null
  const itemDaEntrada = ordem.capitulos && p.tipo === 'entrada' ? p.itemId : null
  const { trilha, tituloDe, doPasso } = await trilhaNaObra(
    ordem,
    p,
    grupos,
    caminhoDaSecao,
    corpo.linhas.map((l) => l.caminho),
  )
  const extras: Extras = { trilha, subtitulo: null, conjunto: null, bloco: null, prancha: null, semFigura: false }
  if (caminhoDaSecao && secao) {
    const ultimo = caminhoDaSecao.length - 1
    // o sítio do Anhang já está no título do passo («Anhang · Tell X»)
    // o capítulo sem número é o próprio título impresso («Farbbilder auf dem Umschlag»): embaixo, o português
    const soOTitulo = ultimo === 0 && secao.titulo === caminhoDaSecao[0]
    if ((secao.tituloDaSecao || soOTitulo) && secao.rotulo !== 'apendice') {
      const sub = tituloDe(caminhoDaSecao, ultimo)
      extras.subtitulo = { ...sub, texto: semORotulo(sub.texto, secao.titulo) }
    }
    if (ultimo > 0) extras.conjunto = tituloDe(caminhoDaSecao, ultimo - 1)
  }
  if (itemDaEntrada && p.tipo === 'entrada') {
    const [[prancha], [figura]] = await Promise.all([
      executar<L>(`SELECT alias FROM ${esq}.item_alias WHERE item_id = $item AND kind = 'prancha' ORDER BY alias LIMIT 1`, { $item: itemDaEntrada }),
      executar<L>(
        `SELECT i.kind = 'catalog' AND NOT EXISTS (SELECT 1 FROM ${esq}.image m WHERE m.item_id = i.id) AS sem FROM ${esq}.item i WHERE i.id = $item`,
        { $item: itemDaEntrada },
      ),
    ])
    extras.prancha = s(prancha?.alias) ? pecaNoLivro(sigla, p.volume, s(prancha!.alias)!) : null
    extras.semFigura = !!n(figura?.sem)
    const bloco = p.grupo !== null && ordem.grupos.get(p.grupo)?.paiId ? doPasso.find((g) => g.id === p.grupo) : undefined
    if (bloco?.numero) {
      const apelidos = ordem.passos.flatMap((q) => (q.tipo === 'entrada' && q.grupo === p.grupo && q.apelido ? [q.apelido] : []))
      extras.bloco = { rotulo: numeroComoImpresso(bloco.numero), faixa: faixaDosApelidos(apelidos) }
    }
  }
  return extras
}

/**
 * O lugar do passo `i` do livro em capítulos fora da página da leitura (Tarefa 24a da Nunn): a trilha dele, como a leitura a
 * mostra, e os títulos do caminho inteiro em português (a trilha e, numa seção, o título dela; o sítio do Anhang já está no
 * rótulo do passo e não se repete).
 */
async function lugarDoPasso(ordem: OrdemDaObra, i: number): Promise<{ trilha: ParteDaTrilha[]; titulos: string[] }> {
  const p = ordem.passos[i]!
  const grupos = p.grupo ? (await caminhoNoLivro(ordem, p.grupo)).grupos : []
  const caminhoDaSecao = ordem.capitulos && p.tipo === 'texto' ? (p.caminho ?? []) : null
  const { trilha, tituloDe } = await trilhaNaObra(ordem, p, grupos, caminhoDaSecao, [])
  const titulos = trilha.map((t) => t.rotulo)
  if (caminhoDaSecao && caminhoDaSecao.length > 1 && p.tipo === 'texto' && p.rotulo !== 'apendice') {
    // no artigo com todas as seções à vista, a trilha já acaba na própria seção (Uehlinger 1999; 26/12/2026): não se repete
    const daSecao = tituloDe(caminhoDaSecao, caminhoDaSecao.length - 1).texto
    if (titulos.at(-1) !== daSecao) titulos.push(daSecao)
  }
  return { trilha, titulos }
}

/**
 * O título sem grupo nem seção (o cabeçalho do catálogo, «C. Catálogo»; tela 2 da Nunn, revisão da Tarefa 24a) vira link à lista
 * do capítulo nesse cabeçalho: o capítulo (a 1ª parte) com a subcoleção que vem logo abaixo dele escolhida (`?sub=`).
 */
function comCabecalhosLigados(trilha: ParteDaTrilha[]): ParteDaTrilha[] {
  const capitulo = trilha[0]?.grupo
  if (!capitulo) return trilha
  return trilha.map((t, i) => {
    if (t.grupo || t.rota) return t
    const abaixo = trilha.slice(i + 1).find((x) => x.grupo)?.grupo
    return abaixo ? { ...t, rota: `/grupo/${encodeURIComponent(capitulo)}?sub=${encodeURIComponent(abaixo)}` } : t
  })
}

/** O lugar de uma peça no livro em capítulos: a rota do passo dela na leitura e a trilha desse passo (o «No livro» do objeto). */
export interface LugarNoLivroEmCapitulos {
  sigla: string
  rota: string
  trilha: ParteDaTrilha[]
}

/**
 * O lugar da peça `itemId` no livro em capítulos (tela 2 e 3 da Nunn, «No livro» e «Ler no livro»): a entrada dela (o selo G, a
 * figura K com descrição), ou a seção do caminho de títulos dela (a figura T, que o livro discute na seção; a 1ª com esse caminho,
 * senão a 1ª que começa por ele). null fora do livro em capítulos ou sem passo.
 */
export async function lugarNoLivroEmCapitulos(itemId: string): Promise<LugarNoLivroEmCapitulos | null> {
  const emCapitulos = await livrosEmCapitulos()
  for (const pub of await publicacoesAbertas()) {
    if (!emCapitulos.has(pub.sigla)) continue
    const ordem = await ordemGuardada(pub.sigla)
    if (!ordem?.capitulos) continue
    let i = ordem.porItem.get(itemId)
    if (i === undefined) {
      if (!(await temColuna(pub.esquema, 'item', 'heading_path'))) continue
      const [l] = await executar<L>(`SELECT heading_path FROM ${pub.esquema}.item WHERE id = $item`, { $item: itemId })
      if (!l) continue
      const caminho = caminhoDoTrecho(l.heading_path, pub.sigla) ?? []
      if (caminho.length === 0) continue
      const comeca = (x: readonly string[] | undefined) => !!x && caminho.every((t, k) => x[k] === t)
      const igual = ordem.passos.findIndex((x) => x.tipo === 'texto' && !!x.caminho && mesmoCaminho(x.caminho, caminho))
      const abaixo = igual >= 0 ? igual : ordem.passos.findIndex((x) => x.tipo === 'texto' && comeca(x.caminho))
      if (abaixo < 0) continue
      i = abaixo
    }
    const trilha = comCabecalhosLigados((await lugarDoPasso(ordem, i)).trilha)
    // no dicionário (Figueras 2013), a letra não diz onde a peça está: o verbete dela entra no caminho («… › M › Madaba»)
    const p = ordem.passos[i]!
    const verbete = LIVROS_PELOS_NOMES.includes(pub.sigla) && p.tipo === 'texto' && p.titulo && p.grupo && !trilha.some((x) => x.grupo === p.grupo) ? [{ rotulo: p.titulo, grupo: p.grupo }] : []
    return { sigla: pub.sigla, rota: rotaDaPeca(ordem, itemId, i), trilha: [...trilha, ...verbete] }
  }
  return null
}

/** «Gl. 12–13a»: o primeiro e o último apelido do bloco, com o começo comum («Gl. ») uma vez; um só, ele; nenhum, null. */
export function faixaDosApelidos(apelidos: readonly string[]): string | null {
  const a = apelidos[0]
  const b = apelidos.at(-1)
  if (!a || !b) return null
  if (a === b) return a
  const i = a.lastIndexOf(' ')
  return i > 0 && b.startsWith(a.slice(0, i + 1)) ? `${a}–${b.slice(i + 1)}` : `${a}–${b}`
}

async function corpoDoTexto(ordem: OrdemDaObra, p: Extract<PassoDaLeitura, { tipo: 'texto' }>): Promise<Corpo> {
  const esq = ordem.esquema
  const [linhas, figuras, referencias] = await Promise.all([linhasDoTexto(ordem, p.trechos), figurasCitadas(esq, p.trechos), referenciasDe(esq, p.trechos)])
  return { pagina: p.pagina, linhas: await comCabecalhos(ordem, await comMapas(ordem, linhas)), figuras, entrada: null, referencias }
}

/**
 * Os títulos que começam no meio do passo (q6 da decisão 93; tela 6 da Nunn): na linha cujo caminho muda em relação à
 * anterior do mesmo passo, os títulos novos, em alemão e em português (o português do título, ou o alemão sem ele). No começo
 * do passo, nenhum: a trilha já diz onde ele está.
 */
async function comCabecalhos(ordem: OrdemDaObra, linhas: LinhaDaLeitura[]): Promise<LinhaDaLeitura[]> {
  const novos = linhas.map((l, k) => (k === 0 ? [] : cabecalhosQueComecam(linhas[k - 1]!.caminho, l.caminho)))
  if (novos.every((x) => x.length === 0)) return linhas
  const pt = await titulosEmPortugues(ordem.esquema, ordem.sigla, novos.flat())
  return linhas.map((l, k) =>
    novos[k]!.length === 0 ? l : { ...l, cabecalhos: novos[k]!.map((de) => ({ de, pt: pt.has(de) ? { texto: pt.get(de)! } : { texto: de, lang: linguaDaObra(ordem.sigla) } })) },
  )
}

/** O passo de texto do livro em capítulos: a seção inteira (`detalheDaSecao`) e, para a página da leitura, as linhas dela. */
async function corpoDaSecao(ordem: OrdemDaObra, i: number): Promise<Corpo> {
  const secao = await detalheDaSecao(ordem, i)
  const linha = (t: SecaoDetalhe['trechos'][number], rotulo: string | null): LinhaDaLeitura => ({
    id: t.id,
    rotulo,
    texto: t.texto,
    portugues: t.portugues,
    termos: t.termos,
    estado: t.estado,
    desatualizada: t.desatualizada,
    caminho: t.caminho,
  })
  return {
    pagina: secao.paginas.primeira,
    linhas: [...secao.trechos.map((t) => linha(t, null)), ...secao.legendas.map((t) => linha(t, ROTULO_DA_LEGENDA_DA_ABB))],
    figuras: secao.figuras,
    entrada: null,
    referencias: secao.referencias,
    secao,
  }
}

/**
 * A linha da legenda ganha o mapa (§ 9 do desenho): as entradas da parte que ela abre, divididas pela datação EBW quando a parte
 * tem dois mapas da tabela (`entradasDoMapa`). Os códigos só são lidos quando a legenda está na tabela.
 */
async function comMapas(ordem: OrdemDaObra, linhas: LinhaDaLeitura[]): Promise<LinhaDaLeitura[]> {
  return Promise.all(
    linhas.map(async (l) => {
      const parte = ordem.parteDaLegenda.get(l.id)
      return parte ? { ...l, mapa: { entradas: await entradasDoMapaDaLegenda(ordem, l.id, parte) } } : l
    }),
  )
}

async function entradasDoMapaDaLegenda(ordem: OrdemDaObra, legenda: string, parte: ParteDaLegenda): Promise<string[]> {
  const ebw = MAPAS_DO_LIVRO[legenda] ? await codigosEbw(ordem, parte.entradas) : new Map<string, string[]>()
  const entradas = parte.entradas.map((itemId) => ({ itemId, ebw: ebw.get(itemId) ?? [] }))
  return entradasDoMapa(legenda, parte.legendas, entradas, MAPAS_DO_LIVRO)
}

/** Uma legenda da obra para a conferência (scripts/conferir-leitura.ts): o volume, o número da parte nele e as entradas do mapa. */
export interface MapaDaLeitura {
  legenda: string
  volume: string
  parte: number
  entradas: string[]
}

/**
 * As legendas da obra, na ordem de leitura, cada uma com a parte e as entradas do mapa dela (as mesmas que a página mostra:
 * `comMapas`). Para a conferência no pacote (plano «Os mapas da introdução pelo mapa do app», Tarefa 2). null fora das obras
 * de leitura.
 */
export async function mapasDaLeitura(sigla: string): Promise<MapaDaLeitura[] | null> {
  const ordem = await ordemGuardada(sigla)
  if (!ordem) return null
  return Promise.all(
    [...ordem.parteDaLegenda].map(async ([legenda, parte]) => ({
      legenda,
      volume: parte.volume,
      parte: parte.numero,
      entradas: await entradasDoMapaDaLegenda(ordem, legenda, parte),
    })),
  )
}

/** Os códigos EBW de cada entrada (`dating_ebw` das datações do item); sem as tabelas (pacote de antes), nenhum. */
async function codigosEbw(ordem: OrdemDaObra, itens: readonly string[]): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  if (!ordem.temEbw || itens.length === 0) return saida
  const esq = ordem.esquema
  const linhas = await executar<L>(
    `SELECT DISTINCT d.subject_id AS item, e.ebw_code AS codigo FROM ${esq}.dating d JOIN ${esq}.dating_ebw e ON e.dating_id = d.id
     WHERE d.subject_type = 'item' AND d.subject_id IN ${EM_IDS}`,
    { $ids: ids(itens) },
  )
  for (const l of linhas) {
    const item = s(l.item)!
    saida.set(item, [...(saida.get(item) ?? []), s(l.codigo)!])
  }
  return saida
}

async function corpoDaEntrada(ordem: OrdemDaObra, p: Extract<PassoDaLeitura, { tipo: 'entrada' }>): Promise<Corpo> {
  const esq = ordem.esquema
  const descricoes = await descricoesDe(esq, p.itemId)
  const idsDasDescricoes = descricoes.map((l) => s(l.id)!)
  const [linhas, citadas, referencias, [peca], [itemL]] = await Promise.all([
    linhasDaEntrada(esq, p.itemId, descricoes, ordem.capitulos, p.serie ?? ''),
    figurasCitadas(esq, idsDasDescricoes, [p.itemId]),
    referenciasDe(esq, idsDasDescricoes, [p.itemId]),
    resumosDosItens([p.itemId], 'dada'),
    executar<L>(`SELECT text_page FROM ${esq}.item WHERE id = $item`, { $item: p.itemId }),
  ])
  // a outra peça do mesmo objeto, citada na descrição, não traz o objeto da entrada às citadas (fix final, m3)
  const figuras = peca ? citadas.filter((f) => f.numero !== peca.numero) : citadas
  const deslocamentos = ordem.volumes.find((v) => v.volume === p.volume)?.deslocamentos ?? []
  return { pagina: paginaImpressa(n(itemL?.text_page), deslocamentos), linhas, figuras, entrada: peca ?? null, referencias }
}

// ---------------------------------------------------------------------------
// As entradas da leitura a partir do grupo e do objeto
// ---------------------------------------------------------------------------

/**
 * A rota do 1º passo do grupo na leitura: o passo do trecho que abre o grupo (o começo dele, mesmo quando outro grupo que
 * começa ali ficou com o bloco) ou, antes dele, o 1º passo de uma entrada do grupo ou de uma subcoleção dele. null fora das
 * obras de leitura.
 */
export async function passoDoGrupo(grupoId: string): Promise<string | null> {
  for (const pub of await obrasDosIds([grupoId])) {
    const ordem = await ordemGuardada(pub.sigla)
    const g = ordem?.grupos.get(grupoId)
    if (!ordem || !g) continue
    let melhor = g.comeco ? (ordem.porTrecho.get(g.comeco) ?? Infinity) : Infinity
    ordem.passos.forEach((q, i) => {
      if (i >= melhor || q.grupo === null) return
      if (dentroDoGrupo(ordem, q.grupo, grupoId)) melhor = i
    })
    return melhor === Infinity ? null : rotaDoPasso(pub.sigla, ordem.passos[melhor]!)
  }
  return null
}

/** A rota do passo da entrada do item (`TESTE-0003` → `/ler/TESTE/entrada/3`); null fora das obras de leitura. */
export async function passoDoItem(itemId: string): Promise<string | null> {
  for (const pub of await obrasDosIds([itemId])) {
    const ordem = await ordemGuardada(pub.sigla)
    const i = ordem?.porItem.get(itemId)
    if (ordem && i !== undefined) return rotaDaPeca(ordem, itemId, i)
  }
  return null
}


// ---------------------------------------------------------------------------
// O livro em capítulos nas Coleções (tela 5 da Nunn; Tarefa 24a)
// ---------------------------------------------------------------------------

/**
 * O que as Coleções mostram de um capítulo, de uma seção ou de um bloco do catálogo do livro em capítulos: as páginas impressas
 * dos passos dele, as peças (o catálogo e as figuras), a faixa do catálogo («Gl. 12–13a»), quantas não têm figura no livro, as
 * seções (os títulos logo abaixo do capítulo), os sítios do Anhang, o 1º passo da leitura e, no bloco, o título acima dele
 * («C. Catálogo»), em português.
 */
export interface ResumoNoCapitulo {
  paginas: { de: number; ate: number } | null
  /** As peças de catálogo (o selo G) do grupo. */
  catalogo: number
  /** As figuras (T, R, S, K); as Abbildungen não são peças e não contam (Tarefa 25b). */
  figuras: number
  semFigura: number
  /** «Gl. 12–13a»: o primeiro e o último apelido de catálogo do grupo, na ordem dele; null sem catálogo. */
  faixa: string | null
  /** No capítulo: os títulos logo abaixo dele (as seções e os catálogos, «A.», «B.», «C. Catálogo»). */
  secoes: number
  /** Os sítios do Anhang (os passos do Apêndice). */
  sitios: number
  /** A rota do 1º passo do grupo na leitura; null sem passo. */
  leitura: string | null
  /** O bloco do catálogo: o título acima dele («C. Catálogo»), em português (ou o alemão impresso); null na seção. */
  cabecalho: TituloNaLingua | null
}

/**
 * O título entre o capítulo e o bloco («C. Catálogo», na Nunn). Não é cabeçalho o título do próprio grupo de cima: o livro em
 * partes (Muller 2002: «Segunda parte › Capítulo VI › B. Módulos») repetia o capítulo no caminho da seção (2/1/2027).
 */
export function cabecalhoDoBloco(caminho: readonly string[], doPai: readonly string[]): string | null {
  return caminho.length > 2 && caminho[1] !== doPai[doPai.length - 1] ? caminho[1]! : null
}

/**
 * O resumo de cada grupo (de cima e subcoleção) do livro em capítulos `sigla` (`ResumoNoCapitulo`), pelo id; vazio se a
 * publicação não é livro em capítulos aberto.
 */
export function resumoDosCapitulos(sigla: string): Promise<ReadonlyMap<string, ResumoNoCapitulo>> {
  const motor = geracaoDoBanco()
  if (resumosGuardados?.motor !== motor) resumosGuardados = { motor, porSigla: new Map() }
  const cache = resumosGuardados.porSigla
  const guardado = cache.get(sigla)
  if (guardado) return guardado
  const pedido = lerResumoDosCapitulos(sigla)
  cache.set(sigla, pedido)
  pedido.catch(() => {
    if (cache.get(sigla) === pedido) cache.delete(sigla)
  })
  return pedido
}

/** O que está em cada grupo e nos de cima dele, numa passada: as publicações do usuário têm quase mil grupos (26/12/2026). */
function porGrupo<T>(ordem: OrdemDaObra, lista: readonly T[], grupoDe: (x: T) => string | null): Map<string, T[]> {
  const saida = new Map<string, T[]>()
  for (const x of lista)
    for (let g = grupoDe(x); g; g = ordem.grupos.get(g)?.paiId ?? null) {
      const atual = saida.get(g)
      if (atual) atual.push(x)
      else saida.set(g, [x])
    }
  return saida
}

/**
 * As seções que são só texto (sem outra seção dentro e sem entrada do catálogo) → a rota do texto delas. A linha da seção, nas
 * Coleções, abre logo o texto (relato do usuário, 26/12/2026: a página da seção abria vazia, e o texto só vinha num segundo toque).
 */
export async function secoesDeTexto(sigla: string): Promise<ReadonlyMap<string, string>> {
  const ordem = await ordemGuardada(sigla)
  if (!ordem) return new Map()
  const passos = porGrupo(ordem, ordem.passos, (q) => q.grupo)
  const comSecoes = new Set([...passos.keys()].map((g) => ordem.grupos.get(g)?.paiId))
  return new Map(
    [...passos].flatMap(([g, lista]) => (ordem.grupos.get(g)?.paiId && !comSecoes.has(g) && lista.every((q) => q.tipo === 'texto') ? [[g, rotaDoPasso(sigla, lista[0]!)] as [string, string]] : [])),
  )
}

async function lerResumoDosCapitulos(sigla: string): Promise<Map<string, ResumoNoCapitulo>> {
  const saida = new Map<string, ResumoNoCapitulo>()
  if (!(await livrosEmCapitulos()).has(sigla)) return saida
  const ordem = await ordemGuardada(sigla)
  if (!ordem?.capitulos) return saida
  const esq = ordem.esquema
  const [gruposL, itensL] = await Promise.all([
    executar<L>(`SELECT id, parent_id, path FROM ${esq}.author_group WHERE publication = $sigla`, { $sigla: sigla }),
    executar<L>(
      `SELECT gi.group_id, gi.ordinal, i.id, i.kind, EXISTS (SELECT 1 FROM ${esq}.image m WHERE m.item_id = i.id) AS imagem
       FROM ${esq}.author_group_item gi JOIN ${esq}.item i ON i.id = gi.item_id WHERE i.publication = $sigla`,
      { $sigla: sigla },
    ),
  ])
  const apelidos = await apelidosDosItens([...new Set(itensL.map((l) => s(l.id)!))])
  const caminhos = new Map(gruposL.map((l) => [s(l.id)!, caminhoDoTrecho(l.path, sigla) ?? []]))
  // o título logo abaixo do capítulo, quando o bloco fica abaixo dele («C. Musterkatalog»)
  const cabecalhos = [...caminhos.values()].filter((c) => c.length > 2).map((c) => c[1]!)
  const pt = await titulosEmPortugues(esq, sigla, cabecalhos)
  const passosDe = porGrupo(ordem, ordem.passos, (q) => q.grupo)
  const itensDe = porGrupo(ordem, itensL, (x) => s(x.group_id))
  const caminhosDosFilhos = new Map<string, string[][]>()
  for (const g of gruposL) {
    const pai = s(g.parent_id)
    if (pai) caminhosDosFilhos.set(pai, [...(caminhosDosFilhos.get(pai) ?? []), caminhos.get(s(g.id)!)!])
  }
  for (const l of gruposL) {
    const id = s(l.id)!
    const caminho = caminhos.get(id)!
    const passos = passosDe.get(id) ?? []
    const paginas = passos.flatMap((q) => {
      const de = q.tipo === 'texto' ? q.pagina : (q.pagina ?? 0)
      const ate = q.tipo === 'texto' ? (q.ultimaPagina ?? q.pagina) : de
      return de > 0 ? [de, ate] : []
    })
    // o capítulo de dentro de um livro (o do usuário) tem as peças das seções dele; o grupo de cima já as tem todas
    const doGrupo = itensDe.get(id) ?? []
    const itens = (s(l.parent_id) ? umaVez(doGrupo) : doGrupo.filter((x) => s(x.group_id) === id)).sort((a, b) => (n(a.ordinal) ?? 0) - (n(b.ordinal) ?? 0))
    // as Abbildungen não são peças (decisão 106 da Nunn; Tarefa 25b): fora da contagem das figuras
    const doCatalogo = itens.filter((x) => x.kind === 'catalog')
    const figuras = itens.filter((x) => x.kind !== 'catalog' && x.kind !== 'intro_figure')
    const apelidosDoCatalogo = doCatalogo.flatMap((x) => {
      const a = (apelidos.get(s(x.id)!) ?? []).find((y) => !y.startsWith('Tf.'))
      return a ? [a] : []
    })
    const filhos = caminhosDosFilhos.get(id) ?? []
    const primeiro = passos[0]
    const cabecalho = s(l.parent_id) ? cabecalhoDoBloco(caminho, caminhos.get(s(l.parent_id)!) ?? []) : null
    saida.set(id, {
      paginas: paginas.length ? { de: Math.min(...paginas), ate: Math.max(...paginas) } : null,
      catalogo: doCatalogo.length,
      figuras: figuras.length,
      semFigura: doCatalogo.filter((x) => !n(x.imagem)).length,
      faixa: faixaDosApelidos(apelidosDoCatalogo),
      secoes: new Set(filhos.filter((c) => c.length > 1).map((c) => c[1]!)).size,
      sitios: passos.filter((q) => q.tipo === 'texto' && q.rotulo === 'apendice').length,
      leitura: primeiro ? rotaDoPasso(sigla, primeiro) : null,
      cabecalho: cabecalho ? (pt.has(cabecalho) ? { texto: pt.get(cabecalho)! } : { texto: cabecalho, lang: linguaDaObra(sigla) }) : null,
    })
  }
  return saida
}

// ---------------------------------------------------------------------------
// A posição guardada e os trechos achados pela busca (Tarefa 5)
// ---------------------------------------------------------------------------

const ROTA_GUARDADA = /^\/ler\/([^/]+)\/(trecho|entrada)\/([^/]+)$/

const decodificar = (v: string): string | null => {
  try {
    return decodeURIComponent(v)
  } catch {
    return null
  }
}

/**
 * O título do passo da rota guardada (`lerPosicao`) na obra `sigla`: «TESTE I, p. 11» ou «TESTE I: 2», como o `titulo` de
 * `passoDaLeitura`. null quando a rota não é da leitura desta obra ou o pacote não tem o passo (o «Continuar» não aparece).
 */
export async function tituloDaPosicao(sigla: string, rota: string): Promise<string | null> {
  const m = ROTA_GUARDADA.exec(rota)
  const siglaDaRota = m ? decodificar(m[1]!) : null
  const chave = m ? decodificar(m[3]!) : null
  if (!m || siglaDaRota !== sigla || chave === null) return null
  const ordem = await ordemGuardada(sigla)
  const i = m[2] === 'trecho' ? ordem?.porTrecho.get(chave) : ordem?.porEntrada.get(chave)
  const p = i === undefined ? undefined : ordem!.passos[i]
  return p ? tituloDoPasso(sigla, p) : null
}

/** Um trecho de introdução na ordem de leitura: a obra, o passo (o índice na ordem) e o que o rótulo do achado usa. */
export interface TrechoNaLeitura {
  sigla: string
  /** O índice do passo na ordem da obra: os trechos do mesmo passo são um achado só. */
  passo: number
  /** «TESTE I, p. 10»; no livro em capítulos, «TESTEN, Kap. 2 · B. III. 2», «TESTEN, Kap. 2, nota 1», «TESTEN Gl. 12». */
  rotulo: string
  pagina: number
  rotuloDoTipo: TipoDeTexto | 'entrada' | 'nota'
  /** Livro em capítulos (Tarefa 24a da Nunn): a rota do achado (a da entrada, para a descrição do catálogo). */
  rota?: string
  /** Livro em capítulos: o caminho em português, sem o livro (a linha embaixo do recorte). */
  trilha?: string[]
  /** Livro em capítulos: a nota é um achado à parte do texto da seção que a chama (a chave dela). */
  separado?: string
}

const NOTA_DO_CAPITULO = /-nota-(\d+)$/

/**
 * Os trechos (ids) que estão num passo de texto de alguma obra de leitura aberta; os outros ficam fora do mapa. No livro em
 * capítulos (tela 7 da Nunn; Tarefa 24a), com o rótulo do livro e o lugar: a seção («TESTEN, Kap. 2 · B. III. 2»), a nota
 * («TESTEN, Kap. 2, nota 1», à parte), o Apêndice e a descrição da entrada do catálogo («TESTEN Gl. 12»), com o caminho em
 * português.
 */
export async function trechosNaLeitura(trechos: readonly string[]): Promise<Map<string, TrechoNaLeitura>> {
  const saida = new Map<string, TrechoNaLeitura>()
  if (trechos.length === 0) return saida
  for (const pub of await obrasDosIds(trechos)) {
    const ordem = await ordemGuardada(pub.sigla)
    if (!ordem) continue
    const lugares = new Map<number, Promise<{ trilha: ParteDaTrilha[]; titulos: string[] }>>()
    const lugar = (i: number) => {
      let l = lugares.get(i)
      if (!l) lugares.set(i, (l = lugarDoPasso(ordem, i)))
      return l
    }
    for (const id of trechos) {
      const i = ordem.porTrecho.get(id)
      const p = i === undefined ? undefined : ordem.passos[i]
      if (!p || p.tipo !== 'texto' || saida.has(id)) continue
      const base = { sigla: pub.sigla, passo: i!, pagina: p.pagina }
      if (!ordem.capitulos) {
        saida.set(id, { ...base, rotulo: tituloDoPasso(pub.sigla, p), rotuloDoTipo: p.rotulo })
        continue
      }
      const livro = rotuloDoVolume(pub.sigla, p.volume)
      const titulo = tituloDoPasso(pub.sigla, p)
      const nota = NOTA_DO_CAPITULO.exec(id)
      const { trilha, titulos } = await lugar(i!)
      if (nota) {
        saida.set(id, {
          ...base,
          rotulo: `${livro}, ${titulo.split(' · ')[0]}, nota ${nota[1]}`,
          rotuloDoTipo: 'nota',
          trilha: trilha.slice(0, 1).map((t) => t.rotulo),
          separado: id,
        })
      } else {
        saida.set(id, { ...base, rotulo: `${livro}, ${titulo}`, rotuloDoTipo: p.rotulo, trilha: p.rotulo === 'apendice' ? [] : titulos })
      }
    }
    // a descrição de uma entrada do catálogo (o selo G, a figura K): o passo da entrada
    if (!ordem.capitulos) continue
    const faltam = trechos.filter((id) => !saida.has(id) && id.startsWith(`PA-${pub.sigla}-`))
    if (faltam.length === 0) continue
    const descricoes = await executar<L>(
      `SELECT pi.passage_id, pi.item_id FROM ${pub.esquema}.passage_item pi JOIN ${pub.esquema}.passage p ON p.id = pi.passage_id
       WHERE pi.role = 'describes' AND p.kind = 'catalog_description' AND pi.passage_id IN ${EM_IDS}`,
      { $ids: ids(faltam) },
    )
    for (const l of descricoes) {
      const id = s(l.passage_id)!
      const i = ordem.porItem.get(s(l.item_id)!)
      const p = i === undefined ? undefined : ordem.passos[i]
      if (!p || p.tipo !== 'entrada' || saida.has(id)) continue
      saida.set(id, {
        sigla: pub.sigla,
        passo: i!,
        pagina: p.pagina ?? 0,
        rotulo: tituloDoPasso(pub.sigla, p),
        rotuloDoTipo: 'entrada',
        rota: rotaDoPasso(pub.sigla, p),
        trilha: (await lugar(i!)).titulos,
      })
    }
  }
  return saida
}

// ---------------------------------------------------------------------------
// O livro em capítulos: a seção e as seções que citam uma peça (Tarefa 22 da Nunn)
// ---------------------------------------------------------------------------

const EM_PARAGRAFO = /-§(\d+)-/

/**
 * A rota do destino de uma remissão (`passage_ref`): o § do livro em parágrafos aberto, o passo da leitura que contém o
 * trecho (outro livro de leitura aberto, ou outro volume da mesma obra). `alvo` (`target_volume`) é a sigla de um livro aberto
 * ou um volume desta obra; o trecho tem de ser do livro de destino (`PA-<sigla>-…`) e existir no pacote. Fora disso, null
 * (revisão da Tarefa 22, m1: nada de link para um § que o pacote não tem).
 */
async function rotaDaRemissao(ordem: OrdemDaObra, alvo: string, trecho: string | null): Promise<string | null> {
  if (!trecho) return null
  const pubs = await publicacoesAbertas()
  const destino =
    pubs.find((p) => p.sigla === alvo) ?? (ordem.volumes.some((v) => v.volume === alvo) ? pubs.find((p) => p.sigla === ordem.sigla) : undefined)
  if (!destino || !trecho.startsWith(`PA-${destino.sigla}-`)) return null
  if ((await livrosEmParagrafos()).has(destino.sigla)) {
    const m = EM_PARAGRAFO.exec(trecho)
    const numero = m ? numeroDoParagrafo(`§${m[1]}`) : null
    if (numero === null) return null
    const [l] = await executar<L>(`SELECT 1 AS tem FROM ${destino.esquema}.passage WHERE id = $id`, { $id: trecho })
    return l ? caminhoDoParagrafo(destino.sigla, numero) : null
  }
  const outra = await ordemGuardada(destino.sigla)
  return outra?.porTrecho.has(trecho) ? rotaDoTrecho(destino.sigla, trecho) : null
}

/** A seção do passo de texto `i` do livro em capítulos (veja `SecaoDetalhe`). */
/** As peças que os trechos `trechos` do livro em capítulos citam, com os apelidos com que ele as cita (`linksDaSecao`). */
export async function referenciasDosTrechos(esq: string, trechos: readonly string[], comAsLidas = false): Promise<ReferenciaDaSecao[]> {
  const mencoes = await executar<L>(
    `SELECT pi.item_id, i.number, i.suffix, i.series, json_group_array(DISTINCT pi.passage_id) AS trechos
     FROM ${esq}.passage_item pi JOIN ${esq}.item i ON i.id = pi.item_id
     WHERE (pi.role = 'mentions'${comAsLidas ? ` OR (pi.role = 'describes' AND i.kind = 'catalog' AND EXISTS (SELECT 1 FROM ${esq}.passage p WHERE p.id = pi.passage_id AND p.kind = 'running_text'))` : ''})
       AND pi.passage_id IN ${EM_IDS} GROUP BY pi.item_id`,
    { $ids: ids(trechos) },
  )
  const itens = mencoes.map((l) => s(l.item_id)!)
  const [objetos, apelidos] = await Promise.all([numerosDosItens(itens), apelidosDosItens(itens)])
  return mencoes
    .map((l) => ({
      itemId: s(l.item_id)!,
      objeto: objetos.get(s(l.item_id)!)!,
      numero: n(l.number) ?? 0,
      sufixo: s(l.suffix) ?? '',
      serie: s(l.series) ?? '',
      apelidos: apelidos.get(s(l.item_id)!) ?? [],
      trechos: JSON.parse(s(l.trechos) ?? '[]') as string[],
    }))
    .sort((a, b) => cmpTexto(a.serie, b.serie) || a.numero - b.numero || cmpTexto(a.sufixo, b.sufixo) || cmpTexto(a.itemId, b.itemId))
}

/**
 * As peças que cada descrição de um livro em capítulos cita, para a página da peça (`linksDaSecao`: «em relação ao nº 182» na MAQ,
 * «CAT1–118» na YAV; passo 2 do plano geral, 23/12/2026). Os trechos dos outros livros ficam de fora: a página já os liga.
 */
export async function referenciasDasLeituras(leituras: readonly { publicacao: string; passagemId: string }[]): Promise<ReferenciaDaSecao[]> {
  const emCapitulos = await livrosEmCapitulos()
  const saida: ReferenciaDaSecao[] = []
  for (const pub of await publicacoesAbertas()) {
    const dele = leituras.filter((l) => l.publicacao === pub.sigla).map((l) => l.passagemId)
    if (dele.length > 0 && emCapitulos.has(pub.sigla) && !FIGURAS_MARCADAS.has(pub.sigla)) saida.push(...(await referenciasDosTrechos(pub.esquema, dele)))
  }
  return saida
}

/** A leitura cujas citações abrem a obra: a dos artigos do usuário, no português dele ou na tradução do que ele publicou em inglês, e a do Keel, que cita pelo título. */
export const comObrasCitadas = (l: { publicacao: string; lingua?: string }): boolean => l.lingua === 'pt' || l.publicacao === PUBLICACOES_SKC || FIGURAS_MARCADAS.has(l.publicacao)

/** As obras que as leituras citam, por trecho, para a página da peça (os artigos do usuário, «(Staubli 2009)»; o Keel, «Frankfort CS 132»). */
export async function obrasDasLeituras(leituras: readonly { publicacao: string; passagemId: string; lingua?: string }[]): Promise<Map<string, ObraDaLista[]>> {
  const saida = new Map<string, ObraDaLista[]>()
  const dosArtigos = leituras.filter(comObrasCitadas)
  if (dosArtigos.length === 0) return saida
  for (const pub of await publicacoesAbertas()) {
    const dele = dosArtigos.filter((l) => l.publicacao === pub.sigla).map((l) => l.passagemId)
    if (dele.length === 0) continue
    for (const c of await executar<L>(SQL_OBRAS_DAS_LISTAS(pub.esquema), { $ids: ids(dele) }))
      saida.set(s(c.passage_id)!, [...(saida.get(s(c.passage_id)!) ?? []), { bruto: s(c.raw)!, bibId: s(c.bib_entry_id)! }])
  }
  return saida
}

async function detalheDaSecao(ordem: OrdemDaObra, i: number): Promise<SecaoDetalhe> {
  const p = ordem.passos[i] as Extract<PassoDaLeitura, { tipo: 'texto' }>
  const esq = ordem.esquema
  const volume = ordem.volumes.find((v) => v.volume === p.volume)
  const impressa = (x: number | null) => paginaImpressa(x, volume?.deslocamentos ?? [])
  const caminho = p.caminho ?? []
  const [kinds, semLetra, letras, citadas, referencias, refs, grupo, anterior, seguinte] = await Promise.all([
    executar<L>(`SELECT id, kind FROM ${esq}.passage WHERE id IN ${EM_IDS}`, { $ids: ids(p.trechos) }),
    trechosDoLivro(esq, ordem.sigla, p.trechos, impressa),
    // o negrito e o itálico do livro, e as obras que o texto cita (as publicações do usuário, 24/12/2026)
    letrasDosTrechos(p.trechos),
    executar<L>(SQL_OBRAS_DAS_LISTAS(esq), { $ids: ids(p.trechos) }),
    // as peças que a seção lê entram com as que ela cita: a figura e o texto dela na mesma página
    referenciasDosTrechos(esq, p.trechos, true),
    executar<L>(`SELECT passage_id, raw, target_volume, target_page, target_passage FROM ${esq}.passage_ref WHERE passage_id IN ${EM_IDS} ORDER BY id`, {
      $ids: ids(p.trechos),
    }),
    p.grupo ? caminhoDoGrupo(esq, p.grupo) : Promise.resolve({ caminho: [], grupos: [] }),
    vizinho(ordem, ordem.passos[i - 1], p.volume, p),
    vizinho(ordem, ordem.passos[i + 1], p.volume, p),
  ])
  const doCaminho: string[] = []
  for (let g = p.grupo; g; g = ordem.grupos.get(g)?.paiId ?? null) doCaminho.push(g)
  const primeiraDe = (g: string) => !ordem.passos.slice(0, i).some((q) => q.tipo === 'texto' && dentroDoGrupo(ordem, q.grupo, g))
  const [ingles, emIngles, edicao, diferencas, versao, paralelos] = await Promise.all([
    inglesDosTrechos(esq, p.trechos),
    tituloEmIngles(esq, p.grupo),
    edicaoInglesa(esq, p.volume),
    diferencasDe(esq, [...p.trechos, ...(p.grupo ? [p.grupo] : [])]),
    // a 1ª seção do capítulo: a de antes é de outro capítulo
    versaoDaSecao(esq, doCaminho, p.trechos, primeiraDe),
    // o da obra inteira, só na página dela
    paralelosDaSecao(esq, doCaminho, primeiraDe).then((ps) => ps.filter((x) => x.nivel !== 'obra')),
  ])
  const trechos = semLetra.map((t) => {
    const letra = letras.get(t.id)
    const difs = diferencas.get(t.id)
    const obras = citadas.flatMap((c) => (s(c.passage_id) === t.id ? [{ bruto: s(c.raw)!, bibId: s(c.bib_entry_id)! }] : []))
    const en = ingles.get(t.id)
    if (en) return { ...t, ingles: en.texto, letra: { ...(letra ?? { pt: [], original: [] }), en: en.italico }, ...(obras.length > 0 ? { obras } : {}), ...(difs ? { diferencas: difs } : {}) }
    return letra || obras.length > 0 || difs ? { ...t, ...(letra ? { letra } : {}), ...(obras.length > 0 ? { obras } : {}), ...(difs ? { diferencas: difs } : {}) } : t
  })
  const kindDe = new Map(kinds.map((l) => [s(l.id)!, s(l.kind)]))
  const corridos = trechos.filter((t) => kindDe.get(t.id) === 'running_text')
  const legendas = trechos.filter((t) => kindDe.get(t.id) === 'caption')
  // as notas de uma página que falta no PDF: a nota no lugar da página já as conta
  const notas = trechos.filter((t) => kindDe.get(t.id) === 'footnote' && !/^Nota na p\. \d+, que falta\.$/u.test(t.texto))
  const itens = referencias.map((r) => r.itemId)
  const [figuras, remissoes, hipoteses] = await Promise.all([
    resumosDosItens(itens, 'fonte'),
    Promise.all(
      refs.map(
        async (l): Promise<RemissaoDaSecao> => ({
          trechoId: s(l.passage_id)!,
          bruto: s(l.raw) ?? '',
          sigla: s(l.target_volume) ?? '',
          pagina: n(l.target_page) ?? 0,
          trechoAlvo: s(l.target_passage),
          rota: await rotaDaRemissao(ordem, s(l.target_volume) ?? '', s(l.target_passage)),
        }),
      ),
    ),
    // as hipóteses dos trechos da seção (segunda passada da Nunn, n8), na ordem em que a coluna os mostra
    hipotesesDosTrechos(esq, [...corridos, ...legendas, ...notas].map((t) => t.id)),
  ])
  // as peças das hipóteses que a seção não cita (a figura de subtipo na seção do tipo-pai, regra s2; revisão final, M1): o
  // resumo dela, para a prévia dizer a peça como o livro a imprime e não o número do objeto
  const citados = new Set(itens)
  const fora = [...new Set(hipoteses.map((h) => h.alvo.itemId).filter((x): x is string => x !== null && !citados.has(x)))]
  const alvos = await resumosDosItens(fora, 'dada')
  const paginas = corridos.map((t) => t.pagina).filter((x): x is number => x !== null)
  return {
    sigla: ordem.sigla,
    localizador: p.localizador ?? '',
    ano: volume?.ano ?? null,
    titulo: tituloDoPasso(ordem.sigla, p),
    tituloDaSecao: caminho.length > 1 ? caminho[caminho.length - 1]! : null,
    rotulo: p.rotulo === 'apendice' ? 'apendice' : 'secao',
    caminho,
    grupos: grupo.grupos,
    paginas: { primeira: paginas.length > 0 ? Math.min(...paginas) : null, ultima: paginas.length > 0 ? Math.max(...paginas) : null },
    trechos: corridos,
    legendas,
    notas,
    referencias,
    figuras,
    remissoes,
    hipoteses,
    alvos,
    posicao: { ...(p.posicaoNoTitulo ?? p.posicao), de: caminho.length > 1 ? caminho[caminho.length - 2]! : null },
    rota: rotaDoTrecho(ordem.sigla, p.chave),
    anterior,
    seguinte,
    ...(ingles.size > 0 && emIngles ? { tituloEmIngles: emIngles } : {}),
    ...(ingles.size > 0 && edicao ? { edicaoInglesa: edicao } : {}),
    ...(versao ? { versao } : {}),
    ...(paralelos.length > 0 ? { paralelos } : {}),
    ...(p.grupo && diferencas.has(p.grupo) ? { diferencasDoTitulo: diferencas.get(p.grupo)! } : {}),
  }
}

/** Cada item uma vez (a peça lida em duas seções do mesmo capítulo). */
const umaVez = (itens: readonly L[]): L[] => [...new Map(itens.map((x) => [s(x.id), x])).values()]

/** O grupo `id` é `alvo` ou está dentro dele? */
function dentroDoGrupo(ordem: OrdemDaObra, id: string | null, alvo: string): boolean {
  for (let g = id; g; g = ordem.grupos.get(g)?.paiId ?? null) if (g === alvo) return true
  return false
}

/**
 * A seção `localizador` («K2.B.III.2», «K2», «ANH.<sítio>») do livro em capítulos `sigla`: o título «Kap. 2 · B. III. 2», os
 * trechos, as notas do capítulo que ela chama, as legendas, as peças citadas com os apelidos, as remissões e os passos
 * vizinhos da leitura. null: a publicação não é livro em capítulos aberto, ou não tem a seção.
 */
export async function secaoDaObra(sigla: string, localizador: string): Promise<SecaoDetalhe | null> {
  if (!(await livrosEmCapitulos()).has(sigla)) return null
  const ordem = await ordemGuardada(sigla)
  if (!ordem?.capitulos) return null
  const i = ordem.passos.findIndex((p) => p.tipo === 'texto' && p.localizador === localizador)
  return i < 0 ? null : detalheDaSecao(ordem, i)
}

/**
 * Os sítios do Anhang do livro em capítulos que são estes sítios (`ids`: o da página e os mesclados nele; Tarefa 24b da Nunn,
 * tela 4), como seções (`detalheDaSecao`), na ordem dos livros e da leitura, sem repetir. A ligação é a grafia do livro
 * (`sitio_grafia`, `origem 'livro'`, com a sigla do livro em capítulos): o nome do cabeçalho do sítio, que é o último título do
 * caminho do passo do Anhang (Tarefa 20a da Nunn). Dois cabeçalhos com o mesmo nome (um nome repetido no Anhang, três vezes no livro real) dão os dois.
 * [] sem livro em capítulos aberto, sem a tabela das grafias (pacote 5–7) ou sem grafia.
 */
export async function apendiceDosSitios(ids: readonly string[]): Promise<SecaoDetalhe[]> {
  if (ids.length === 0) return []
  const emCapitulos = await livrosEmCapitulos()
  if (emCapitulos.size === 0) return []
  const procurados = new Set(ids)
  const nomes = new Map<string, Set<string>>()
  for (const g of await grafiasDoPacote())
    if (g.origem === 'livro' && g.sigla !== null && emCapitulos.has(g.sigla) && procurados.has(g.sitio)) {
      if (!nomes.has(g.sigla)) nomes.set(g.sigla, new Set())
      nomes.get(g.sigla)!.add(g.texto)
    }
  const saida: SecaoDetalhe[] = []
  for (const pub of await publicacoesAbertas()) {
    const doLivro = nomes.get(pub.sigla)
    if (!doLivro) continue
    const ordem = await ordemGuardada(pub.sigla)
    if (!ordem?.capitulos) continue
    for (const [i, p] of ordem.passos.entries())
      if (p.tipo === 'texto' && p.rotulo === 'apendice' && p.caminho && p.caminho.length > 0 && doLivro.has(p.caminho[p.caminho.length - 1]!))
        saida.push(await detalheDaSecao(ordem, i))
  }
  return saida
}

/**
 * As seções do livro em capítulos (e os sítios do Anhang) que citam a peça (`passage_item 'mentions'` de um texto corrido ou de
 * uma nota; a nota conta na seção que a chama), uma por seção, na ordem dos livros e da leitura: «Discutida em» (tela 3 da
 * Nunn). A descrição de catálogo e a legenda não são seção; o livro em parágrafos tem `paragrafosQueCitam`.
 */
export async function secoesQueCitam(itemId: string): Promise<SecaoQueCita[]> {
  const emCapitulos = await livrosEmCapitulos()
  if (emCapitulos.size === 0) return []
  const saida: SecaoQueCita[] = []
  for (const pub of await publicacoesAbertas()) {
    if (!emCapitulos.has(pub.sigla)) continue
    const ordem = await ordemGuardada(pub.sigla)
    if (!ordem) continue
    const [linhas, [item], apelidos] = await Promise.all([
      executar<L>(
        `SELECT p.id, p.text, r.texto FROM ${pub.esquema}.passage_item pi JOIN ${pub.esquema}.passage p ON p.id = pi.passage_id
         LEFT JOIN ${pub.esquema}.unit_pt_render r ON r.unit_id = p.id
         WHERE pi.role = 'mentions' AND pi.item_id = $item AND p.kind IN ('running_text', 'footnote')`,
        { $item: itemId },
      ),
      executar<L>(`SELECT number, suffix, kind FROM ${pub.esquema}.item WHERE id = $item`, { $item: itemId }),
      apelidosDosItens([itemId]),
    ])
    // por passo, o trecho que vem primeiro nele (o texto corrido, depois as notas)
    const porPasso = new Map<number, L>()
    for (const l of linhas) {
      const i = ordem.porTrecho.get(s(l.id)!)
      if (i === undefined) continue
      const passo = ordem.passos[i]!
      const atual = porPasso.get(i)
      if (!atual || (passo.tipo === 'texto' && passo.trechos.indexOf(s(l.id)!) < passo.trechos.indexOf(s(atual.id)!))) porPasso.set(i, l)
    }
    const formas = [...(apelidos.get(itemId) ?? [])]
    if (item?.kind === 'catalog' && n(item.number) !== null) formas.push(`Nr. ${n(item.number)}${s(item.suffix) ?? ''}`)
    const marcadas = porPasso.size > 0 && (await tabelaDoComum('citacao_de_peca'))
      ? await executar<L>(
          `SELECT unidade, versao, antes, trecho FROM main.citacao_de_peca c WHERE unidade IN ${EM_IDS} AND EXISTS (SELECT 1 FROM json_each(c.itens) j WHERE j.value = $item) ORDER BY unidade, versao, ordinal`,
          { $ids: ids([...porPasso.values()].map((l) => s(l.id)!)), $item: itemId },
        )
      : []
    // onde está, no português, a primeira hipótese sobre a peça em cada trecho (no pacote, em caracteres; aqui, em UTF-16)
    const lidasEm = new Map(
      porPasso.size === 0
        ? []
        : (
            await executar<L>(
              `SELECT a.unit_id, min(a.pt_start) AS onde FROM ${pub.esquema}.hypothesis_anchor_pt a JOIN ${pub.esquema}.hypothesis h ON h.id = a.hypothesis_id
               WHERE h.target_id = $item AND a.pt_start IS NOT NULL AND a.unit_id IN ${EM_IDS} GROUP BY a.unit_id`,
              { $ids: ids([...porPasso.values()].map((l) => s(l.id)!)), $item: itemId },
            )
          ).map((l) => [s(l.unit_id)!, n(l.onde)!] as const),
    )
    const daHipotese = (l: L) => {
      const onde = lidasEm.get(s(l.id)!)
      return onde === undefined ? null : [...(s(l.texto) ?? '')].slice(0, onde).join('').length
    }
    const daCitacao = (l: L): { frase: string; lingua: 'pt' | 'original' } | null => {
      for (const [versao, texto, lingua] of [['pt', s(l.texto), 'pt'], ['original', s(l.text), 'original']] as const) {
        const lugares = marcadas.filter((c) => s(c.unidade) === s(l.id) && s(c.versao) === versao).map((c) => ({ antes: s(c.antes) ?? '', trecho: s(c.trecho) ?? '' }))
        const frase = texto && lugares.length > 0 ? fraseDaCitacao(texto, lugares) : null
        if (frase) return { frase, lingua }
      }
      return null
    }
    for (const [i, l] of [...porPasso].sort((a, b) => a[0] - b[0])) {
      const passo = ordem.passos[i] as Extract<PassoDaLeitura, { tipo: 'texto' }>
      const citada = daCitacao(l) ?? fraseQueCitaAPeca(s(l.text) ?? '', s(l.texto), formas, daHipotese(l))
      saida.push({
        sigla: pub.sigla,
        localizador: passo.localizador ?? '',
        titulo: tituloDoPasso(pub.sigla, passo),
        trechoId: s(l.id)!,
        ...citada,
        frase: semChamadas(citada.frase),
        caminho: passo.caminho ?? [],
        trilha: (await lugarDoPasso(ordem, i)).titulos,
        rota: rotaDoTrecho(pub.sigla, s(l.id)!),
      })
    }
  }
  return saida
}
