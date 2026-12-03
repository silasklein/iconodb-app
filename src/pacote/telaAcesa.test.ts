import { describe, expect, it, vi } from 'vitest'
import { manterTelaAcesa } from './telaAcesa'

function api() {
  const soltas: number[] = []
  let n = 0
  const request = vi.fn(async () => {
    const id = ++n
    return { release: vi.fn(async () => void soltas.push(id)) }
  })
  return { nav: { wakeLock: { request } }, request, soltas }
}

const esperar = () => new Promise((r) => setTimeout(r, 0))

describe('manterTelaAcesa', () => {
  it('pede a trava da tela e a solta no fim', async () => {
    const { nav, request, soltas } = api()
    const soltar = manterTelaAcesa(nav, document)
    await esperar()
    expect(request).toHaveBeenCalledWith('screen')
    soltar()
    await esperar()
    expect(soltas).toEqual([1])
  })

  it('pede de novo quando o app volta à vista', async () => {
    const { nav, request } = api()
    const soltar = manterTelaAcesa(nav, document)
    await esperar()
    document.dispatchEvent(new Event('visibilitychange'))
    await esperar()
    expect(request).toHaveBeenCalledTimes(2)
    soltar()
    document.dispatchEvent(new Event('visibilitychange'))
    await esperar()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('sem a API, ou com o pedido recusado, não faz nada e não lança', async () => {
    expect(() => manterTelaAcesa({}, document)()).not.toThrow()
    const recusa = { wakeLock: { request: vi.fn(async () => Promise.reject(new Error('NotAllowedError'))) } }
    const soltar = manterTelaAcesa(recusa, document)
    await esperar()
    expect(() => soltar()).not.toThrow()
  })

  it('soltar antes de a trava chegar solta a trava que chega depois', async () => {
    const { nav, soltas } = api()
    const soltar = manterTelaAcesa(nav, document)
    soltar()
    await esperar()
    await esperar()
    expect(soltas).toEqual([1])
  })
})
