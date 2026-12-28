/**
 * Tarefa 23 da Nunn: a página de leitura do livro em capítulos (tela 1 e as variantes 1b e 1c) e os títulos das partes do
 * IPIAO (tela 6), sobre o pacote sintético. O `TESTEN` faz as vezes da Nunn: a seção `K2.B.III.2` («Kap. 2 · B. III. 2»,
 * «2. Musterfiguren mit Kind») tem dois trechos, as notas 1 e 2 do capítulo, as menções «Tf. 9,1-2» e «Nr. 12», a remissão ao
 * § 2 do TESTEG e uma correção de leitura; o selo G 12 tem a prancha «Tf. 44,12», o 13a não tem figura. No `TESTE`, a p. 3
 * tem dois trechos de partes diferentes («1. Die ersten Testfunde», «2. Die Gruppenordnung»). Tudo inventado.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import { esquecerPreferenciasDaMemoria } from '../leitura/preferencias'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DA_ENTRADA, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path={ROTA_DA_LEITURA_DA_ENTRADA} element={<Leitura />} />
      </Routes>
    </MemoryRouter>,
  )
}

const titulo = (nome: string | RegExp) => screen.findByRole('heading', { level: 1, name: nome })
const SECAO = rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1')

describe('a leitura da Nunn e os títulos das partes do IPIAO (Tarefa 23 da Nunn)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  afterEach(() => {
    instalarMatchMedia(375)
    localStorage.clear()
    esquecerPreferenciasDaMemoria()
    esquecerAbaDaLeitura()
  })

  describe.each([
    ['celular', 375],
    ['computador', 1280],
  ] as const)('%s', (_, largura) => {
    beforeEach(() => instalarMatchMedia(largura))

    it('a seção (tela 1): a trilha em português, «Kap. 2 · B. III. 2» com «Seção», o título da seção abaixo, as setas curtas e a meta', async () => {
      abrir(SECAO)
      expect(await titulo('Kap. 2 · B. III. 2')).toBeInTheDocument()
      expect(screen.getByText('Seção', { selector: '.ler-tipo' })).toBeInTheDocument()
      expect(screen.getByText('2. Figuras-modelo com criança', { selector: '.ler-subtitulo' })).toBeInTheDocument()
      const trilha = screen.getByTestId('paragrafo-caminho')
      expect(trilha).toHaveTextContent('TESTEN · 2. As terracotas-modelo › B. Os tipos-modelo › III. Figuras-modelo sentadas')
      expect(within(trilha).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
        '/grupo/GR-TESTEN-01',
        '/grupo/GR-TESTEN-01-02',
        rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1'),
      ])
      const setas = screen.getByRole('navigation', { name: 'Passos vizinhos' })
      expect(within(setas).getByRole('link', { name: 'Anterior: B. III. 1' })).toBeInTheDocument()
      expect(within(setas).getByRole('link', { name: 'Seguinte: B. III. 3' })).toBeInTheDocument()
      expect(screen.getByTestId('ler-meta')).toHaveTextContent(/^pp\. 47–48 · seção 2 de 3 de «III\. Figuras-modelo sentadas» · ler do começo$/)
      const pe = screen.getByRole('navigation', { name: 'Passo anterior e seguinte' })
      expect(within(pe).getByText('← B. III. 1')).toBeInTheDocument()
      // as figuras citadas: só as que a seção cita (as menções do livro)
      expect(within(screen.getByRole('region', { name: 'Figuras citadas' })).getAllByRole('link')).toHaveLength(3)
    })

    it('o texto: as menções do livro em negrito como links, a remissão ao § do outro livro, as chamadas e as notas do capítulo', async () => {
      abrir(SECAO)
      await titulo('Kap. 2 · B. III. 2')
      const pt = screen.getByRole('region', { name: 'Português' })
      // o intervalo é um link só, que abre a folha com as peças dele (passo 2 do plano geral, 23/12/2026)
      const tf = within(pt).getByRole('button', { name: 'Ver as peças de TESTEN: pr. 9,1–2 (2 peças)' })
      expect(tf).toHaveClass('paragrafo-fig-proprio')
      expect(within(pt).getByRole('link', { name: 'Nr. 12' })).toHaveClass('paragrafo-fig-proprio')
      const rem = within(pt).getByRole('link', { name: 'Autorin 2021, 6' })
      expect(rem).toHaveAttribute('href', '/paragrafo/TESTEG/2')
      expect(rem).not.toHaveClass('paragrafo-fig-proprio')
      // a chamada da nota em <sup>, com o número; a nota volta à chamada
      const chamada = within(pt).getByRole('link', { name: 'nota 1' })
      expect(chamada.querySelector('sup')).toHaveTextContent('1')
      expect(within(pt).getByRole('heading', { name: 'Notas' })).toBeInTheDocument()
      const notas = within(pt).getAllByRole('listitem')
      expect(notas.map((li) => li.textContent)).toEqual([expect.stringMatching(/^1Musterfrau 1995, 44\. A cor/), expect.stringMatching(/^2Cf\. abaixo/)])
      expect(within(notas[0]!).getByRole('link', { name: 'Voltar à chamada da nota 1' })).toBeInTheDocument()
    })

    it('a seção sem tradução do título fica com o título alemão (lang de); a seção com a Abb. tem a «Legenda»', async () => {
      const { unmount } = abrir(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.3-txt-1'))
      await titulo('Kap. 2 · B. III. 3')
      expect(screen.getByText('3. Musterfiguren auf dem Thron', { selector: '.ler-subtitulo' })).toHaveAttribute('lang', 'de')
      unmount()
      abrir(rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.A-txt-1'))
      await titulo('Kap. 2 · A')
      expect(screen.getByText('A. A fabricação-modelo', { selector: '.ler-subtitulo' })).toBeInTheDocument()
      // a irmã «B» só tem subseções, e conta também
      expect(screen.getByTestId('ler-meta')).toHaveTextContent(/^p\. 41 · seção 1 de 2 de «2\. As terracotas-modelo»$/)
      const pt = screen.getByRole('region', { name: 'Português' })
      expect(within(pt).getByText('Legenda', { selector: '.ler-rotulo' })).toBeInTheDocument()
      expect(within(pt).getAllByRole('link', { name: 'Abb. 1' }).length).toBeGreaterThan(0)
    })

    it('a entrada G (tela 1b): o título pelo apelido, a trilha com o bloco, a meta do bloco, a prancha na imagem, as medidas com a escala', async () => {
      abrir(rotaDaEntrada('TESTEN', 'G12'))
      expect(await titulo('TESTEN Gl. 12')).toBeInTheDocument()
      expect(screen.getByText('Entrada do catálogo', { selector: '.ler-tipo' })).toBeInTheDocument()
      expect(screen.getByTestId('paragrafo-caminho')).toHaveTextContent('TESTEN · 3. A glíptica-modelo › C. Catálogo-modelo › A. I. 1. O primeiro grupo-modelo')
      expect(screen.getByTestId('ler-meta')).toHaveTextContent(/^p\. 118 · entrada 1 de 3 do bloco «A\. I\. 1» \(Gl\. 12–13a\)$/)
      expect(screen.getByText('TESTEN pr. 44,12', { selector: '.ler-peca-imagem small' })).toBeInTheDocument()
      const pt = screen.getByRole('region', { name: 'Português' })
      expect(within(pt).getByText('Medidas')).toBeInTheDocument()
      expect(within(pt).getByText('(prancha 2:1)', { selector: '.medida-escala' })).toBeInTheDocument()
      expect(within(pt).getByText(/1,9 × 1,4 × 0,6 cm/)).toBeInTheDocument()
      expect(within(screen.getByRole('navigation', { name: 'Passos vizinhos' })).getByRole('link', { name: 'Seguinte: TESTEN Gl. 13' })).toBeInTheDocument()
    })

    it('a entrada sem figura no livro (tela 1c): o painel tracejado no lugar da imagem, e «Abrir a ficha completa» continua', async () => {
      abrir(rotaDaEntrada('TESTEN', 'G13a'))
      expect(await titulo('TESTEN Gl. 13a')).toBeInTheDocument()
      const painel = document.querySelector('.ler-peca-sem-figura')!
      expect(painel).toHaveTextContent('Sem figura no livro')
      expect(painel).toHaveTextContent('O catálogo descreve esta peça só em texto.')
      expect(screen.queryByRole('link', { name: /A peça de TESTEN Gl\. 13a/ })).toBeNull()
      expect(screen.getByRole('link', { name: 'Abrir a ficha completa' })).toBeInTheDocument()
    })

    it('o IPIAO sem grupo (tela 6): a parte na trilha e o título da parte que começa no meio da página, no português', async () => {
      abrir(rotaDoTrecho('TESTE', 'PA-TESTE-I.S.3-txt-1'))
      expect(await titulo('TESTE I, p. 3')).toBeInTheDocument()
      const trilha = screen.getByTestId('paragrafo-caminho')
      expect(trilha).toHaveTextContent('TESTE I · Introdução geral de teste › II. Sobre a história de teste')
      expect(within(trilha).queryAllByRole('link')).toEqual([])
      const pt = screen.getByRole('region', { name: 'Português' })
      expect(within(pt).getByRole('heading', { level: 2, name: '2. A ordem dos grupos' })).toBeInTheDocument()
    })
  })

  describe('computador: DE | PT', () => {
    beforeEach(() => instalarMatchMedia(1280))

    it('a seção: o alemão com a fonte e as páginas, a chave das correções de leitura e o cartão; as notas nas duas línguas', async () => {
      abrir(SECAO)
      await titulo('Kap. 2 · B. III. 2')
      const de = screen.getByRole('region', { name: 'Alemão' })
      expect(within(de).getByText('TESTEN 2000, pp. 47–48')).toBeInTheDocument()
      expect(within(de).getAllByRole('listitem')).toHaveLength(2)
      expect(within(de).getByRole('button', { name: 'Ver as peças de TESTEN: pr. 9,1–2 (2 peças)' })).toHaveClass('paragrafo-fig-proprio')
      const chave = within(de).getByRole('switch', { name: /Mostrar o que foi corrigido/ })
      await userEvent.click(chave)
      await userEvent.click(within(de).getByRole('button', { name: 'Musterfiguren' }))
      expect(await screen.findByRole('dialog', { name: 'O que foi lido' })).toHaveTextContent('Musterfignren')
      expect(within(screen.getByRole('region', { name: 'Português' })).getByText('tradução automática')).toBeInTheDocument()
    })

    it('o IPIAO: o título da parte nas duas colunas, em alemão e em português', async () => {
      abrir(rotaDoTrecho('TESTE', 'PA-TESTE-I.S.3-txt-1'))
      await titulo('TESTE I, p. 3')
      expect(within(screen.getByRole('region', { name: 'Alemão' })).getByRole('heading', { level: 2, name: '2. Die Gruppenordnung' })).toBeInTheDocument()
      expect(within(screen.getByRole('region', { name: 'Português' })).getByRole('heading', { level: 2, name: '2. A ordem dos grupos' })).toBeInTheDocument()
    })
  })

  describe('celular: as abas PT · DE', () => {
    beforeEach(() => instalarMatchMedia(375))

    it('a seção abre no PT sem o cabeçalho; DE mostra o alemão e as notas dele', async () => {
      abrir(SECAO)
      await titulo('Kap. 2 · B. III. 2')
      expect(screen.queryByRole('region', { name: 'Alemão' })).toBeNull()
      await userEvent.click(screen.getByRole('tab', { name: 'DE' }))
      await waitFor(() => expect(screen.getByRole('region', { name: 'Alemão' })).toBeInTheDocument())
      const de = screen.getByRole('region', { name: 'Alemão' })
      expect(within(de).getAllByRole('listitem')[0]).toHaveTextContent(/^1Musterfrau 1995, 44\. Die Farbe/)
    })
  })
})
