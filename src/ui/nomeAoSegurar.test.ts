import { ligarNomeAoSegurar } from './nomeAoSegurar'

const evento = (tipo: string, pointerType = 'touch') => Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { pointerType })

describe('segurar o dedo num ícone mostra o nome dele', () => {
  let desligar: () => void
  let botao: HTMLButtonElement
  const aoClicar = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = '<button data-tip="Filtrar"><svg></svg></button><p>texto</p>'
    botao = document.querySelector('button')!
    botao.addEventListener('click', aoClicar)
    desligar = ligarNomeAoSegurar()
  })
  afterEach(() => {
    desligar()
    vi.useRealTimers()
    aoClicar.mockClear()
    document.body.innerHTML = ''
  })
  const visivel = () => botao.classList.contains('tip-visivel')

  it('segurar mostra a dica, soltar não aciona o botão, e a dica some sozinha', () => {
    botao.firstElementChild!.dispatchEvent(evento('pointerdown'))
    vi.advanceTimersByTime(449)
    expect(visivel()).toBe(false)
    vi.advanceTimersByTime(2)
    expect(visivel()).toBe(true)
    botao.dispatchEvent(evento('pointerup'))
    botao.click()
    expect(aoClicar).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1700)
    expect(visivel()).toBe(false)
  })

  it('um toque curto aciona o botão, sem dica', () => {
    botao.dispatchEvent(evento('pointerdown'))
    vi.advanceTimersByTime(120)
    botao.dispatchEvent(evento('pointerup'))
    botao.click()
    vi.advanceTimersByTime(1000)
    expect(aoClicar).toHaveBeenCalledTimes(1)
    expect(visivel()).toBe(false)
  })

  it('rolar a página cancela a espera; e um clique bem depois de segurar volta a valer', () => {
    botao.dispatchEvent(evento('pointerdown'))
    vi.advanceTimersByTime(200)
    botao.dispatchEvent(evento('pointercancel'))
    vi.advanceTimersByTime(1000)
    expect(visivel()).toBe(false)
    botao.dispatchEvent(evento('pointerdown'))
    vi.advanceTimersByTime(500)
    botao.dispatchEvent(evento('pointercancel'))
    vi.advanceTimersByTime(500)
    botao.click() // do teclado ou do leitor de tela: sem outro toque antes
    expect(aoClicar).toHaveBeenCalledTimes(1)
  })

  it('o mouse fica com a dica dele', () => {
    botao.dispatchEvent(evento('pointerdown', 'mouse'))
    vi.advanceTimersByTime(1000)
    expect(visivel()).toBe(false)
  })
})
