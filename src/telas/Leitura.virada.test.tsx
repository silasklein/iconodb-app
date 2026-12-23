/**
 * Passo 4 do plano geral (23/12/2026): o parágrafo cortado pela virada da página aparece um só na leitura da seção, e a legenda
 * guarda as linhas do livro. Sobre o pacote sintético, com o fim do 1º trecho e o começo do 2º mudados (inventado).
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { esquecerPreferenciasDaMemoria, gravarColunasDaLeitura } from '../leitura/preferencias'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const T1 = 'PA-TESTEN-K2.B.III.2-txt-1'
const T2 = 'PA-TESTEN-K2.B.III.2-txt-2'
const abrir = (trecho: string) =>
  render(
    <MemoryRouter initialEntries={[rotaDoTrecho('TESTEN', trecho)]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
      </Routes>
    </MemoryRouter>,
  )

describe('a virada da página na leitura da seção', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    Element.prototype.scrollIntoView = vi.fn()
    await executar(`UPDATE pub_TESTEN.passage SET text = replace(text, 'Autorin 2021, 6.¹', 'Autorin 2021, 6 und die¹') WHERE id = '${T1}'`)
    await executar(`UPDATE pub_TESTEN.passage SET text = replace(text, 'Die Musterfiguren mit Kind fehlen', 'kleinen Musterfiguren mit Kind fehlen') WHERE id = '${T2}'`)
  })
  afterAll(() => usarMotor(null))
  afterEach(() => {
    instalarMatchMedia(375)
    localStorage.clear()
    esquecerPreferenciasDaMemoria()
    esquecerAbaDaLeitura()
  })

  it('os dois trechos ficam num parágrafo só, nas duas línguas, cada um com o seu id, as suas chamadas e as suas notas', async () => {
    instalarMatchMedia(1280)
    gravarColunasDaLeitura({ de: true })
    abrir(T1)
    for (const nome of ['Alemão', 'Português']) {
      const coluna = await screen.findByRole('region', { name: nome })
      const paragrafo = coluna.querySelector(`[data-trecho="${T1}"]`)!.closest('p')!
      expect(paragrafo).toBe(coluna.querySelector(`[data-trecho="${T2}"]`)!.closest('p'))
      expect(paragrafo.querySelectorAll('p')).toHaveLength(0)
      expect(coluna.querySelectorAll('p.paragrafo-trecho')).toHaveLength(1)
      expect(within(paragrafo).getAllByRole('link', { name: /^nota \d$/ }).map((x) => x.textContent)).toEqual(['1', '2'])
      expect(within(coluna).getAllByRole('link', { name: /^Voltar à chamada da nota/ })).toHaveLength(2)
    }
    expect(screen.getByRole('region', { name: 'Alemão' })).toHaveTextContent('Autorin 2021, 6 und die1 kleinen Musterfiguren mit Kind fehlen')
  })

  it('o link para o segundo trecho chega à parte dele', async () => {
    abrir(T2)
    await screen.findByRole('region', { name: 'Português' })
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-trecho', T2))
    expect(document.activeElement).toHaveClass('ler-parte', 'ler-linha-alvo')
  })
})
