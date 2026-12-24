import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { CARTOES_DE_COMECO, useAosPoucos } from './useAosPoucos'

function Grade({ total }: { total: number }) {
  const { ate, falta, fim } = useAosPoucos(total, 'TESTE')
  return (
    <>
      <p data-testid="ate">{Math.min(ate, total)}</p>
      {falta && <div ref={fim} data-testid="fim" />}
    </>
  )
}
const abrir = (total: number) =>
  render(
    <MemoryRouter>
      <Grade total={total} />
    </MemoryRouter>,
  )

describe('useAosPoucos', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('começa com os primeiros e soma mais quando o fim se aproxima, até o último', () => {
    let avisar: (e: { isIntersecting: boolean }[]) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(fn: typeof avisar) {
          avisar = fn
        }
        observe() {}
        disconnect() {}
      },
    )
    abrir(400)
    expect(screen.getByTestId('ate')).toHaveTextContent(String(CARTOES_DE_COMECO))
    act(() => avisar([{ isIntersecting: false }]))
    expect(screen.getByTestId('ate')).toHaveTextContent(String(CARTOES_DE_COMECO))
    act(() => avisar([{ isIntersecting: true }]))
    expect(screen.getByTestId('ate')).toHaveTextContent('360')
    act(() => avisar([{ isIntersecting: true }]))
    expect(screen.getByTestId('ate')).toHaveTextContent('400')
    expect(screen.queryByTestId('fim')).not.toBeInTheDocument()
  })

  it('uma grade curta sai inteira; sem IntersectionObserver, a longa também', () => {
    abrir(CARTOES_DE_COMECO).unmount()
    vi.stubGlobal('IntersectionObserver', undefined)
    abrir(5000)
    expect(screen.getByTestId('ate')).toHaveTextContent('5000')
  })
})
