import { fonteDeTeste } from '../../tests/suporte/fonteDeTeste'
import { armazemMemoria, type Armazem } from './armazem'
import { sincronizarPacote } from './baixar'
import { cacheMemoria } from './imagens'
import { ARQUIVO_ESTADO, caminhoDaMarcaNoPool, caminhoDoBlob, esquecerBancoPerdido, gravarEstado, lerEstado, liberarBlob, temNoAparelho } from './local'

/** O armazém da memória com `arquivo()` (como o OPFS: o File traz tamanho e data) e a contagem das leituras do estado.json. */
function armazemComArquivo(): Armazem & { leiturasDoEstado: number; datas: Map<string, number> } {
  const base = armazemMemoria()
  let relogio = 1_000
  const a = {
    leiturasDoEstado: 0,
    datas: new Map<string, number>(),
    ler: base.ler.bind(base),
    existe: base.existe.bind(base),
    remover: base.remover.bind(base),
    listar: base.listar.bind(base),
    async gravar(caminho: string, bytes: Uint8Array) {
      a.datas.set(caminho, ++relogio)
      await base.gravar(caminho, bytes)
    },
    async arquivo(caminho: string) {
      const bytes = await base.ler(caminho)
      if (!bytes) return null
      if (caminho === ARQUIVO_ESTADO) a.leiturasDoEstado++
      return new File([bytes as BlobPart], caminho, { lastModified: a.datas.get(caminho) ?? 0 })
    },
  }
  return a
}

describe('lerEstado guarda o estado.json lido enquanto o arquivo é o mesmo (auditoria de 04/12/2026)', () => {
  it('o mesmo arquivo: o mesmo manifesto, sem interpretar de novo', async () => {
    const armazem = armazemComArquivo()
    await sincronizarPacote(fonteDeTeste(), () => undefined, { armazem, cache: cacheMemoria() })
    const um = await lerEstado(armazem)
    const dois = await lerEstado(armazem)
    expect(um).not.toBeNull()
    expect(dois).toBe(um)
  })

  it('o arquivo foi regravado (outra data): lê de novo', async () => {
    const armazem = armazemComArquivo()
    await sincronizarPacote(fonteDeTeste(), () => undefined, { armazem, cache: cacheMemoria() })
    const um = (await lerEstado(armazem))!
    await gravarEstado(armazem, { ...um, gerado_em: '2030-01-01T00:00:00Z' })
    const dois = await lerEstado(armazem)
    expect(dois).not.toBe(um)
    expect(dois?.gerado_em).toBe('2030-01-01T00:00:00Z')
  })

  it('outro contexto regravou o arquivo (este não soube): a data mudou, lê de novo', async () => {
    const armazem = armazemComArquivo()
    await sincronizarPacote(fonteDeTeste(), () => undefined, { armazem, cache: cacheMemoria() })
    const um = (await lerEstado(armazem))!
    // grava por fora (como o worker ou outra janela), sem passar por gravarEstado
    await armazem.gravar(ARQUIVO_ESTADO, new TextEncoder().encode(JSON.stringify({ ...um, gerado_em: '2031-01-01T00:00:00Z' })))
    expect((await lerEstado(armazem))?.gerado_em).toBe('2031-01-01T00:00:00Z')
  })

  it('o estado.json sumiu: null (e não o guardado)', async () => {
    const armazem = armazemComArquivo()
    await sincronizarPacote(fonteDeTeste(), () => undefined, { armazem, cache: cacheMemoria() })
    expect(await lerEstado(armazem)).not.toBeNull()
    await armazem.remover(ARQUIVO_ESTADO)
    await armazem.remover('estado.tmp')
    expect(await lerEstado(armazem)).toBeNull()
  })
})

describe('os bancos só no pool (auditoria de 04/12/2026, T1)', () => {
  const comum = async (armazem: Armazem) => (await lerEstado(armazem))!.arquivos['nucleo/comum.sqlite']!.sha256

  it('liberarBlob: grava a marca e tira o blob; temNoAparelho vale pela marca', async () => {
    const armazem = armazemMemoria()
    await sincronizarPacote(fonteDeTeste(), () => undefined, { armazem, cache: cacheMemoria() })
    const sha = await comum(armazem)
    await liberarBlob(armazem, sha)
    expect(await armazem.existe(caminhoDoBlob(sha))).toBe(false)
    expect(await armazem.existe(caminhoDaMarcaNoPool(sha))).toBe(true)
    expect(await temNoAparelho(armazem, sha)).toBe(true)
    // de novo: nada a fazer
    await liberarBlob(armazem, sha)
    expect(await armazem.existe(caminhoDaMarcaNoPool(sha))).toBe(true)
  })

  it('a sincronização seguinte não baixa o banco que está no pool, e a limpeza guarda a marca', async () => {
    const armazem = armazemMemoria()
    const opcoes = { armazem, cache: cacheMemoria() }
    await sincronizarPacote(fonteDeTeste(), () => undefined, opcoes)
    const sha = await comum(armazem)
    await liberarBlob(armazem, sha)
    const baixados: string[] = []
    const fonte = fonteDeTeste()
    const observada = { ...fonte, baixar: (c: string) => (baixados.push(c), fonte.baixar(c)) }
    expect(await sincronizarPacote(observada, () => undefined, opcoes)).toBe('igual')
    expect(baixados.filter((c) => c !== 'nucleo/manifest.json')).toEqual([])
    expect(await armazem.existe(caminhoDaMarcaNoPool(sha))).toBe(true)
  })

  it('esquecerBancoPerdido: sem estado (volta a «Preparar o banco»), e o download traz só o banco perdido', async () => {
    const armazem = armazemMemoria()
    const opcoes = { armazem, cache: cacheMemoria() }
    await sincronizarPacote(fonteDeTeste(), () => undefined, opcoes)
    const sha = await comum(armazem)
    await liberarBlob(armazem, sha)
    await esquecerBancoPerdido(armazem, sha)
    expect(await lerEstado(armazem)).toBeNull()
    const baixados: string[] = []
    const fonte = fonteDeTeste()
    const observada = { ...fonte, baixar: (c: string) => (baixados.push(c), fonte.baixar(c)) }
    await sincronizarPacote(observada, () => undefined, opcoes)
    expect(baixados.filter((c) => c !== 'nucleo/manifest.json')).toEqual(['nucleo/comum.sqlite'])
    expect(await armazem.existe(caminhoDoBlob(sha))).toBe(true)
  })
})
