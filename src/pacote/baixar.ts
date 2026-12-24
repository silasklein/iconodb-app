/**
 * Baixa e guarda o pacote no aparelho.
 *
 * - Só baixa o que mudou de sha256 (e o que ainda falta, se a vez anterior foi interrompida).
 * - Confere o sha256 ANTES de gravar: arquivo que não confere é recusado e o anterior fica. Os grandes gravam-se à medida que
 *   chegam, com o sha256 feito no caminho; o que não confere é apagado antes de valer.
 * - Um arquivo só conta como pronto depois de gravado por inteiro E registrado em
 *   progresso.json. Interrompido (app fechado, iPhone suspenso), a próxima vez retoma.
 *   Os arquivos do núcleo entram no registro um a um; as miniaturas, em lotes (a cada
 *   LOTE_DO_REGISTRO arquivos ou INTERVALO_DO_REGISTRO_MS), porque o registro tem uma linha por
 *   arquivo (≈ 4 MB com a CSSL inteira) e regravá-lo a cada miniatura fazia a etapa durar horas.
 *   Interrompida, a retomada baixa de novo no máximo as miniaturas do último lote.
 * - O banco só é trocado com todos os arquivos conferidos: estado.json (o manifesto
 *   do conjunto completo) é escrito por último e é o ponto de troca. Os arquivos do
 *   núcleo ficam em blobs/<sha256>, então o novo nunca pisa no antigo e não é preciso
 *   renomear nada (FileSystemHandle.move() não é confiável no Safari).
 * - Baixados de início: tudo em nucleo/ e as miniaturas (thumb-*), na etapa «Miniaturas». As imagens de
 *   tela (screen-*) vêm ao abrir, por urlImagem (imagens.ts).
 */
import { armazemPadrao, type Armazem } from './armazem'
import { cacheImagensPadrao, esquecerUrl, tipoDaImagem, type CacheImagens } from './imagens'
import {
  ARQUIVO_PERSISTENCIA,
  ARQUIVO_PROGRESSO,
  caminhoDaMarcaNoPool,
  caminhoDoBlob,
  ehDoNucleo,
  ehMiniatura,
  gravarEstado,
  gravarJson,
  gravarOrigem,
  lerEstado,
  lerJson,
  lerPersistencia,
  PASTA_BLOBS,
  temNoAparelho,
} from './local'
import { descomprimindo, sabeDescomprimir } from './descomprimir'
import {
  assinatura,
  CAMINHO_DO_MANIFESTO,
  ErroDeIntegridade,
  ErroDeSincronizacaoEmAndamento,
  lerManifesto,
  sha256,
  validarPacote,
  type ArquivoDoPacote,
  type Destino,
  type Fonte,
  type Manifesto,
} from './manifesto'

/** Nome da trava entre janelas (Web Locks): só uma sincronização por vez. */
export const TRAVA_DE_SINCRONIZACAO = 'iconodb-sync'

export { lerArquivoDoPacote, lerEstado, lerPersistencia } from './local'
export { sha256 } from './manifesto'

export type Etapa = 'Banco de dados' | 'Miniaturas'
/** `feito` e `total` em bytes. */
export type AoProgredir = (etapa: Etapa, feito: number, total: number) => void

export interface OpcoesDeSincronizacao {
  armazem?: Armazem
  cache?: CacheImagens
  /** Downloads ao mesmo tempo (padrão 4). */
  concorrencia?: number
  /**
   * Downloads de miniaturas ao mesmo tempo. Padrão: CONCORRENCIA_MINIATURAS, ou `concorrencia` quando ela é dada.
   * São dezenas de milhares de arquivos pequenos: o tempo de cada pedido ao Dropbox pesa mais que o tamanho.
   */
  concorrenciaMiniaturas?: number
  /** A partir de quantos bytes um arquivo do núcleo vai aos pedaços (padrão: BAIXAR_AOS_PEDACOS_DESDE). */
  aosPedacosDesde?: number
  /**
   * A cópia comprimida que não confere para a atualização, em vez de baixar o banco inteiro no lugar dela: numa entrega no meio do
   * caminho o inteiro também não conferiria, e são mais de cem MB (esperarEntrega.ts).
   */
  semReserva?: boolean
}

/** Miniaturas baixadas ao mesmo tempo (o Dropbox pede pausa com 429, que tentativas.ts respeita). */
export const CONCORRENCIA_MINIATURAS = 8
/** O registro de progresso das miniaturas é gravado a cada tantos arquivos… */
export const LOTE_DO_REGISTRO = 200
/** …ou a cada tantos milissegundos, o que vier primeiro. */
export const INTERVALO_DO_REGISTRO_MS = 2000
/**
 * A partir deste tamanho, um arquivo do núcleo vai da rede para o aparelho aos pedaços, sem se juntar na memória. O iPhone recusou
 * o banco da CSSL (140 MB) inteiro (24/12/2026).
 */
export const BAIXAR_AOS_PEDACOS_DESDE = 4 * 1024 * 1024
/** Conferências do que já está no aparelho ao mesmo tempo (antes de baixar). */
const CONCORRENCIA_DA_CONFERENCIA = 16

type Entrada = [caminho: string, arquivo: ArquivoDoPacote]

/** Caminho → sha256 do que já está no aparelho, conferido e gravado. Gravado aos poucos, sem repetir gravações. */
class Registro {
  private versao = 0
  private gravada = 0
  private cadeia: Promise<void> = Promise.resolve()
  /** Arquivos marcados desde a última gravação pedida, e quando ela foi pedida. */
  private naoGravados = 0
  private ultimaGravacao = Date.now()

  private constructor(
    private readonly armazem: Armazem,
    readonly dados: Record<string, string>,
    /** Antes de o registro dizer que um arquivo está pronto: grava as imagens que ainda estão na memória. */
    private readonly antesDeGravar: () => Promise<void>,
  ) {}

  static async abrir(armazem: Armazem, antesDeGravar: () => Promise<void>): Promise<Registro> {
    const dados = await lerJson<Record<string, string>>(armazem, ARQUIVO_PROGRESSO)
    return new Registro(armazem, dados && typeof dados === 'object' ? dados : {}, antesDeGravar)
  }

  /**
   * Com `imediato`, resolve quando um progresso.json que inclui este arquivo foi gravado. Sem ele, o arquivo
   * entra na próxima gravação do lote (a cada LOTE_DO_REGISTRO arquivos ou INTERVALO_DO_REGISTRO_MS), e esvaziar()
   * grava o que faltar.
   */
  marcar(caminho: string, sha: string, imediato = true): Promise<void> {
    this.dados[caminho] = sha
    this.naoGravados++
    if (imediato || this.naoGravados >= LOTE_DO_REGISTRO || Date.now() - this.ultimaGravacao >= INTERVALO_DO_REGISTRO_MS) {
      return this.salvar()
    }
    return Promise.resolve()
  }

  /** Deixa só os caminhos de `manter`, cada um com o sha256 do conjunto novo. */
  alinhar(manter: Record<string, string>): Promise<void> {
    for (const c of Object.keys(this.dados)) if (!(c in manter)) delete this.dados[c]
    Object.assign(this.dados, manter)
    return this.salvar()
  }

  /** Grava o que ainda não foi gravado e espera as gravações em curso. */
  esvaziar(): Promise<void> {
    return this.naoGravados > 0 ? this.salvar() : this.cadeia
  }

  private salvar(): Promise<void> {
    this.naoGravados = 0
    this.ultimaGravacao = Date.now()
    const minha = ++this.versao
    this.cadeia = this.cadeia.then(async () => {
      if (this.gravada >= minha) return // uma gravação posterior já levou este arquivo
      const v = this.versao
      // o retrato de agora: o que se marcar durante a gravação das imagens fica para a vez seguinte
      const retrato = { ...this.dados }
      await this.antesDeGravar()
      await gravarJson(this.armazem, ARQUIVO_PROGRESSO, retrato)
      this.gravada = v
    })
    return this.cadeia
  }
}

/** O arquivo em que o download falhou (a tela o mostra no detalhe do erro). */
const ondeFalhou = new WeakMap<object, string>()
export const arquivoDoErro = (erro: unknown): string | null => (typeof erro === 'object' && erro !== null ? (ondeFalhou.get(erro) ?? null) : null)

async function emParalelo<T>(itens: T[], quantos: number, fazer: (item: T) => Promise<void>): Promise<void> {
  let proximo = 0
  let falhou = false
  let erro: unknown
  const trabalhador = async () => {
    while (!falhou) {
      const item = itens[proximo++]
      if (item === undefined) return
      try {
        await fazer(item)
      } catch (e) {
        if (!falhou) {
          falhou = true
          erro = e
        }
        return
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(quantos, 1), itens.length) }, trabalhador))
  if (falhou) throw erro
}

/** `fazer` sobre cada item, `quantos` ao mesmo tempo; os resultados na ordem dos itens. */
async function mapaEmParalelo<T, R>(itens: T[], quantos: number, fazer: (item: T) => Promise<R>): Promise<R[]> {
  const resultados = new Array<R>(itens.length)
  let proximo = 0
  const trabalhador = async () => {
    for (let i = proximo++; i < itens.length; i = proximo++) resultados[i] = await fazer(itens[i] as T)
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(quantos, 1), itens.length) }, trabalhador))
  return resultados
}

async function pedirPersistencia(armazem: Armazem): Promise<void> {
  if (await lerPersistencia(armazem)) return
  await gravarJson(armazem, ARQUIVO_PERSISTENCIA, { concedido: await persistir(), em: Date.now() })
}

/** navigator.storage.persist(), sem lançar. */
async function persistir(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) === true
  } catch {
    return false
  }
}

/** De quanto em quanto tempo pedir de novo, depois de uma recusa (o Chrome concede depois de uso frequente). */
export const PEDIR_PERSISTENCIA_DE_NOVO_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Na abertura do app (auditoria de 04/12/2026, S1): o primeiro pedido é o do primeiro download; se o navegador recusou,
 * pede de novo de semana em semana, porque sem armazenamento persistente o navegador pode apagar o pacote e, pior, as
 * notas ainda não enviadas. Já concedido (ou o navegador diz que já é persistente): só registra. Nunca lança.
 */
export async function pedirPersistenciaDeNovo(armazem: Armazem = armazemPadrao(), agora: number = Date.now()): Promise<void> {
  try {
    const p = await lerPersistencia(armazem)
    if (!p || p.concedido) return
    if ((await navigator.storage?.persisted?.().catch(() => false)) === true) {
      await gravarJson(armazem, ARQUIVO_PERSISTENCIA, { concedido: true, em: agora })
      return
    }
    if (p.em !== undefined && agora - p.em < PEDIR_PERSISTENCIA_DE_NOVO_MS) return
    await gravarJson(armazem, ARQUIVO_PERSISTENCIA, { concedido: await persistir(), em: agora })
  } catch {
    // sem armazém ou sem API: nada a fazer
  }
}

/** Depois da troca: tira do aparelho o que deixou de valer. Falhar aqui não desfaz a troca. */
async function limpar(armazem: Armazem, cache: CacheImagens, antes: Manifesto | null, novo: Manifesto, registro: Registro) {
  const blobsVivos = new Set(
    Object.entries(novo.arquivos)
      .filter(([c]) => ehDoNucleo(c))
      .flatMap(([, a]) => [caminhoDoBlob(a.sha256), caminhoDaMarcaNoPool(a.sha256)]),
  )
  for (const blob of await armazem.listar(PASTA_BLOBS)) if (!blobsVivos.has(blob)) await armazem.remover(blob)

  for (const [c, a] of Object.entries(antes?.arquivos ?? {})) {
    if (ehDoNucleo(c)) continue
    const atual = novo.arquivos[c]
    // Miniatura que mudou já foi baixada de novo; a imagem de tela que mudou volta pela rede, ao abrir.
    if (!atual || (atual.sha256 !== a.sha256 && !ehMiniatura(c))) {
      await cache.remover(c)
      esquecerUrl(c)
    }
  }
  await registro.alinhar(
    Object.fromEntries(
      Object.entries(novo.arquivos)
        .filter(([c]) => ehDoNucleo(c) || ehMiniatura(c))
        .map(([c, a]) => [c, a.sha256]),
    ),
  )
}

/**
 * Deixa o aparelho com o pacote da Fonte. Só uma sincronização por vez entre as janelas
 * do app (Web Locks): se outra janela está sincronizando, lança ErroDeSincronizacaoEmAndamento
 * sem tocar em nada, porque a limpeza de uma apagaria os arquivos novos da outra.
 * Sem Web Locks no navegador, não há trava.
 */
export async function sincronizarPacote(
  fonte: Fonte,
  aoProgredir: AoProgredir,
  opcoes: OpcoesDeSincronizacao = {},
): Promise<'atualizado' | 'igual'> {
  const travas = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (typeof travas?.request !== 'function') return sincronizar(fonte, aoProgredir, opcoes)
  return travas.request(TRAVA_DE_SINCRONIZACAO, { ifAvailable: true }, async (trava) => {
    if (!trava) throw new ErroDeSincronizacaoEmAndamento()
    return sincronizar(fonte, aoProgredir, opcoes)
  })
}

/**
 * A sincronização em si, já com a trava. "igual" quando não havia nada a baixar nem a trocar.
 * Lança ErroDeSchema, ErroDeIntegridade ou o erro da Fonte (rede, login); em todos os casos
 * o que já estava no aparelho continua como estava.
 */
async function sincronizar(
  fonte: Fonte,
  aoProgredir: AoProgredir,
  opcoes: OpcoesDeSincronizacao,
): Promise<'atualizado' | 'igual'> {
  const armazem = opcoes.armazem ?? armazemPadrao()
  const cache = opcoes.cache ?? cacheImagensPadrao()
  const concorrencia = opcoes.concorrencia ?? 4
  const aosPedacosDesde = opcoes.aosPedacosDesde ?? BAIXAR_AOS_PEDACOS_DESDE
  const concorrenciaMiniaturas = opcoes.concorrenciaMiniaturas ?? opcoes.concorrencia ?? CONCORRENCIA_MINIATURAS

  // A identidade do manifesto ANTES de baixá-lo: se ele mudar no meio, a identidade gravada é a velha, e a próxima abertura
  // vê a diferença e confere de novo (nunca o contrário). Sem identidade (Fonte de teste, erro): nada se grava.
  const idDoManifesto = fonte.identidade ? await fonte.identidade(CAMINHO_DO_MANIFESTO).catch(() => null) : null
  const novo = await lerManifesto(fonte)
  // Um pacote com defeito não baixa nada nem troca o que já está no aparelho.
  validarPacote(novo)
  const estado = await lerEstado(armazem)
  const registro = await Registro.abrir(armazem, async () => cache.esvaziar?.())

  // Conteúdos que já estão inteiros no aparelho: não se regravam por cima.
  const completos = new Set([...Object.values(registro.dados), ...Object.values(estado?.arquivos ?? {}).map((a) => a.sha256)])
  const jaTem = (c: string, a: ArquivoDoPacote) => registro.dados[c] === a.sha256 || estado?.arquivos[c]?.sha256 === a.sha256

  const entradas = Object.entries(novo.arquivos)
  let baixouAlgo = false

  /** Este arquivo vem comprimido? (A cópia `.gz` do pacote, num navegador que sabe desfazê-la, para um aparelho que grava aos pedaços.) */
  const comprimidos = new Set(sabeDescomprimir() && fonte.baixarEmPedacos && armazem.escritor ? entradas.filter(([c, a]) => ehDoNucleo(c) && a.gz).map(([c]) => c) : [])
  /** Quantos bytes deste arquivo passam pela rede: é o que a barra conta. */
  const peso = (c: string, a: ArquivoDoPacote) => (comprimidos.has(c) ? a.gz!.bytes : a.bytes)

  /** Da rede para o blob, aos pedaços; só fica no aparelho se o sha256 confere. `aoReceber`: quantos bytes já vieram deste arquivo. */
  async function aosPedacos(c: string, a: ArquivoDoPacote, aoReceber: (bytes: number) => void): Promise<void> {
    const escritor = await armazem.escritor!(caminhoDoBlob(a.sha256))
    const gravar: Destino = { recomecar: () => escritor.recomecar(), receber: (pedaco) => escritor.escrever(pedaco) }
    const gzip = comprimidos.has(c) ? descomprimindo(gravar) : null
    const destino = gzip ?? gravar
    try {
      let recebidos = 0
      await fonte.baixarEmPedacos!(gzip ? `${c}.gz` : c, {
        async recomecar() {
          recebidos = 0
          aoReceber(0)
          await destino.recomecar()
        },
        async receber(pedaco) {
          const n = pedaco.byteLength // antes de entregar: depois, o pedaço já não é daqui
          await destino.receber(pedaco)
          recebidos += n
          aoReceber(recebidos)
        },
      })
      await gzip?.terminar()
      if ((await escritor.fechar()) !== a.sha256) throw new ErroDeIntegridade(c)
    } catch (erro) {
      await gzip?.largar()
      await escritor.descartar()
      throw erro
    }
  }

  /** O comprimido; se ele não serve (falta no Dropbox, ou está estragado), o inteiro. A falta de rede ou de espaço sobe. */
  async function aosPedacosComReserva(c: string, a: ArquivoDoPacote, aoReceber: (bytes: number) => void): Promise<void> {
    try {
      await aosPedacos(c, a, aoReceber)
    } catch (erro) {
      const oComprimidoNaoServe = (erro instanceof ErroDeIntegridade && !opcoes.semReserva) || erro instanceof TypeError || (erro instanceof Error && erro.name === 'ErroDePacoteAusente')
      if (!comprimidos.has(c) || !oComprimidoNaoServe) throw erro
      aoReceber(0)
      comprimidos.delete(c)
      await aosPedacos(c, a, (n) => aoReceber(Math.round((n / a.bytes) * a.gz!.bytes)))
    }
  }

  async function etapa(
    nome: Etapa,
    lista: Entrada[],
    quantos: number,
    gravarEm: (c: string, a: ArquivoDoPacote, bytes: Uint8Array) => Promise<void>,
  ) {
    const total = lista.reduce((s, [c, a]) => s + peso(c, a), 0)
    // O núcleo precisa do blob no disco; a miniatura, da cópia no cache (o sistema pode ter esvaziado o cache).
    // Conferidos vários ao mesmo tempo: com dezenas de milhares de miniaturas, um a um levava minutos.
    const prontos = await mapaEmParalelo(lista, CONCORRENCIA_DA_CONFERENCIA, async ([c, a]) =>
      jaTem(c, a) && (ehDoNucleo(c) ? await temNoAparelho(armazem, a.sha256) : await cache.tem(c)),
    )
    const pendentes: Entrada[] = []
    let feito = 0
    lista.forEach((e, i) => {
      if (prontos[i]) feito += peso(...e)
      else pendentes.push(e)
    })
    aoProgredir(nome, feito, total)
    const baixarUm = async ([c, a]: Entrada) => {
      const pesa = peso(c, a) // antes de baixar: a barra conta sempre o mesmo por este arquivo
      if (comprimidos.has(c) || (ehDoNucleo(c) && a.bytes >= aosPedacosDesde && fonte.baixarEmPedacos && armazem.escritor)) {
        // Um conteúdo que já está inteiro no aparelho com outro nome não se regrava por cima (nem se baixa).
        if (!completos.has(a.sha256) || !(await temNoAparelho(armazem, a.sha256))) {
          let deste = 0
          await aosPedacosComReserva(c, a, (n) => {
            feito += n - deste
            deste = n
            aoProgredir(nome, feito, total)
          })
          feito -= deste
          completos.add(a.sha256)
        }
        await registro.marcar(c, a.sha256)
        baixouAlgo = true
        feito += pesa
        aoProgredir(nome, feito, total)
        return
      }
      const bytes = new Uint8Array(await fonte.baixar(c))
      if ((await sha256(bytes)) !== a.sha256) throw new ErroDeIntegridade(c)
      await gravarEm(c, a, bytes)
      // O núcleo entra no registro na hora; as miniaturas, em lotes (veja o cabeçalho).
      await registro.marcar(c, a.sha256, ehDoNucleo(c))
      baixouAlgo = true
      feito += pesa
      aoProgredir(nome, feito, total)
    }
    await emParalelo(pendentes, quantos, (e) =>
      baixarUm(e).catch((erro: unknown) => {
        if (typeof erro === 'object' && erro !== null) ondeFalhou.set(erro, e[0])
        throw erro
      }),
    )
  }

  try {
    await etapa('Banco de dados', entradas.filter(([c]) => ehDoNucleo(c)), concorrencia, async (_c, a, bytes) => {
      const blob = caminhoDoBlob(a.sha256)
      if (completos.has(a.sha256) && (await temNoAparelho(armazem, a.sha256))) return
      await armazem.gravar(blob, bytes)
      completos.add(a.sha256)
    })
    await etapa('Miniaturas', entradas.filter(([c]) => ehMiniatura(c)), concorrenciaMiniaturas, (c, _a, bytes) =>
      cache.guardar(c, bytes, tipoDaImagem(c)),
    )
  } finally {
    // Também numa falha: o que já foi conferido fica registrado para a retomada.
    await registro.esvaziar().catch(() => undefined)
  }

  // Todos conferidos: a troca é este arquivo, escrito por último.
  const mudou = baixouAlgo || estado === null || assinatura(estado) !== assinatura(novo)
  await gravarEstado(armazem, novo)
  await gravarOrigem(armazem, idDoManifesto)
  await limpar(armazem, cache, estado, novo, registro).catch(() => undefined)
  if (mudou) await cache.consolidar?.().catch(() => undefined)
  await pedirPersistencia(armazem)
  return mudou ? 'atualizado' : 'igual'
}
