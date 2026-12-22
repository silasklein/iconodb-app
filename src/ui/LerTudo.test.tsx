import { fireEvent, render, screen } from '@testing-library/react'
import { LerTudo } from './LerTudo'

/** «Ler tudo» (22/12/2026): o começo de um texto comprido. No jsdom nada tem altura: a do miolo é dada aqui. */
const comAltura = (n: number) => vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(n)
afterEach(() => vi.restoreAllMocks())

it('comprido: cortado na altura, com o texto inteiro na página; «Ler tudo» abre e some', () => {
  comAltura(900)
  render(
    <LerTudo altura={300}>
      <p>Um texto de teste comprido.</p>
    </LerTudo>,
  )
  const botao = screen.getByRole('button', { name: 'Ler tudo' })
  const caixa = document.getElementById(botao.getAttribute('aria-controls')!)!
  expect(caixa).toHaveStyle({ maxHeight: '300px' })
  expect(caixa).toHaveTextContent('Um texto de teste comprido.')
  fireEvent.click(botao)
  expect(screen.queryByRole('button', { name: 'Ler tudo' })).toBeNull()
  expect(caixa).not.toHaveClass('ler-tudo-cortado')
})

it('um pouco mais alto que o corte: inteiro, sem botão (cortar duas linhas não ajuda)', () => {
  comAltura(380)
  render(
    <LerTudo altura={300}>
      <p>Quase cabe.</p>
    </LerTudo>,
  )
  expect(screen.queryByRole('button')).toBeNull()
})

it('desligado (o computador) ou forçado aberto (uma hipótese aberta no texto): inteiro', () => {
  comAltura(900)
  const { rerender } = render(<LerTudo altura={300} ativo={false} children="a" />)
  expect(screen.queryByRole('button')).toBeNull()
  rerender(<LerTudo altura={300} aberto children="a" />)
  expect(screen.queryByRole('button')).toBeNull()
})
