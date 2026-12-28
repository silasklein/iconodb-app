import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { escolherPosicao } from '../hipoteses/operacoes'
import { estadoAtual } from '../usuario/estado'
import { PainelHipotese } from './PainelHipotese'

function abrir(props: Partial<Parameters<typeof PainelHipotese>[0]> = {}) {
  const aoFechar = vi.fn()
  render(
    <MemoryRouter>
      <PainelHipotese id="HY-900001" variante="lateral" aoFechar={aoFechar} {...props} />
    </MemoryRouter>,
  )
  return aoFechar
}

describe('PainelHipotese', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('um link de verbete para cada glId distinto marcado no trecho (correção 3)', async () => {
    abrir({
      verbetes: [
        { glId: 'GL-900001', texto: 'leão-de-teste' },
        { glId: 'GL-900002', texto: 'figura denteada' },
      ],
    })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(within(painel).getByRole('link', { name: 'Abrir verbete: leão-de-teste' })).toHaveAttribute('href', '/verbete/GL-900001')
    expect(within(painel).getByRole('link', { name: 'Abrir verbete: figura denteada' })).toHaveAttribute('href', '/verbete/GL-900002')
    expect(within(painel).queryByRole('link', { name: 'Abrir verbete' })).toBeNull()
  })

  it('decisão 39: a Origem mostra o locator do pacote com dois pontos ("TESTE I: 1", não "TESTE I, Nr. 1")', async () => {
    abrir({ verbetes: [{ glId: 'GL-900001', texto: 'leão-de-teste' }] })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(painel).toHaveTextContent('TESTE I: 1')
    expect(painel).not.toHaveTextContent('Nr.')
  })

  it('a Origem abre a entrada da peça no livro (24/12/2026)', async () => {
    abrir()
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(await within(painel).findByRole('link', { name: 'Ler no livro: TESTE I: 1' })).toHaveAttribute('href', '/ler/TESTE/entrada/1')
  })

  it('«Outros trechos» (28/12/2026): a mesma hipótese em outro trecho do livro ou em outro livro; um toque abre a dela', async () => {
    const aoIr = vi.fn()
    abrir({
      aoIr,
      irmas: [
        { id: 'HY-900011', publicacao: 'TESTE', locator: 'TESTE I, S. 9', citacaoPt: 'o leão de teste outra vez', doTipo: { grupo: 'GR-1', titulo: 'Leões de teste', pecas: 2 } },
        { id: 'HY-900012', publicacao: 'TESTE', locator: null, citacao: 'der Testlöwe' },
      ],
    })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    const outros = within(await within(painel).findByRole('region', { name: 'Outros trechos' }))
    expect(outros.getAllByRole('button')).toHaveLength(2)
    expect(outros.getByRole('button', { name: /der Testlöwe/ })).toBeInTheDocument()
    const um = outros.getByRole('button', { name: /o leão de teste outra vez/ })
    expect(um).toHaveTextContent('sobre o tipo')
    await userEvent.click(um)
    expect(aoIr).toHaveBeenCalledWith('HY-900011')
  })

  it('numa hipótese de outras peças (a linha junta delas), «Sobre» dá o número de cada uma, em link; na página da própria peça, não', async () => {
    const alvo = (numero: string) => ({ tipo: 'item' as const, id: numero, numero, itemId: numero, rotulo: null })
    abrir({ numeroDaPagina: 'CA00009', irmas: [{ id: 'HY-900011', publicacao: 'TESTE', alvo: alvo('CA00007') }] })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(await within(painel).findByRole('link', { name: 'CA00007' })).toHaveAttribute('href', '/item/CA00007')
    expect(within(painel).getByRole('link', { name: 'CA00001' })).toBeInTheDocument()
    cleanup()
    abrir({ numeroDaPagina: 'CA00001', irmas: [{ id: 'HY-900011', publicacao: 'TESTE', alvo: alvo('CA00001') }] })
    expect(within(await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })).queryByRole('link', { name: 'CA00001' })).toBeNull()
  })

  it('as iguais tiradas da mesma frase não se repetem em «Outros trechos»', async () => {
    abrir({
      irmas: [
        { id: 'HY-900011', publicacao: 'TESTE', citacaoPt: 'a mesma frase' },
        { id: 'HY-900012', publicacao: 'TESTE', citacaoPt: 'a mesma frase' },
      ],
    })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(within(await within(painel).findByRole('region', { name: 'Outros trechos' })).getAllByRole('button')).toHaveLength(1)
  })

  it('sem outros trechos, nenhuma seção', async () => {
    abrir()
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(within(painel).queryByRole('region', { name: 'Outros trechos' })).toBeNull()
  })

  it('«conferida na fonte» (plano 6): o ícone liga e desliga, e a ficha só fala dela quando está ligada', async () => {
    abrir()
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(within(painel).queryByText('Verificação')).toBeNull()
    await userEvent.click(within(painel).getByRole('button', { name: 'Marcar como conferida na fonte' }))
    expect(await within(painel).findByText('conferida na fonte por você')).toBeInTheDocument()
    expect(estadoAtual().registro('posicao', 'HY-900001')?.campos).toEqual({ hipotese: 'HY-900001', conferida: true })
    // concordar depois não apaga a conferência, nem o contrário
    await act(() => escolherPosicao('HY-900001', 'concordo'))
    await userEvent.click(within(painel).getByRole('button', { name: 'Conferida por você: desmarcar' }))
    await waitFor(() => expect(within(painel).queryByText('conferida na fonte por você')).toBeNull())
    expect(estadoAtual().registro('posicao', 'HY-900001')?.campos).toMatchObject({ posicao: 'concordo', conferida: false })
  })

  it('um só verbete (o do trecho ou o termo da hipótese): "Abrir verbete"', async () => {
    abrir({ verbetes: [{ glId: 'GL-900001', texto: 'leão-de-teste' }] })
    const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    expect(within(painel).getAllByRole('link', { name: /^Abrir verbete/ })).toHaveLength(1)
    expect(within(painel).getByRole('link', { name: 'Abrir verbete' })).toHaveAttribute('href', '/verbete/GL-900001')
  })

  it('Esc num campo de texto fora do painel não fecha; fora de campo, fecha (correção 4)', async () => {
    const aoFechar = abrir()
    await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
    const campo = document.createElement('input')
    document.body.append(campo)
    fireEvent.keyDown(campo, { key: 'Escape' })
    expect(aoFechar).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(aoFechar).toHaveBeenCalledTimes(1)
    campo.remove()
  })

  describe('o nível no cabeçalho (decisão 35)', () => {
    it.each(['lateral', 'folha'] as const)('%s: marcador ■■□ com o nome escrito ao lado (e só ele lido)', async (variante) => {
      abrir({ variante })
      const painel = await screen.findByRole('dialog', { name: 'Hipótese leão-de-teste' })
      const etiqueta = painel.querySelector('.painel-hipotese-etiqueta') as HTMLElement
      const marcador = etiqueta.querySelector('.marcador-nivel') as HTMLElement
      expect(marcador).toHaveAttribute('data-nivel', 'iconographic')
      expect(marcador.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(2)
      expect(marcador.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
      expect(marcador.querySelector('svg')).toHaveAttribute('width', '30')
      // O nome escrito fica ao lado do marcador («Iconográfico …») e é ele que o leitor de tela ouve: o marcador não diz
      // «nível iconográfico» por cima (seria a segunda vez).
      expect(etiqueta).toHaveTextContent('Iconográfico afirmada')
      expect(etiqueta.querySelector('.so-leitor')).toBeNull()
      expect(etiqueta.textContent).not.toMatch(/nível/i)
    })
  })
})
