import { ErroDeLogin, ErroDeRede } from '../pacote/manifesto'
import { cliente, eErroDeAutenticacao, marcarExpirado } from './auth'
import { ErroDePacoteAusente, ErroDePermissao, fonteDropbox, resumoDoErro } from './fonte'

vi.mock('./auth', () => ({
  cliente: vi.fn(),
  eErroDeAutenticacao: vi.fn(() => false),
  marcarExpirado: vi.fn(async () => undefined),
}))

const sem_espera = async () => undefined

function falso(sobrescrever: Record<string, unknown> = {}) {
  return {
    filesDownload: vi.fn(async ({ path }: { path: string }) => ({
      result: { fileBlob: new Blob([`conteudo de ${path}`]) },
    })),
    filesListFolder: vi.fn(),
    filesListFolderContinue: vi.fn(),
    filesGetMetadata: vi.fn(),
    ...sobrescrever,
  }
}

function usarCliente(c: ReturnType<typeof falso> | null) {
  vi.mocked(cliente).mockResolvedValue(c as never)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
  vi.mocked(eErroDeAutenticacao).mockReturnValue(false)
})

describe('fonteDropbox', () => {
  it('sem login devolve null', async () => {
    usarCliente(null)
    expect(await fonteDropbox()).toBeNull()
  })

  it('sem internet ao renovar o token, o erro sobe (não é "sem login")', async () => {
    vi.mocked(cliente).mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fonteDropbox()).rejects.toBeInstanceOf(TypeError)
  })

  it('baixa pelo caminho na raiz da pasta do app', async () => {
    const c = falso()
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const bytes = await fonte.baixar('nucleo/comum.sqlite')
    expect(c.filesDownload).toHaveBeenCalledWith({ path: '/nucleo/comum.sqlite' })
    expect(new TextDecoder().decode(bytes)).toBe('conteudo de /nucleo/comum.sqlite')
  })

  it('identidade: o content_hash dos metadados, sem baixar o arquivo (auditoria de 04/12/2026)', async () => {
    const c = falso({ filesGetMetadata: vi.fn(async () => ({ result: { '.tag': 'file', content_hash: 'abc123', rev: 'r1' } })) })
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    expect(await fonte.identidade!('nucleo/manifest.json')).toBe('abc123')
    expect(c.filesGetMetadata).toHaveBeenCalledWith({ path: '/nucleo/manifest.json' })
    expect(c.filesDownload).not.toHaveBeenCalled()
  })

  it('identidade: sem o arquivo na pasta do app, ErroDePacoteAusente (como no baixar)', async () => {
    usarCliente(falso({ filesGetMetadata: vi.fn().mockRejectedValue({ status: 409, error: { error_summary: 'path/not_found/..' } }) }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    await expect(fonte.identidade!('nucleo/manifest.json')).rejects.toBeInstanceOf(ErroDePacoteAusente)
  })

  it('repete em 429 e em falha de rede, e entrega quando volta', async () => {
    const download = vi
      .fn()
      .mockRejectedValueOnce({ status: 429, error: { error: { retry_after: 3 } } })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({ result: { fileBlob: new Blob(['ok']) } })
    usarCliente(falso({ filesDownload: download }))
    const esperas: number[] = []
    const fonte = (await fonteDropbox({ esperar: async (ms) => void esperas.push(ms) }))!
    expect(new TextDecoder().decode(await fonte.baixar('x'))).toBe('ok')
    expect(download).toHaveBeenCalledTimes(3)
    expect(esperas).toEqual([3000, 2000])
  })

  it('limita a espera pedida pelo Dropbox no 429', async () => {
    const download = vi
      .fn()
      .mockRejectedValueOnce({ status: 429, error: { error: { retry_after: 600 } } })
      .mockResolvedValue({ result: { fileBlob: new Blob(['ok']) } })
    usarCliente(falso({ filesDownload: download }))
    const esperas: number[] = []
    const fonte = (await fonteDropbox({ esperar: async (ms) => void esperas.push(ms) }))!
    await fonte.baixar('x')
    expect(esperas).toEqual([30_000])
  })

  it('com o navegador sem rede (onLine false), vai direto a ErroDeRede, sem tentar nem esperar', async () => {
    const download = vi.fn()
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    vi.stubGlobal('navigator', { ...navigator, onLine: false })
    await expect(fonte.baixar('x')).rejects.toBeInstanceOf(ErroDeRede)
    expect(download).not.toHaveBeenCalled()
  })

  it('se a rede cai durante as tentativas, não espera as demais', async () => {
    const download = vi.fn().mockImplementation(async () => {
      vi.stubGlobal('navigator', { ...navigator, onLine: false })
      throw new TypeError('Failed to fetch')
    })
    usarCliente(falso({ filesDownload: download }))
    const esperas: number[] = []
    const fonte = (await fonteDropbox({ esperar: async (ms) => void esperas.push(ms) }))!
    await expect(fonte.baixar('x')).rejects.toBeInstanceOf(ErroDeRede)
    expect(download).toHaveBeenCalledTimes(1)
    expect(esperas).toEqual([])
  })

  it('desiste da rede depois de 4 tentativas com ErroDeRede', async () => {
    const download = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    await expect(fonte.baixar('x')).rejects.toBeInstanceOf(ErroDeRede)
    expect(download).toHaveBeenCalledTimes(4)
  })

  it('tempo esgotado (TimeoutError do prazo) é falha de rede: tenta de novo e, por fim, ErroDeRede', async () => {
    const download = vi.fn().mockRejectedValue(new DOMException('O Dropbox não respondeu a tempo.', 'TimeoutError'))
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    await expect(fonte.baixar('nucleo/comum.sqlite')).rejects.toBeInstanceOf(ErroDeRede)
    expect(download).toHaveBeenCalledTimes(4)
  })

  it('cada chamada pede o cliente com prazo: 60 s para arquivos, 20 s para JSON e listagem', async () => {
    const c = falso({
      filesListFolder: vi.fn(async () => ({ result: { entries: [], has_more: false, cursor: 'c' } })),
    })
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    vi.mocked(cliente).mockClear()
    await fonte.baixar('nucleo/comum.sqlite')
    await fonte.baixar('nucleo/manifest.json')
    await fonte.listar('')
    expect(vi.mocked(cliente).mock.calls).toEqual([[{ prazoMs: 60_000 }], [{ prazoMs: 20_000 }], [{ prazoMs: 20_000 }]])
  })

  it('credencial recusada marca o login como expirado e lança ErroDeLogin, sem repetir', async () => {
    const download = vi.fn().mockRejectedValue({ status: 401 })
    vi.mocked(eErroDeAutenticacao).mockReturnValue(true)
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    await expect(fonte.baixar('x')).rejects.toBeInstanceOf(ErroDeLogin)
    expect(marcarExpirado).toHaveBeenCalledTimes(1)
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('arquivo inexistente na pasta do app (409 path/not_found) vira ErroDePacoteAusente, sem repetir', async () => {
    const download = vi.fn().mockRejectedValue({ status: 409, error: { error_summary: 'path/not_found/' } })
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const erro = await fonte.baixar('nucleo/manifest.json').catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroDePacoteAusente)
    expect((erro as ErroDePacoteAusente).caminho).toBe('nucleo/manifest.json')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('outro erro que não é de rede sobe como está, sem repetir', async () => {
    const download = vi.fn().mockRejectedValue({ status: 409, error: { error_summary: 'path/restricted_content/' } })
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    await expect(fonte.baixar('x')).rejects.toMatchObject({ status: 409 })
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('401 missing_scope vira ErroDePermissao e não marca o login como expirado', async () => {
    vi.mocked(marcarExpirado).mockClear()
    const download = vi.fn().mockRejectedValue({
      status: 401,
      error: { error_summary: 'missing_scope/..', error: { '.tag': 'missing_scope', required_scope: 'files.content.read' } },
    })
    usarCliente(falso({ filesDownload: download }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const erro = await fonte.baixar('nucleo/manifest.json').catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroDePermissao)
    expect((erro as ErroDePermissao).escopo).toBe('files.content.read')
    expect(marcarExpirado).not.toHaveBeenCalled()
  })

  it('resumoDoErro lê o error_summary do Dropbox', () => {
    expect(resumoDoErro({ status: 409, error: { error_summary: 'path/not_found/..' } })).toBe('path/not_found/..')
    expect(resumoDoErro(new Error('x'))).toBeNull()
  })

  it('o login que some no meio do caminho lança ErroDeLogin', async () => {
    usarCliente(falso())
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    usarCliente(null)
    await expect(fonte.baixar('x')).rejects.toBeInstanceOf(ErroDeLogin)
  })

  it('lista só os arquivos, seguindo a paginação, relativos à raiz', async () => {
    const c = falso({
      filesListFolder: vi.fn(async () => ({
        result: {
          entries: [
            { '.tag': 'folder', path_display: '/nucleo' },
            { '.tag': 'file', path_display: '/nucleo/b.sqlite' },
          ],
          has_more: true,
          cursor: 'c1',
        },
      })),
      filesListFolderContinue: vi.fn(async () => ({
        result: { entries: [{ '.tag': 'file', path_display: '/nucleo/a.json' }], has_more: false, cursor: 'c2' },
      })),
    })
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    expect(await fonte.listar('nucleo')).toEqual(['nucleo/a.json', 'nucleo/b.sqlite'])
    expect(c.filesListFolder).toHaveBeenCalledWith({ path: '/nucleo', recursive: true })
    expect(c.filesListFolderContinue).toHaveBeenCalledWith({ cursor: 'c1' })
  })
})

describe('a Fonte do pacote é só leitura', () => {
  it('expõe apenas listar, baixar (inteiro ou em pedaços) e identidade (os metadados), e nunca chama envio, cópia, movimento ou exclusão', async () => {
    const proibidos = ['filesUpload', 'filesUploadSessionStart', 'filesUploadSessionAppendV2', 'filesUploadSessionFinish', 'filesDelete', 'filesDeleteV2', 'filesMoveV2', 'filesCopyV2', 'filesCreateFolderV2', 'filesSaveUrl']
    const espioes = Object.fromEntries(proibidos.map((n) => [n, vi.fn()]))
    const c = falso({
      ...espioes,
      filesListFolder: vi.fn(async () => ({ result: { entries: [], has_more: false, cursor: 'c' } })),
      filesGetMetadata: vi.fn(async () => ({ result: { '.tag': 'file', content_hash: 'h' } })),
    })
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    expect(Object.keys(fonte).sort()).toEqual(['baixar', 'baixarEmPedacos', 'identidade', 'listar'])
    await fonte.baixar('nucleo/manifest.json')
    await fonte.identidade!('nucleo/manifest.json')
    await fonte.listar('usuario')
    await fonte.listar('')
    for (const n of proibidos) expect(espioes[n]).not.toHaveBeenCalled()
  })

  it('listar("usuario") lista a pasta do usuário (recursivo), só para leitura', async () => {
    const c = falso({
      filesListFolder: vi.fn(async () => ({
        result: { entries: [{ '.tag': 'file', path_display: '/usuario/estado.json' }], has_more: false, cursor: 'c' },
      })),
    })
    usarCliente(c)
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    expect(await fonte.listar('usuario')).toEqual(['usuario/estado.json'])
    expect(c.filesListFolder).toHaveBeenCalledWith({ path: '/usuario', recursive: true })
  })
})
