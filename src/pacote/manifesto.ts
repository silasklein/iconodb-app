/**
 * O manifesto do pacote (nucleo/manifest.json) e o que se pode dizer dele sem
 * mexer no aparelho: formato, Fonte (de onde os arquivos vêm), erros e sha256.
 */
import { arquivosDoBanco } from '../banco/arquivos'

/**
 * O schema que o pipeline gera agora e os que o app abre:
 * - 5: o de antes da Tarefa 16 (sem `redirecionamento`): o app só não tem redirecionamentos (src/pacote/redirecionamentos.ts);
 * - 6: com a tabela `redirecionamento` (Tarefa 16); é o pacote que está no Dropbox até a pessoa copiar o 8 (F11);
 * - 7: a base para vários livros (Fase 4, etapa 1: `volume`, `item.volume` obrigatório, `item.series`, `item.kind` 'figura',
 *   `item_alias`, `passage_ref`, `dating_ebw`). O app ainda não lê nada disso: com o IPIAO I sozinho, nenhuma coluna que ele
 *   lê muda de sentido (`coalesce(i.volume, p.volume)` continua certo);
 * - 8: as tabelas dos sítios (Parte 2C, bloco 2: `sitio_parte`, `sitio_grafia`, `sitio_par_sugerido`) e o redirecionamento
 *   de um sítio do livro para outro (a mescla). Num pacote 5–7 elas faltam e as consultas dão listas vazias: só a camada.
 * - 9: as subcoleções (decisões 79 e 80): `author_group.parent_id` e `numero`, e a tabela `author_group_passage` com os
 *   trechos da introdução de cada subcoleção. Num pacote 5–8, nenhuma subcoleção: o grupo, a introdução dele (um trecho)
 *   e o objeto ficam como antes (src/banco/consultas.ts, `temSubcolecoes`).
 * - 10: a camada do usuário do bloco 3: `glossary_entry.other_forms` (e `pt_number`, `he`, `ar` gravados), `hypothesis.level_auto`
 *   (o nível automático quando o usuário reviu o nível), `bib_ref.resolved_by` ('auto' | 'user' | NULL), `bib_entry.origin`
 *   'SKC' (a obra do usuário publicada) e `redirecionamento.tipo` 'obra'. Num pacote 5–9 as colunas faltam: as consultas dão
 *   null (src/banco/consultas.ts: `temNivelAutomatico` olha `level_auto`; as outras colunas vêm de `SELECT g.*`/`r.*`/`b.origin`
 *   e dão null quando faltam).
 * - 11: os livros digitalizados em parágrafos (etapa 4: o GGG e a tradução inglesa, o GGIG): a tabela `correcao_de_leitura`
 *   (as correções do texto lido, em code points do texto corrigido), e o que já cabia no 7–10 e agora tem linhas: o item
 *   `kind 'figura'`, os trechos `§N` com `passage_item 'mentions'`, `passage.aligned_passage` (o inglês → o alemão, noutro
 *   banco) e o achado «do texto» (`assertion.reason = 'do_texto'`, decisão 90.1). Num pacote 5–10 a tabela falta: nenhuma
 *   correção (src/banco/consultas.ts, `paragrafo`).
 * - 12: o livro em capítulos (a Nunn; Tarefa 22 da Nunn): a coluna `passage.heading_path` (os títulos vigentes onde o trecho
 *   começa; nos livros em parágrafos e em capítulos, com a sigla no nível 0, que as consultas tiram) e o que já cabia no 7–11
 *   e agora tem linhas: `item.series` (G, R, S, T, K), `item_alias` (`Tf. P,F`, `Gl. N`, `AI/Nr. N`) e a remissão a outro
 *   livro (`passage_ref.target_volume` = a sigla dele, `target_passage` = o id inteiro do trecho). Num pacote 5–11 a coluna
 *   falta: o caminho é null (src/banco/consultas.ts, `TrechoDaFonte.caminho`).
 * - 13: as categorias próprias da ficha (05/12/2026): `catalog_field.category` 9 (peso), 10 (estado de conservação) e 11
 *   (material), e a legenda em português da imagem (`image.credit_pt`, só a KAM). Num pacote 5–12 nada disso existe: a ficha
 *   fica como antes e a legenda, a impressa.
 * - 14: o pacote com mais de 31 bancos (01/01/2027: Negbi, Moorey e os excertos de Briffa, Darby, Kletter e de Hulster). As tabelas são as do 13;
 *   o número só impede que um app de antes, que abre no máximo 31 (scripts/sqlite-anexos.mjs), baixe um pacote que não abriria: ele
 *   fica com os livros que tem até se atualizar.
 */
export const SCHEMA_ESPERADO = 13
export const SCHEMAS_ACEITOS: readonly number[] = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
export const CAMINHO_DO_MANIFESTO = 'nucleo/manifest.json'
export const MSG_SCHEMA = 'Este pacote é de outra versão do banco; gere-o de novo com `app-export`.'

export interface ArquivoDoPacote {
  sha256: string
  bytes: number
  /**
   * Há ao lado uma cópia comprimida, `<caminho>.gz`, deste tamanho (24/12/2026): é ela que viaja. O `sha256` e o `bytes` são sempre
   * os do arquivo inteiro. Um app de antes não a conhece e baixa o inteiro, que continua no pacote.
   */
  gz?: { bytes: number }
}

export interface VolumeDaPublicacao {
  volume: string
  rotulo?: string
  ano?: number
}

export interface Publicacao {
  sigla: string
  volume?: string
  rotulo?: string
  /** Os volumes, na ordem da obra (pacotes do schema 7 em diante; o app os lê para nomear os livros). */
  volumes?: VolumeDaPublicacao[]
  /**
   * O tipo do livro ('catalogo' | 'paragrafos' | 'capitulos' | 'traducao'; pacotes da Tarefa 23 da Nunn em diante). O app o sabe
   * pelo banco aberto (`tipoDoLivro`).
   */
  tipo?: string
}

export interface Manifesto {
  schema: number
  gerado_em: string
  publicacoes: Publicacao[]
  /** Caminho relativo à raiz do pacote (ex.: "nucleo/comum.sqlite") → sha256 e tamanho. */
  arquivos: Record<string, ArquivoDoPacote>
}

/** De onde o pacote vem: o Dropbox no app, a pasta tests/fixtures/pacote nos testes. */
/** Para onde vão os pedaços de um arquivo que está sendo baixado. */
export interface Destino {
  /** Antes do primeiro pedaço de cada tentativa: joga fora o que veio na anterior. */
  recomecar(): Promise<void>
  receber(pedaco: Uint8Array): Promise<void>
}

export interface Fonte {
  /** Caminhos (relativos à raiz do pacote) de todos os arquivos sob o prefixo. */
  listar(prefixo?: string): Promise<string[]>
  baixar(caminho: string): Promise<ArrayBuffer>
  /**
   * Baixa um arquivo grande sem juntá-lo na memória: cada pedaço vai para `destino` assim que chega. Uma nova tentativa (a rede
   * caiu no meio) começa de novo, com `recomecar()`. Opcional: sem ela, vale o `baixar`.
   */
  baixarEmPedacos?(caminho: string, destino: Destino): Promise<void>
  /**
   * A identidade do arquivo sem baixá-lo (no Dropbox, o `content_hash`): muda quando o conteúdo muda. Opcional: sem ela,
   * quem pergunta «há livros novos?» baixa o manifesto inteiro, como antes. null se o arquivo não está lá.
   */
  identidade?(caminho: string): Promise<string | null>
}

/** O pacote é de outro schema: o app o recusa. */
export class ErroDeSchema extends Error {
  constructor() {
    super(MSG_SCHEMA)
    this.name = 'ErroDeSchema'
  }
}

/** O manifesto não tem o formato esperado. */
export class ErroDeManifesto extends Error {
  constructor() {
    super('O manifesto do pacote está incompleto ou ilegível.')
    this.name = 'ErroDeManifesto'
  }
}

/** O pacote tem o formato certo mas o conteúdo não fecha (caminho estranho, arquivo do banco faltando…). */
export class ErroDePacote extends Error {
  constructor(motivo: string) {
    super(`O pacote no Dropbox está com defeito (${motivo}).`)
    this.name = 'ErroDePacote'
  }
}

/** O sha256 do arquivo baixado não é o do manifesto: o arquivo é recusado. */
export class ErroDeIntegridade extends Error {
  readonly caminho: string
  constructor(caminho: string) {
    super(`O arquivo ${caminho} não passou na conferência (sha256).`)
    this.name = 'ErroDeIntegridade'
    this.caminho = caminho
  }
}

/** Sem rede (ou o Dropbox fora do ar): vale tentar de novo mais tarde. */
export class ErroDeRede extends Error {
  constructor(causa?: unknown) {
    super('Sem conexão com o Dropbox.', { cause: causa })
    this.name = 'ErroDeRede'
  }
}

/** Outra janela do app está sincronizando: esta não começa uma segunda (as duas se atropelariam). */
export class ErroDeSincronizacaoEmAndamento extends Error {
  constructor() {
    super('Já há uma sincronização em andamento em outra janela do app.')
    this.name = 'ErroDeSincronizacaoEmAndamento'
  }
}

/** Sem login ou login expirado: é preciso entrar de novo. Nenhum dado local é apagado. */
export class ErroDeLogin extends Error {
  constructor() {
    super('É preciso entrar no Dropbox de novo.')
    this.name = 'ErroDeLogin'
  }
}

const eObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Confere o schema (antes de tudo) e o formato. Serve também ao estado guardado no aparelho. */
export function validarManifesto(dados: unknown): Manifesto {
  if (!eObjeto(dados)) throw new ErroDeManifesto()
  if (typeof dados.schema !== 'number' || !SCHEMAS_ACEITOS.includes(dados.schema)) throw new ErroDeSchema()
  const { arquivos, publicacoes } = dados
  if (!eObjeto(arquivos) || !Array.isArray(publicacoes) || typeof dados.gerado_em !== 'string') throw new ErroDeManifesto()
  for (const a of Object.values(arquivos)) {
    if (!eObjeto(a) || typeof a.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256) || typeof a.bytes !== 'number') {
      throw new ErroDeManifesto()
    }
  }
  return dados as unknown as Manifesto
}

/**
 * Os caminhos que um pacote pode ter (src/pacote, iconodb/package.py): os arquivos do núcleo e, em
 * imagens/<SIGLA>/<item>/, screen-N, thumb-N e original-N. Nenhum segmento começa com ponto (nada de
 * "." nem ".."); o item pode ter ponto no meio (TESTE-I.A001).
 */
const SEGMENTO = '[A-Za-z0-9_-][A-Za-z0-9_.-]*'
export const CAMINHO_VALIDO = new RegExp(
  `^(nucleo/${SEGMENTO}|imagens/[A-Za-z0-9_-]+/${SEGMENTO}/(screen|thumb|original)-\\d+\\.(webp|png|jpe?g))$`,
)
const SIGLA_VALIDA = /^[A-Za-z0-9_]+$/

/**
 * Confere o conteúdo do manifesto ANTES de baixar e de trocar o pacote: caminhos conhecidos,
 * tamanhos inteiros não negativos, siglas válidas e sem repetição, e o banco inteiro presente
 * (comum.sqlite, um pub-<SIGLA>.sqlite por publicação, busca.sqlite e fold.json). Lança ErroDePacote.
 */
export function validarPacote(m: Manifesto): void {
  for (const [caminho, a] of Object.entries(m.arquivos)) {
    if (!CAMINHO_VALIDO.test(caminho)) throw new ErroDePacote(`caminho desconhecido: ${JSON.stringify(caminho.slice(0, 120))}`)
    if (!Number.isSafeInteger(a.bytes) || a.bytes < 0) throw new ErroDePacote(`tamanho inválido em ${caminho}`)
    if (a.gz !== undefined && !(Number.isSafeInteger(a.gz?.bytes) && a.gz.bytes > 0)) throw new ErroDePacote(`tamanho inválido em ${caminho}.gz`)
  }
  if (m.publicacoes.length === 0) throw new ErroDePacote('nenhuma publicação')
  const vistas = new Set<string>()
  for (const p of m.publicacoes) {
    const sigla = (p as { sigla?: unknown } | null)?.sigla
    if (typeof sigla !== 'string' || !SIGLA_VALIDA.test(sigla)) throw new ErroDePacote('sigla de publicação inválida')
    if (vistas.has(sigla.toLowerCase())) throw new ErroDePacote(`publicação repetida: ${sigla}`)
    vistas.add(sigla.toLowerCase())
    if (!m.arquivos[`nucleo/pub-${sigla}.sqlite`]) throw new ErroDePacote(`falta nucleo/pub-${sigla}.sqlite`)
  }
  for (const c of ['nucleo/comum.sqlite', 'nucleo/busca.sqlite', 'nucleo/fold.json']) {
    if (!m.arquivos[c]) throw new ErroDePacote(`falta ${c}`)
  }
  // O mesmo cálculo que o banco fará ao abrir: tudo o que ele anexa tem de estar aqui.
  const { publicacoes } = arquivosDoBanco(m)
  if (publicacoes.length !== m.publicacoes.length) throw new ErroDePacote('arquivos do banco incompletos')
}

/**
 * O conjunto de arquivos do pacote (caminho e sha256), sem o `gerado_em`. Dois manifestos com a mesma assinatura são o
 * mesmo pacote: é o que o download (baixar.ts) e a procura de livros novos (novidade.ts) comparam.
 */
export const assinatura = (m: Pick<Manifesto, 'arquivos'>): string =>
  Object.entries(m.arquivos)
    .map(([c, a]) => `${c}:${a.sha256}`)
    .sort()
    .join('\n')

export async function lerManifesto(fonte: Fonte): Promise<Manifesto> {
  const bytes = await fonte.baixar(CAMINHO_DO_MANIFESTO)
  let dados: unknown
  try {
    dados = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new ErroDeManifesto()
  }
  return validarManifesto(dados)
}

export async function sha256(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const resumo = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
  return Array.from(new Uint8Array(resumo), (b) => b.toString(16).padStart(2, '0')).join('')
}
