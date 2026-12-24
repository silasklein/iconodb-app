import { Component, type ErrorInfo, type ReactNode } from 'react'
import './Contencao.css'

interface Props {
  /** Muda quando se vai a outra tela: o erro da anterior fica para trás. */
  tela: string
  children: ReactNode
}

/** O pedaço do app que não veio (uma versão nova no ar, com a antiga aberta): só recarregar resolve. */
const eDePedacoQueFalta = (e: unknown): boolean => e instanceof Error && /dynamically imported module|importing a module script failed|error loading dynamically/i.test(e.message)

/**
 * Um erro ao desenhar uma tela para nela (plano 7, 24/12/2026): antes, qualquer um deixava o app inteiro em branco. A barra e o resto
 * continuam; «Tentar de novo» desenha a tela outra vez.
 */
export class Contencao extends Component<Props, { erro: unknown; caiu: boolean }> {
  state = { erro: null as unknown, caiu: false }

  static getDerivedStateFromError(erro: unknown) {
    return { erro, caiu: true }
  }

  componentDidCatch(erro: unknown, info: ErrorInfo) {
    console.error('IconoDB: uma tela parou.', erro, info.componentStack)
  }

  componentDidUpdate(antes: Props) {
    if (this.state.caiu && antes.tela !== this.props.tela) this.setState({ erro: null, caiu: false })
  }

  tentar = () => {
    if (eDePedacoQueFalta(this.state.erro)) window.location.reload()
    else this.setState({ erro: null, caiu: false })
  }

  render() {
    if (!this.state.caiu) return this.props.children
    const { erro } = this.state
    return (
      <main className="pagina-consulta tela-que-parou" role="alert">
        <h1>Esta tela parou</h1>
        <p>Um erro impediu de mostrá-la. O resto do app continua funcionando.</p>
        <div className="tela-que-parou-acoes">
          <button type="button" onClick={this.tentar}>
            Tentar de novo
          </button>
          <a href="#/">Ir ao Início</a>
        </div>
        <p className="tela-que-parou-detalhe">
          {this.props.tela} · {erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro)}
        </p>
      </main>
    )
  }
}
