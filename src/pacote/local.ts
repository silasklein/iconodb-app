/**
 * O que está guardado no aparelho (lado da leitura). É por aqui que o resto do
 * app (o worker do banco, as telas) chega ao pacote, nunca pelos arquivos soltos.
 *
 * Layout em `pacote/` (via Armazem):
 * - blobs/<sha256>   arquivos do núcleo, nomeados pelo conteúdo. Um arquivo novo
 *                    nunca substitui o antigo: os dois convivem até a troca.
 * - estado.json      o manifesto do último conjunto COMPLETO e conferido. É o
 *                    ponto de troca: só ele diz qual blob é qual arquivo.
 * - progresso.json   caminho → sha256 do que já foi baixado, conferido e gravado.
 * - persistencia.json, preferencias.json
 */
import { armazemPadrao, type Armazem } from './armazem'
import { validarManifesto, type Manifesto } from './manifesto'

export const ARQUIVO_ESTADO = 'estado.json'
/** Cópia completa do estado, gravada antes do estado.json (que, no worker, não é atômico). */
export const ARQUIVO_ESTADO_TMP = 'estado.tmp'
export const ARQUIVO_PROGRESSO = 'progresso.json'
export const ARQUIVO_PERSISTENCIA = 'persistencia.json'
export const ARQUIVO_PREFERENCIAS = 'preferencias.json'
/**
 * A identidade (no Dropbox, o `content_hash`) do manifesto que virou o estado.json, gravada no fim de cada download
 * completo; e a última resposta de «há livros novos?» para um manifesto do Dropbox que o aparelho ainda não tem. Com
 * elas, a abertura do app pergunta ao Dropbox só a identidade do manifesto (um pedido pequeno) e não baixa os ~10 MB dele.
 */
export const ARQUIVO_ORIGEM = 'origem.json'
export const ARQUIVO_NOVIDADE = 'novidade.json'
export const PASTA_BLOBS = 'blobs'

export const caminhoDoBlob = (sha256: string) => `${PASTA_BLOBS}/${sha256}`
/**
 * A marca de um banco que está inteiro no pool do OPFS (auditoria de 04/12/2026, T1): o blob dele sai do aparelho (−163 MB)
 * e fica esta marca vazia, para o download saber que não precisa baixá-lo de novo.
 */
export const caminhoDaMarcaNoPool = (sha256: string) => `${PASTA_BLOBS}/${sha256}.no-pool`

/** O blob do banco já está no pool: grava a marca e depois tira o blob. Sem o blob (já tirado), nada a fazer. */
export async function liberarBlob(armazem: Armazem, sha256: string): Promise<void> {
  const blob = caminhoDoBlob(sha256)
  if (!(await armazem.existe(blob))) return
  await armazem.gravar(caminhoDaMarcaNoPool(sha256), new Uint8Array())
  await armazem.remover(blob)
}

/** O conteúdo está no aparelho: o blob, ou a marca de que ele está no pool do banco. */
export async function temNoAparelho(armazem: Armazem, sha256: string): Promise<boolean> {
  return (await armazem.existe(caminhoDoBlob(sha256))) || (await armazem.existe(caminhoDaMarcaNoPool(sha256)))
}

/**
 * O pool perdeu um banco cujo blob já tinha saído (raro: o navegador apagou parte do OPFS). Esquece a marca e o estado do
 * pacote: o app volta a «Preparar o banco», e o download baixa só o que falta (o resto está no registro e nas marcas).
 */
export async function esquecerBancoPerdido(armazem: Armazem, sha256: string): Promise<void> {
  await armazem.remover(caminhoDaMarcaNoPool(sha256)).catch(() => undefined)
  await armazem.remover(ARQUIVO_ORIGEM).catch(() => undefined)
  await armazem.remover(ARQUIVO_NOVIDADE).catch(() => undefined)
  await armazem.remover(ARQUIVO_ESTADO_TMP).catch(() => undefined)
  await armazem.remover(ARQUIVO_ESTADO)
  guardados.delete(armazem)
}

export const ehDoNucleo = (caminho: string) => caminho.startsWith('nucleo/')
export const ehMiniatura = (caminho: string) => caminho.startsWith('imagens/') && /\/thumb-[^/]+$/.test(caminho)

export async function lerJson<T>(armazem: Armazem, caminho: string): Promise<T | null> {
  const bytes = await armazem.ler(caminho)
  if (!bytes) return null
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T
  } catch {
    return null
  }
}

export function gravarJson(armazem: Armazem, caminho: string, dados: unknown): Promise<void> {
  return armazem.gravar(caminho, new TextEncoder().encode(JSON.stringify(dados)))
}

async function estadoDe(armazem: Armazem, caminho: string): Promise<Manifesto | null> {
  const dados = await lerJson<unknown>(armazem, caminho)
  if (dados === null) return null
  try {
    return validarManifesto(dados)
  } catch {
    return null
  }
}

/**
 * O manifesto do último conjunto completo; null se ainda não houve sincronização completa.
 * Se o estado.json está ilegível (gravação cortada), vale a cópia estado.tmp, que era gravada antes.
 */
export async function lerEstado(armazem: Armazem = armazemPadrao()): Promise<Manifesto | null> {
  return (await estadoGuardado(armazem)) ?? (await estadoDe(armazem, ARQUIVO_ESTADO_TMP))
}

/**
 * O estado.json lido e validado fica na memória enquanto o arquivo for o mesmo (tamanho e data de gravação): com a CSSL
 * inteira ele tem ~10 MB, e a abertura, o banco e cada imagem ainda não guardada o liam de novo (auditoria de 04/12/2026).
 * Cada contexto (a página, o worker do banco) tem a sua cópia; quem grava noutro contexto muda a data, e a cópia cai.
 * Sem `arquivo()` no armazém (a memória dos testes), lê sempre. O manifesto devolvido é só para leitura.
 */
const guardados = new WeakMap<Armazem, { chave: string; manifesto: Manifesto }>()

async function estadoGuardado(armazem: Armazem): Promise<Manifesto | null> {
  const arquivo = armazem.arquivo ? await armazem.arquivo(ARQUIVO_ESTADO).catch(() => null) : undefined
  if (arquivo === undefined) return estadoDe(armazem, ARQUIVO_ESTADO)
  if (arquivo === null) {
    guardados.delete(armazem)
    return null
  }
  const chave = `${arquivo.size}:${(arquivo as File).lastModified ?? ''}`
  const g = guardados.get(armazem)
  if (g && g.chave === chave) return g.manifesto
  let manifesto: Manifesto | null
  try {
    manifesto = validarManifesto(JSON.parse(await arquivo.text()))
  } catch {
    manifesto = null
  }
  if (manifesto) guardados.set(armazem, { chave, manifesto })
  else guardados.delete(armazem)
  return manifesto
}

/** Grava o estado: primeiro a cópia, depois o estado.json (o ponto de troca). */
export async function gravarEstado(armazem: Armazem, manifesto: Manifesto): Promise<void> {
  guardados.delete(armazem)
  await gravarJson(armazem, ARQUIVO_ESTADO_TMP, manifesto)
  await gravarJson(armazem, ARQUIVO_ESTADO, manifesto)
  guardados.delete(armazem)
  // Gravado por inteiro: a cópia (~10 MB com a CSSL) já não é preciso (auditoria de 04/12/2026, T4). Se ficar (falha aqui),
  // não faz mal: só é lida quando o estado.json está ilegível.
  await armazem.remover(ARQUIVO_ESTADO_TMP).catch(() => undefined)
}

/**
 * Os bytes de um arquivo do núcleo (ex.: "nucleo/comum.sqlite") na versão do
 * último conjunto completo. null sem estado (o banco não abre pela metade) ou se o
 * blob falta ou tem tamanho diferente do manifesto. Se isso acontece, o estado é lido
 * de novo uma vez: outra janela pode ter trocado o conjunto entre as duas leituras.
 */
export async function lerArquivoDoPacote(caminho: string, armazem: Armazem = armazemPadrao()): Promise<Uint8Array | null> {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const entrada = (await lerEstado(armazem))?.arquivos[caminho]
    if (!entrada) return null
    const bytes = await armazem.ler(caminhoDoBlob(entrada.sha256))
    if (bytes && bytes.byteLength === entrada.bytes) return bytes
  }
  return null
}

export interface Persistencia {
  concedido: boolean
  /** Quando foi pedido (ms desde 1970). Ausente nos registros de antes de 04/12/2026. */
  em?: number
}

export function lerPersistencia(armazem: Armazem = armazemPadrao()): Promise<Persistencia | null> {
  return lerJson<Persistencia>(armazem, ARQUIVO_PERSISTENCIA)
}

export interface Preferencias {
  /** "Imagens em alta resolução offline" (decisão 17). Só guardada na 2A; os originais ficam para a 2B. */
  altaResolucaoOffline: boolean
}

export async function lerPreferencias(armazem: Armazem = armazemPadrao()): Promise<Preferencias> {
  const p = await lerJson<Partial<Preferencias>>(armazem, ARQUIVO_PREFERENCIAS)
  return { altaResolucaoOffline: p?.altaResolucaoOffline === true }
}

export function gravarPreferencias(preferencias: Preferencias, armazem: Armazem = armazemPadrao()): Promise<void> {
  return gravarJson(armazem, ARQUIVO_PREFERENCIAS, preferencias)
}

/** A identidade do manifesto que está no aparelho (ARQUIVO_ORIGEM), ou null. */
export async function lerOrigem(armazem: Armazem = armazemPadrao()): Promise<string | null> {
  const o = await lerJson<{ manifesto?: unknown }>(armazem, ARQUIVO_ORIGEM)
  return typeof o?.manifesto === 'string' && o.manifesto !== '' ? o.manifesto : null
}

/**
 * Depois de um download completo: grava a identidade do manifesto que virou o estado.json (sem ela, apaga a anterior,
 * que já não vale) e esquece a resposta guardada de «há livros novos?», que era sobre o pacote de antes.
 */
export async function gravarOrigem(armazem: Armazem, id: string | null): Promise<void> {
  await armazem.remover(ARQUIVO_NOVIDADE).catch(() => undefined)
  if (id) await gravarJson(armazem, ARQUIVO_ORIGEM, { manifesto: id })
  else await armazem.remover(ARQUIVO_ORIGEM).catch(() => undefined)
}

