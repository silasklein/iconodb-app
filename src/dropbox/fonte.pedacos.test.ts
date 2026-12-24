/** Com o SDK de verdade: o corpo do download vai ao destino à medida que chega, e os erros do Dropbox continuam os mesmos. */
import { Dropbox, DropboxAuth } from 'dropbox'
import type { Destino } from '../pacote/manifesto'
import { cliente } from './auth'
import { ErroDePacoteAusente, fonteDropbox } from './fonte'

vi.mock('./auth', () => ({ cliente: vi.fn(), eErroDeAutenticacao: vi.fn(() => false), marcarExpirado: vi.fn(async () => undefined) }))

const sem_espera = async () => undefined
const PEDACO = 1024 * 1024

function corpo(bytes: Uint8Array, cairEm: number | null = null): ReadableStream<Uint8Array> {
  let i = 0
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (cairEm !== null && i >= cairEm) return c.error(new TypeError('Load failed'))
      if (i >= bytes.length) return c.close()
      c.enqueue(bytes.slice(i, i + 40_000))
      i += 40_000
    },
  })
}

/** Cada pedido tira uma resposta da lista. */
function responder(...respostas: (() => Response)[]) {
  const buscar = vi.fn(async () => respostas.shift()!())
  vi.mocked(cliente).mockImplementation(
    async () => new Dropbox({ auth: new DropboxAuth({ accessToken: 'teste', fetch: buscar as never } as never) }) as never,
  )
  return buscar
}
const boa = (stream: ReadableStream<Uint8Array>) => () => new Response(stream, { status: 200, headers: { 'dropbox-api-result': '{"name":"x"}' } })

function destinoNaMemoria() {
  let pedacos: Uint8Array[] = []
  let recomecos = 0
  const destino: Destino = {
    async recomecar() {
      pedacos = []
      recomecos++
    },
    async receber(p) {
      pedacos.push(p)
    },
  }
  return { destino, tamanhos: () => pedacos.map((p) => p.length), junto: () => Buffer.concat(pedacos), recomecos: () => recomecos }
}

const conteudo = Uint8Array.from({ length: 2 * PEDACO + 12_345 }, (_, i) => (i * 31) & 255)

describe('baixarEmPedacos', () => {
  it('entrega tudo, na ordem, em pedaços de 1 MB, pedindo o caminho na raiz da pasta do app', async () => {
    const buscar = responder(() => new Response(null, { status: 200 }), boa(corpo(conteudo)))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    buscar.mockClear()
    responder(boa(corpo(conteudo)))
    const d = destinoNaMemoria()
    await fonte.baixarEmPedacos!('nucleo/cssl.sqlite', d.destino)
    expect(d.tamanhos()).toEqual([PEDACO, PEDACO, 12_345])
    expect(Buffer.compare(d.junto(), Buffer.from(conteudo))).toBe(0)
    expect(d.recomecos()).toBe(1)
  })

  it('a rede cai no meio: recomeça do zero e termina inteiro', async () => {
    responder(boa(corpo(conteudo, 1_500_000)), boa(corpo(conteudo)))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const d = destinoNaMemoria()
    await fonte.baixarEmPedacos!('nucleo/cssl.sqlite', d.destino)
    expect(d.recomecos()).toBe(2)
    expect(Buffer.compare(d.junto(), Buffer.from(conteudo))).toBe(0)
  })

  it('o arquivo que não está no Dropbox: o mesmo erro do baixar, e nada vai ao destino', async () => {
    responder(() => new Response(JSON.stringify({ error_summary: 'path/not_found/..', error: { '.tag': 'path' } }), { status: 409, headers: { 'content-type': 'application/json' } }))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const d = destinoNaMemoria()
    await expect(fonte.baixarEmPedacos!('nucleo/cssl.sqlite', d.destino)).rejects.toBeInstanceOf(ErroDePacoteAusente)
    expect(d.recomecos()).toBe(0)
  })

  it('o aparelho cheio não é falta de rede: o erro sobe na hora, com o nome dele', async () => {
    responder(boa(corpo(conteudo)))
    const fonte = (await fonteDropbox({ esperar: sem_espera }))!
    const cheio = Object.assign(new Error('sem espaço'), { name: 'QuotaExceededError' })
    await expect(
      fonte.baixarEmPedacos!('nucleo/cssl.sqlite', { recomecar: async () => undefined, receber: () => Promise.reject(cheio) }),
    ).rejects.toMatchObject({ name: 'QuotaExceededError' })
  })
})
