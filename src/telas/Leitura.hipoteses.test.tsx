/**
 * Segunda passada da Nunn, Tarefa 4 (decisão 119, n8): na seção do livro em capítulos, o alemão marca as citações das
 * hipóteses que têm `passage_id` num trecho (ou numa nota do capítulo que a seção chama), com o mesmo componente e o mesmo
 * visual do § do GGG (a âncora da leitura do IPIAO; uma marca por trecho de citações que se cruzam, decisão 116, a9); o
 * toque leva à página da peça com a hipótese aberta. Sobre o pacote sintético: o TESTEN tem, na seção K2.B.III.2, «vgl.
 * Musterglyptik» (HY-900301, iconográfica, sobre o selo Gl. 12 = PE00004) no 1º trecho; «Die Musterfiguren mit Kind fehlen
 * im Hinterland» (HY-900302, iconológica, Tf. 9,2 = PE00002) e «fehlen im Hinterland; sie bleiben eine Gruppe der
 * Musterküste» (HY-900303, pré-iconográfica, Tf. 9,1 = PE00001), que se cruzam, no 2º; e «Die Farbe der Musterfigur ist
 * heute verblasst» (HY-900304, Tf. 9,1) na nota 1 do capítulo. As outras seções não têm hipótese. Tudo inventado.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { esquecerPreferenciasDaMemoria } from '../leitura/preferencias'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { aVista } from '../test/textoAVista'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DA_ENTRADA, ROTA_DA_LEITURA_DO_TRECHO } from './Leitura'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function Local() {
  const { pathname, search, state } = useLocation()
  return <output data-testid="local" data-state={JSON.stringify(state ?? null)}>{`${pathname}${search}`}</output>
}
const local = () => screen.getByTestId('local').textContent
const estado = () => JSON.parse(screen.getByTestId('local').dataset.state!) as unknown

function Outra() {
  const { pathname } = useLocation()
  return <h1>Outra {pathname}</h1>
}

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path={ROTA_DA_LEITURA_DA_ENTRADA} element={<Leitura />} />
        <Route path="*" element={<Outra />} />
      </Routes>
      <Local />
    </MemoryRouter>,
  )
}

const SECAO = rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1')
const SEM_HIPOTESE = rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.1-txt-1')
const coluna = (nome: string) => screen.getByRole('region', { name: nome })
/** O alemão à vista: no computador, aberto ao lado (o padrão da leitura, q2 A); no celular, a aba DE. */
async function alemao(aparelho: 'celular' | 'computador', titulo = 'Kap. 2 · B. III. 2') {
  await screen.findByRole('heading', { level: 1, name: titulo })
  if (aparelho === 'celular') await userEvent.click(screen.getByRole('tab', { name: 'DE' }))
  await waitFor(() => expect(coluna('Alemão')).toBeInTheDocument())
  return coluna('Alemão')
}
/** As marcas das citações: o link (uma hipótese) ou o botão (várias, decisão 116, a9). */
const ancoras = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.ancora')]

describe('as citações das hipóteses na seção do livro em capítulos (segunda passada da Nunn, n8)', () => {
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
  ] as const)('%s', (aparelho, largura) => {
    beforeEach(() => instalarMatchMedia(largura))

    it('marca a citação na seção', async () => {
      abrir(SECAO)
      const de = await alemao(aparelho)
      const marcas = ancoras(de)
      expect(marcas.map((a) => [a.dataset.hipotese, a.querySelector(':scope > span[data-b]')?.textContent ?? a.firstChild?.textContent])).toEqual([
        ['HY-900301', 'vgl. Musterglyptik'],
        // as duas citações do 2º trecho que se cruzam: uma marca só, a união, com as duas
        ['HY-900302', 'Die Musterfiguren mit Kind fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste'],
        // a nota do capítulo que a seção chama
        ['HY-900304', 'Die Farbe der Musterfigur ist heute verblasst'],
      ])
      expect(marcas[1]).toHaveAttribute('data-hipoteses', 'HY-900302 HY-900303')
      // o mesmo componente do §: a classe do trecho e o nome acessível com o nível e a certeza
      expect(marcas[0]!.closest('.paragrafo-trecho')).toHaveClass('com-hipoteses')
      expect(within(de).getByRole('link', { name: 'vgl. Musterglyptik, hipótese: iconográfico, provável' })).toBeInTheDocument()
      expect(
        within(de).getByRole('button', { name: /^Die Musterfiguren mit Kind fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste, 2 hipóteses: iconológico, possível; pré-iconográfico, afirmada$/ }),
      ).toBeInTheDocument()
      const notas = within(de).getByRole('list', { name: 'Notas' })
      expect(within(notas).getByRole('link', { name: 'Die Farbe der Musterfigur ist heute verblasst, hipótese: pré-iconográfico, afirmada' })).toBeInTheDocument()
      // o texto continua inteiro, e as menções do livro, a remissão e as chamadas continuam links
      // (a chamada em <sup>, com o número)
      expect(aVista(de)).toHaveTextContent('auf dem Schoß (Tf. 9,1-2); vgl. Musterglyptik Nr. 12 und Autorin 2021, 6.1Die Musterfiguren mit Kind fehlen im Hinterland; sie bleiben eine Gruppe der Musterküste.2Notas')
      expect(aVista(de)).toHaveTextContent('1Musterfrau 1995, 44. Die Farbe der Musterfigur ist heute verblasst.2Vgl.')
      expect(within(de).getByRole('button', { name: 'Ver as peças de TESTEN: Tf. 9,1–2 (2 peças)' })).toHaveClass('paragrafo-fig-proprio')
      expect(within(de).getByRole('link', { name: 'Nr. 12' })).toHaveClass('paragrafo-fig-proprio')
      expect(within(de).getByRole('link', { name: 'Autorin 2021, 6' })).toHaveAttribute('href', '/paragrafo/TESTEG/2')
      expect(within(de).getByRole('link', { name: 'nota 1' })).toBeInTheDocument()
      // o português não muda: nenhuma marca
      if (aparelho === 'computador') expect(ancoras(coluna('Português'))).toEqual([])
    })

    it('sem hipóteses a seção não muda', async () => {
      abrir(SEM_HIPOTESE)
      const de = await alemao(aparelho, 'Kap. 2 · B. III. 1')
      expect(ancoras(de)).toEqual([])
      expect(de.querySelector('.com-hipoteses')).toBeNull()
    })

    it('o toque abre a peça certa', async () => {
      abrir(SECAO)
      const de = await alemao(aparelho)
      const [h1, h4] = ['HY-900301', 'HY-900304'].map((id) => de.querySelector<HTMLAnchorElement>(`a.ancora[data-hipotese="${id}"]`))
      expect(h1).toHaveAttribute('href', '/item/PE00004?hipotese=HY-900301')
      expect(h4).toHaveAttribute('href', '/item/PE00001?hipotese=HY-900304')
      await userEvent.click(h1!)
      expect(local()).toBe('/item/PE00004?hipotese=HY-900301')
      expect(estado()).toMatchObject({ voltar: { rotulo: 'Kap. 2 · B. III. 2', caminho: SECAO } })
    })

    it('as citações que se cruzam: o toque abre a prévia com as duas, cada uma com o link à sua peça', async () => {
      abrir(SECAO)
      const de = await alemao(aparelho)
      const marca = within(de).getByRole('button', { name: /, 2 hipóteses: / })
      await userEvent.click(marca)
      expect(local()).toBe(SECAO)
      expect(marca).toHaveAttribute('aria-expanded', 'true')
      const previa = within(de).getByRole('group', { name: 'As 2 hipóteses deste trecho' })
      const [l1, l2] = within(previa).getAllByRole('link')
      // a peça como o livro a imprime (o rótulo das figuras citadas)
      expect(l1).toHaveTextContent('Iconológico · possível')
      expect(l1).toHaveTextContent('Sobre TESTEN Tf. 9,2')
      expect(l1).toHaveAttribute('href', '/item/PE00002?hipotese=HY-900302')
      expect(l2).toHaveTextContent('Pré-iconográfico · afirmada')
      expect(l2).toHaveTextContent('Sobre TESTEN Tf. 9,1')
      await userEvent.click(l2!)
      expect(local()).toBe('/item/PE00001?hipotese=HY-900303')
      expect(estado()).toMatchObject({ voltar: { rotulo: 'Kap. 2 · B. III. 2', caminho: SECAO } })
    })
  })

  it('com mouse, passar pela citação abre a prévia: o nível e a peça de que fala, como o livro a imprime', async () => {
    instalarMatchMedia(1280, { hover: true })
    abrir(SECAO)
    const de = await alemao('computador')
    const h1 = de.querySelector<HTMLAnchorElement>('a.ancora[data-hipotese="HY-900301"]')!
    await userEvent.hover(h1)
    const previa = h1.querySelector('.ancora-previa')!
    expect(previa).toHaveTextContent('Iconográfico · provável')
    expect(previa).toHaveTextContent('Sobre TESTEN Gl. 12')
    expect(previa).toHaveTextContent('Clique no trecho para abrir a figura')
  })

  it('sem hipóteses a seção não muda: o desenho do alemão e do português é o de antes', async () => {
    instalarMatchMedia(1280)
    const { container } = abrir(SEM_HIPOTESE)
    await alemao('computador', 'Kap. 2 · B. III. 1')
    // os ids do useId dependem da ordem dos testes: fora da foto (gravada antes da mudança, com o código de antes)
    expect(container.querySelector('.ler-linguas')!.outerHTML.replace(/_r_[0-9a-z]+_/g, '_id_')).toMatchSnapshot()
  })
})

describe('a hipótese da seção sobre uma peça que a seção não cita (revisão final da segunda passada da Nunn, M1)', () => {
  // na Nunn, a hipótese da seção do tipo-pai fala de uma figura de subtipo (regra s2), que a seção não cita; no pacote
  // sintético, a HY-900304 (na nota 1) passa a falar da figura K 7 (Tf. 89,7 = PE00003), que a seção K2.B.III.2 não cita
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE pub_TESTEN.hypothesis SET target_id = 'TESTEN-K007' WHERE id = 'HY-900304'")
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  afterEach(() => {
    instalarMatchMedia(375)
    localStorage.clear()
    esquecerPreferenciasDaMemoria()
    esquecerAbaDaLeitura()
  })

  it('a prévia diz a peça como o livro a imprime, não o número do objeto; o toque abre a peça', async () => {
    instalarMatchMedia(1280, { hover: true })
    abrir(SECAO)
    const de = await alemao('computador')
    const h4 = de.querySelector<HTMLAnchorElement>('a.ancora[data-hipotese="HY-900304"]')!
    expect(h4).toHaveAttribute('href', '/item/PE00003?hipotese=HY-900304')
    await userEvent.hover(h4)
    const previa = h4.querySelector('.ancora-previa')!
    expect(previa).toHaveTextContent('Sobre TESTEN Tf. 89,7')
    expect(previa).not.toHaveTextContent('PE00003')
  })
})

