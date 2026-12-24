import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Contencao } from './Contencao'

let quebrada = true
function Tela() {
  if (quebrada) throw new Error('TESTE quebrou')
  return <p>TESTE tela inteira</p>
}

describe('uma tela que para', () => {
  beforeEach(() => {
    quebrada = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('o resto continua; «Tentar de novo» desenha a tela outra vez', async () => {
    render(
      <>
        <p>TESTE barra</p>
        <Contencao tela="/item/CA00001">
          <Tela />
        </Contencao>
      </>,
    )
    expect(screen.getByText('TESTE barra')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Esta tela parou' })).toBeInTheDocument()
    expect(screen.getByText(/\/item\/CA00001 · Error: TESTE quebrou/)).toBeInTheDocument()
    quebrada = false
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(screen.getByText('TESTE tela inteira')).toBeInTheDocument()
  })

  it('ir a outra tela deixa o erro para trás', () => {
    const { rerender } = render(
      <Contencao tela="/a">
        <Tela />
      </Contencao>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    rerender(
      <Contencao tela="/b">
        <p>TESTE outra</p>
      </Contencao>,
    )
    expect(screen.getByText('TESTE outra')).toBeInTheDocument()
  })
})
