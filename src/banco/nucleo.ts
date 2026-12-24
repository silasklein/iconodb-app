/**
 * O banco: abre os arquivos do último pacote completo num só sqlite-wasm.
 *
 * comum.sqlite é o esquema `main`; cada pub-<SIGLA>.sqlite é anexado como
 * `pub_<SIGLA>` (siglas vindas do manifesto) e busca.sqlite como `busca`.
 *
 * Dois modos:
 * - **opfs-sahpool** (navegador, no worker): os arquivos são importados no pool do
 *   OPFS (`importDb`) e só são importados de novo quando o sha256 do estado muda.
 *   O sha importado fica num marcador ao lado do pool. Não precisa de COOP/COEP.
 * - **memória** (Node nos testes, e o navegador quando o pool está ocupado por outra
 *   janela): os bytes são desserializados direto (`sqlite3_deserialize`).
 *
 * Por padrão tudo é só leitura: as telas nunca escrevem SQL, e o banco recusa escrita.
 */
import sqlite3InitModule, { type BindingSpec, type Database, type SAHPoolUtil, type Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import type { Armazem } from '../pacote/armazem'
import { caminhoDaMarcaNoPool, caminhoDoBlob, esquecerBancoPerdido, lerEstado, liberarBlob } from '../pacote/local'
import type { Manifesto } from '../pacote/manifesto'
import { normalizarLingua } from './linguas'
import { arquivosDoBanco, LIVRO_EM_CAPITULOS, ordenarPorTipoDeLivro, type ArquivoDoBanco, type TipoDoLivro } from './arquivos'
import { ErroBancoEmOutraJanela, ErroSemPacote, type EstadoBanco, type Instrucao, type Linha, type Motor, type Parametros, type PublicacaoAberta } from './protocolo'

export { arquivosDoBanco, ESQUEMA_DA_BUSCA, esquemaDaPublicacao, type ArquivoDoBanco } from './arquivos'

/**
 * O que importar no pool e o que tirar dele. Importa o arquivo cujo sha marcado
 * difere do estado ou que sumiu do pool; remove o que está no pool e não é do pacote.
 */
export function planoDeImportacao(
  arquivos: readonly { nome: string; sha256: string }[],
  importados: Readonly<Record<string, string>>,
  noPool: readonly string[],
): { importar: string[]; remover: string[] } {
  const nomes = new Set(arquivos.map((a) => a.nome))
  return {
    importar: arquivos.filter((a) => importados[a.nome] !== a.sha256 || !noPool.includes(a.nome)).map((a) => a.nome),
    remover: noPool.filter((n) => !nomes.has(n)),
  }
}

/** Onde fica o sha de cada arquivo já importado no pool (nome no pool → sha256). */
export interface Marcador {
  ler(): Promise<Record<string, string>>
  gravar(dados: Record<string, string>): Promise<void>
}

export interface PoolDoBanco {
  util: SAHPoolUtil
  marcador: Marcador
}

export interface OpcoesDoBanco {
  armazem: Armazem
  /** Instala o pool do OPFS (só no worker). Sem ele, ou se ele falhar, o banco abre em memória. */
  pool?: (sqlite3: Sqlite3Static) => Promise<PoolDoBanco>
  /** Só nos testes: permite escrever (o padrão é só leitura). */
  escrita?: boolean
}

let modulo: Promise<Sqlite3Static> | null = null
function carregarSqlite(): Promise<Sqlite3Static> {
  if (!modulo) {
    const carregando = sqlite3InitModule()
    modulo = carregando
    // Se o wasm não carregou (sem rede, por exemplo), a próxima abertura tenta de novo.
    carregando.catch(() => {
      if (modulo === carregando) modulo = null
    })
  }
  return modulo
}

/** Os bytes do arquivo na versão do manifesto dado (blob por sha256), ou null se ele já não está lá. */
async function lerArquivo(armazem: Armazem, arquivo: ArquivoDoBanco): Promise<Uint8Array | null> {
  const bytes = await armazem.ler(caminhoDoBlob(arquivo.sha256))
  if (!bytes || bytes.byteLength !== arquivo.bytes) return null
  // O wasm só aceita Uint8Array "puro" (não Buffer do Node nem de outro realm).
  return bytes.constructor === Uint8Array ? bytes : new Uint8Array(bytes)
}

const PEDACO_DA_IMPORTACAO = 4 * 1024 * 1024

/**
 * O mesmo, aos pedaços (24/12/2026): um banco de 140 MB vai do blob para o pool sem passar inteiro pela memória. Sem `arquivo()` no
 * armazém, inteiro.
 */
async function pedacosDoArquivo(armazem: Armazem, arquivo: ArquivoDoBanco): Promise<Uint8Array | (() => Promise<Uint8Array | undefined>) | null> {
  if (!armazem.arquivo) return lerArquivo(armazem, arquivo)
  const blob = await armazem.arquivo(caminhoDoBlob(arquivo.sha256))
  if (!blob || blob.size !== arquivo.bytes) return null
  let em = 0
  return async () => {
    if (em >= blob.size) return undefined
    const pedaco = new Uint8Array(await blob.slice(em, em + PEDACO_DA_IMPORTACAO).arrayBuffer())
    em += PEDACO_DA_IMPORTACAO
    return pedaco
  }
}

const ESQUEMA_DO_USUARIO = `
  CREATE TABLE doc (
    rowid INTEGER PRIMARY KEY,
    chave TEXT NOT NULL UNIQUE,
    tipo TEXT NOT NULL,
    ref TEXT NOT NULL,
    publicacao TEXT,
    objeto TEXT,
    objetos TEXT,
    rotulo TEXT NOT NULL,
    escopo TEXT,
    skc INTEGER NOT NULL DEFAULT 1
  );
  CREATE VIRTUAL TABLE fts USING fts5(texto, tokenize='unicode61 remove_diacritics 2');
`

/**
 * O tipo do livro aberto (`ordenarPorTipoDeLivro`): a tradução tem `publication.translation_of`; o livro em parágrafos tem
 * trechos `§N`; o livro em capítulos, texto corrido de outro localizador (`LIVRO_EM_CAPITULOS`); o resto é catálogo (também um
 * pacote antigo sem as colunas ou tabelas).
 */
/**
 * A publicação com a língua do original (`publication.language`; src/banco/linguas.ts): a MAQ em francês, a KATZ em inglês.
 * Sem a coluna, sem a linha ou sem valor, a publicação fica como estava (vale o padrão, o alemão).
 */
function comLingua(db: Database, p: PublicacaoAberta): PublicacaoAberta {
  try {
    const valor = db.selectValue(`SELECT language FROM ${p.esquema}.publication WHERE sigla = ?`, [p.sigla])
    return typeof valor === 'string' && valor.trim() !== '' ? { ...p, lingua: normalizarLingua(valor) } : p
  } catch {
    return p
  }
}

function tipoDoLivro(db: Database, { sigla, esquema }: PublicacaoAberta): TipoDoLivro {
  try {
    const comTraducao = db.selectValue(`SELECT count(*) FROM pragma_table_info('publication', '${esquema}') WHERE name = 'translation_of'`)
    if (comTraducao && db.selectValue(`SELECT translation_of FROM ${esquema}.publication WHERE sigla = ?`, [sigla])) return 'traducao'
    if (db.selectValue(`SELECT EXISTS (SELECT 1 FROM ${esquema}.passage WHERE locator GLOB '§[0-9]*')`)) return 'paragrafos'
    if (db.selectValue(`SELECT EXISTS (SELECT 1 FROM ${esquema}.passage WHERE ${LIVRO_EM_CAPITULOS})`)) return 'capitulos'
  } catch {
    // sem a tabela: catálogo
  }
  return 'catalogo'
}

/** O estado mudou enquanto o banco abria (outra janela trocou o pacote): vale tentar de novo. */
class PacoteMudou extends Error {}

export class Banco implements Motor {
  private readonly opcoes: OpcoesDoBanco
  private db: Database | null = null
  private estado: EstadoBanco | null = null
  private pool: Promise<PoolDoBanco | null> | null = null
  /** Abrir, reabrir e executar acontecem um de cada vez. */
  private fila: Promise<unknown> = Promise.resolve()

  constructor(opcoes: OpcoesDoBanco) {
    this.opcoes = opcoes
  }

  private emFila<T>(tarefa: () => Promise<T>): Promise<T> {
    const r = this.fila.then(tarefa, tarefa)
    this.fila = r.catch(() => undefined)
    return r
  }

  abrir(): Promise<EstadoBanco> {
    return this.emFila(async () => this.estado ?? (await this.abrirAgora()))
  }

  reabrir(): Promise<EstadoBanco> {
    return this.emFila(() => this.abrirAgora())
  }

  executar(sql: string, parametros?: Parametros): Promise<Linha[]> {
    return this.emFila(async () => {
      if (!this.db) throw new ErroSemPacote()
      return this.db.selectObjects(sql, parametros as BindingSpec | undefined) as Linha[]
    })
  }

  /**
   * O índice da camada do usuário: OUTRO banco, em memória, aberto na primeira vez que se usa e nunca fechado por
   * abrir/reabrir (então a troca do pacote não o apaga). Mesma configuração do FTS5 do pacote (busca.sqlite:
   * `unicode61 remove_diacritics 2`) e `doc` com o mesmo formato (rowid, tipo, ref, publicacao, objeto, rotulo),
   * mais o que a camada do usuário precisa (chave, objetos, escopo, marca skc).
   */
  private usuario: Promise<Database> | null = null

  private bancoDoUsuario(): Promise<Database> {
    this.usuario ??= carregarSqlite().then((sqlite3) => {
      const db = new sqlite3.oo1.DB(':memory:')
      db.exec(ESQUEMA_DO_USUARIO)
      return db
    })
    this.usuario.catch(() => {
      this.usuario = null
    })
    return this.usuario
  }

  escreverUsuario(lote: readonly Instrucao[]): Promise<void> {
    return this.emFila(async () => {
      const db = await this.bancoDoUsuario()
      db.exec('BEGIN')
      try {
        for (const { sql, parametros } of lote) db.exec({ sql, bind: parametros as BindingSpec | undefined })
        db.exec('COMMIT')
      } catch (erro) {
        db.exec('ROLLBACK')
        throw erro
      }
    })
  }

  consultarUsuario(sql: string, parametros?: Parametros): Promise<Linha[]> {
    return this.emFila(async () => (await this.bancoDoUsuario()).selectObjects(sql, parametros as BindingSpec | undefined) as Linha[])
  }

  private fechar(): void {
    this.db?.close()
    this.db = null
    this.estado = null
  }

  private async abrirAgora(): Promise<EstadoBanco> {
    this.fechar()
    for (let tentativa = 0; ; tentativa++) {
      const manifesto = await lerEstado(this.opcoes.armazem)
      // "Sem pacote" não fica guardado: o próximo abrir() olha o estado.json de novo
      // (o pacote pode chegar depois, pela sincronização desta ou de outra janela).
      if (!manifesto) return { estado: 'sem-pacote' }
      try {
        return (this.estado = await this.abrirPacote(manifesto))
      } catch (erro) {
        // Nada fica meio aberto: sem estado guardado, o próximo abrir() tenta do zero.
        this.fechar()
        // Um banco sumiu do pool (T1): o estado foi esquecido, e o app volta a «Preparar o banco».
        if (erro instanceof ErroSemPacote) return { estado: 'sem-pacote' }
        if (!(erro instanceof PacoteMudou) || tentativa >= 2) throw erro
      }
    }
  }

  private async abrirPacote(manifesto: Manifesto): Promise<EstadoBanco> {
    const sqlite3 = await carregarSqlite()
    const { arquivos, publicacoes } = arquivosDoBanco(manifesto)
    const pool = await this.obterPool(sqlite3)
    let modo: 'opfs-sahpool' | 'memoria' = 'memoria'
    if (pool) {
      try {
        this.db = await this.abrirNoPool(sqlite3, pool, arquivos)
        modo = 'opfs-sahpool'
      } catch (erro) {
        if (erro instanceof PacoteMudou || erro instanceof ErroSemPacote) throw erro
        console.warn('IconoDB: o banco abre em memória (falha no pool do OPFS).', erro)
      }
    }
    this.db ??= await this.abrirEmMemoria(sqlite3, arquivos)
    if (!this.opcoes.escrita) this.db.exec('PRAGMA query_only = 1')
    const db = this.db
    const ordenadas = ordenarPorTipoDeLivro(publicacoes, (p) => tipoDoLivro(db, p)).map((p) => comLingua(db, p))
    return { estado: 'aberto', publicacoes: ordenadas, geradoEm: manifesto.gerado_em, modo }
  }

  private obterPool(sqlite3: Sqlite3Static): Promise<PoolDoBanco | null> {
    const instalar = this.opcoes.pool
    if (!instalar) return Promise.resolve(null)
    this.pool ??= instalar(sqlite3).catch((erro: unknown) => {
      // Típico: outra janela do app está com o pool (o opfs-sahpool é exclusivo).
      console.warn('IconoDB: pool do OPFS indisponível; o banco abre em memória.', erro)
      this.pool = null
      return null
    })
    return this.pool
  }

  private async abrirNoPool(sqlite3: Sqlite3Static, { util, marcador }: PoolDoBanco, arquivos: ArquivoDoBanco[]): Promise<Database> {
    const importados = await marcador.ler()
    const plano = planoDeImportacao(arquivos, importados, util.getFileNames())
    // Um lugar por arquivo, outro para o diário de cada um, e folga.
    await util.reserveMinimumCapacity(arquivos.length * 2 + 2)
    for (const nome of plano.remover) {
      util.unlink(nome)
      delete importados[nome]
    }
    for (const arquivo of arquivos.filter((a) => plano.importar.includes(a.nome))) {
      const bytes = await pedacosDoArquivo(this.opcoes.armazem, arquivo)
      if (!bytes) {
        // O blob já tinha saído (está «no pool»), mas o pool não tem o arquivo: volta a «Preparar o banco», que baixa só ele.
        if (await this.opcoes.armazem.existe(caminhoDaMarcaNoPool(arquivo.sha256))) {
          await esquecerBancoPerdido(this.opcoes.armazem, arquivo.sha256)
          throw new ErroSemPacote()
        }
        throw new PacoteMudou()
      }
      // Desmarca antes: se a importação for cortada, o arquivo é importado de novo na próxima abertura.
      delete importados[arquivo.nome]
      await marcador.gravar(importados)
      console.info(`IconoDB: importando ${arquivo.caminho} no pool do OPFS.`)
      await util.importDb(arquivo.nome, bytes)
      importados[arquivo.nome] = arquivo.sha256
      await marcador.gravar(importados)
    }
    const [principal, ...anexos] = arquivos
    const db = new sqlite3.oo1.DB({ filename: principal!.nome, flags: this.opcoes.escrita ? 'w' : 'r', vfs: util.vfsName })
    try {
      const modo = this.opcoes.escrita ? '' : '&mode=ro'
      for (const a of anexos) db.exec(`ATTACH 'file:${a.nome}?vfs=${util.vfsName}${modo}' AS ${a.esquema}`)
    } catch (erro) {
      db.close()
      throw erro
    }
    // Abriu: cada banco está inteiro no pool, e a cópia em blobs/ sai do aparelho (auditoria de 04/12/2026, T1: −163 MB).
    // Falhar aqui não impede nada: o blob fica e sai na próxima abertura.
    for (const a of arquivos) if (importados[a.nome] === a.sha256) await liberarBlob(this.opcoes.armazem, a.sha256).catch(() => undefined)
    return db
  }

  private async abrirEmMemoria(sqlite3: Sqlite3Static, arquivos: ArquivoDoBanco[]): Promise<Database> {
    const { capi, wasm } = sqlite3
    const flags = this.opcoes.escrita
      ? capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE
      : capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_READONLY
    const db = new sqlite3.oo1.DB(':memory:')
    try {
      for (const arquivo of arquivos) {
        const bytes = await lerArquivo(this.opcoes.armazem, arquivo)
        if (!bytes) {
          // Os bancos estão só no pool do OPFS, que é de uma janela por vez (T1): outra janela do app está com ele.
          if (await this.opcoes.armazem.existe(caminhoDaMarcaNoPool(arquivo.sha256))) throw new ErroBancoEmOutraJanela()
          throw new PacoteMudou()
        }
        if (arquivo.esquema !== 'main') db.exec(`ATTACH ':memory:' AS ${arquivo.esquema}`)
        const p = wasm.allocFromTypedArray(bytes)
        const rc = capi.sqlite3_deserialize(db.pointer!, arquivo.esquema, p, bytes.byteLength, bytes.byteLength, flags)
        if (rc !== 0) throw new Error(`Não foi possível abrir ${arquivo.caminho} (sqlite ${rc}).`)
      }
    } catch (erro) {
      db.close()
      throw erro
    }
    return db
  }
}
