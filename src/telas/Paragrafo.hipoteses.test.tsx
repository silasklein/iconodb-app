/**
 * Segunda passada do GGG, Tarefa 5 (decisão 115, q8): na página do §, o alemão marca as citações das hipóteses que têm
 * `passage_id` num trecho (ou numa nota) do §, com a âncora da leitura do IPIAO (o pontilhado, a prévia com mouse); o toque
 * leva à página da figura com a hipótese aberta. Sobre o pacote sintético: o TESTEG tem, no § 2, «zeigen einen Testlöwen»
 * (HY-900201, pré-iconográfica, sobre a fig. 1a = F200001) e «seine Rückseite» (HY-900202, iconográfica, fig. 1b = CA00004)
 * no primeiro trecho; «Die Testgravur beider Probesiegel ist flach» (HY-900205, iconológica, 1a) e «der Probestern fehlt»
 * (HY-900203, sobre o elemento «estrela de prova» da 1b) no segundo; e, na nota 2, «Probenote zur Testgravur» (HY-900204,
 * 1b) e «zur Testgravur, erfunden» (HY-900206, 1a), que se cruzam: uma marca só, cuja prévia lista as duas (decisão 116, a9;
 * Tarefa 5b). Os §§ 1 e 3 não têm hipótese. Tudo inventado.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { ROTA_DO_PARAGRAFO } from '../banco/paragrafos'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { aVista } from '../test/textoAVista'
import type { Hipotese, ParagrafoDetalhe } from '../banco/tipos'
import { esquecerAbaDoCelular, hipotesesDoParagrafo, Paragrafo } from './Paragrafo'
import { esquecerLinguasDaMemoria } from './textoDoParagrafo'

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
        <Route path={ROTA_DO_PARAGRAFO} element={<Paragrafo />} />
        <Route path="*" element={<Outra />} />
      </Routes>
      <Local />
    </MemoryRouter>,
  )
}

const titulo = () => screen.findByRole('heading', { level: 1, name: /^TESTEG § \d+$/ })
const coluna = (nome: string) => screen.getByRole('region', { name: nome })
/** O alemão à vista: no computador, aberto ao lado (lembrado no aparelho); no celular, a aba DE. */
async function alemao(aparelho: 'celular' | 'computador') {
  await titulo()
  if (aparelho === 'celular') await userEvent.click(screen.getByRole('tab', { name: /Alemão|DE/ }))
  return coluna('Alemão')
}
/** As marcas das citações: o link (uma hipótese) ou o botão (várias, decisão 116, a9). */
const ancoras = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.ancora')]

describe('as citações das hipóteses na coluna alemã do § (q8)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  afterEach(() => {
    instalarMatchMedia(375)
    localStorage.clear()
    esquecerLinguasDaMemoria()
    esquecerAbaDoCelular()
  })

  describe.each([
    ['celular', 375],
    ['computador', 1280],
  ] as const)('%s', (aparelho, largura) => {
    beforeEach(() => {
      instalarMatchMedia(largura)
      localStorage.setItem('iconodb:paragrafo-linguas', JSON.stringify({ de: true, en: false }))
    })

    it('marca a citação no trecho alemão', async () => {
      abrir('/paragrafo/TESTEG/2')
      const de = await alemao(aparelho)
      const marcas = ancoras(de)
      expect(marcas.map((a) => [a.dataset.hipotese, a.querySelector(':scope > span[data-b]')?.textContent ?? a.firstChild?.textContent])).toEqual([
        ['HY-900201', 'zeigen einen Testlöwen'],
        ['HY-900202', 'seine Rückseite'],
        ['HY-900205', 'Die Testgravur beider Probesiegel ist flach'],
        ['HY-900203', 'der Probestern fehlt'],
        // as duas citações da nota que se cruzam: uma marca só, a união, com as duas
        ['HY-900204', 'Probenote zur Testgravur, erfunden'],
      ])
      expect(marcas.at(-1)).toHaveAttribute('data-hipoteses', 'HY-900204 HY-900206')
      // o nome acessível diz o nível e a certeza, como na leitura do IPIAO
      expect(within(de).getByRole('link', { name: 'zeigen einen Testlöwen, hipótese: pré-iconográfico, afirmada' })).toBeInTheDocument()
      expect(within(de).getByRole('link', { name: 'seine Rückseite, hipótese: iconográfico, provável' })).toBeInTheDocument()
      // o texto do trecho continua inteiro (as marcas não comem nada; a nota do leitor de tela fica de fora)
      expect(aVista(de)).toHaveTextContent('Zwei Probesiegel aus Maḥteṣ Teste zeigen einen Testlöwen (Abb. 1a) und seine Rückseite (Abb. 1b); vgl. Pl. 3.')
      // a nota também (a figura citada na nota do mesmo §)
      const nota = within(de).getByRole('list', { name: 'Notas' })
      expect(ancoras(nota).map((a) => a.dataset.hipoteses)).toEqual(['HY-900204 HY-900206'])
      expect(within(nota).getByRole('button', { name: /^Probenote zur Testgravur, erfunden, 2 hipóteses: pré-iconográfico, afirmada; iconográfico, provável$/ })).toBeInTheDocument()
      // o português não muda: nenhuma marca de hipótese
      if (aparelho === 'computador') expect(ancoras(coluna('Português'))).toEqual([])
    })

    it('a hipótese iconológica; o § 3, sem hipótese, sem marca', async () => {
      abrir('/paragrafo/TESTEG/2')
      const de = await alemao(aparelho)
      expect(within(de).getByRole('link', { name: 'Die Testgravur beider Probesiegel ist flach, hipótese: iconológico, possível' })).toHaveAttribute(
        'href',
        '/item/F200001?hipotese=HY-900205',
      )
      await userEvent.click(within(screen.getByRole('navigation', { name: '§§ vizinhos' })).getByRole('link', { name: '§ 3' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'TESTEG § 3' })).toBeInTheDocument()
      await waitFor(() => expect(coluna('Alemão')).toHaveTextContent('Ein Testskarabäus'))
      expect(ancoras(coluna('Alemão'))).toEqual([])
    })

    it('o toque abre a figura certa, com a hipótese aberta e a origem do §', async () => {
      abrir('/paragrafo/TESTEG/2')
      const de = await alemao(aparelho)
      const [h1, h2, h3] = ['HY-900201', 'HY-900202', 'HY-900203'].map((id) => de.querySelector<HTMLAnchorElement>(`a.ancora[data-hipotese="${id}"]`))
      expect(h1).toHaveAttribute('href', '/item/F200001?hipotese=HY-900201')
      expect(h2).toHaveAttribute('href', '/item/CA00004?hipotese=HY-900202')
      // a hipótese sobre um elemento vai à figura do elemento
      expect(h3).toHaveAttribute('href', '/item/CA00004?hipotese=HY-900203')
      await userEvent.click(h2!)
      expect(local()).toBe('/item/CA00004?hipotese=HY-900202')
      expect(estado()).toMatchObject({ voltar: { rotulo: 'TESTEG § 2', caminho: '/paragrafo/TESTEG/2' } })
    })

    it('as citações que se cruzam (a nota 2): o toque abre a prévia com as duas, cada uma com o link à sua figura', async () => {
      abrir('/paragrafo/TESTEG/2')
      const de = await alemao(aparelho)
      const marca = within(de).getByRole('button', { name: /^Probenote zur Testgravur, erfunden, 2 hipóteses/ })
      expect(marca).toHaveAttribute('aria-expanded', 'false')
      await userEvent.click(marca)
      // o toque não sai da página: abre a prévia
      expect(local()).toBe('/paragrafo/TESTEG/2')
      expect(marca).toHaveAttribute('aria-expanded', 'true')
      const previa = within(de).getByRole('group', { name: 'As 2 hipóteses deste trecho' })
      expect(previa).not.toHaveTextContent(/no mesmo trecho/)
      expect(previa).toHaveTextContent('Escolha a hipótese para abrir a figura')
      const [l1, l2] = within(previa).getAllByRole('link')
      expect(l1).toHaveTextContent('Pré-iconográfico · afirmada')
      expect(l1).toHaveTextContent('Sobre TESTEG: 1b')
      expect(l1).toHaveAttribute('href', '/item/CA00004?hipotese=HY-900204')
      expect(l2).toHaveTextContent('Iconográfico · provável')
      expect(l2).toHaveTextContent('Sobre TESTEG: 1a')
      expect(l2).toHaveAttribute('href', '/item/F200001?hipotese=HY-900206')
      await userEvent.click(l2!)
      expect(local()).toBe('/item/F200001?hipotese=HY-900206')
      expect(estado()).toMatchObject({ voltar: { rotulo: 'TESTEG § 2', caminho: '/paragrafo/TESTEG/2' } })
    })
  })

  it('com mouse, passar pela citação abre a prévia da leitura: o nível e a figura (ou o elemento dela) de que fala', async () => {
    instalarMatchMedia(1280, { hover: true })
    localStorage.setItem('iconodb:paragrafo-linguas', JSON.stringify({ de: true, en: false }))
    abrir('/paragrafo/TESTEG/2')
    const de = await alemao('computador')
    const [h1, h3] = ['HY-900201', 'HY-900203'].map((id) => de.querySelector<HTMLAnchorElement>(`a.ancora[data-hipotese="${id}"]`))
    await userEvent.hover(h1!)
    const previa = h1!.querySelector('.ancora-previa')!
    expect(previa).toHaveTextContent('Pré-iconográfico · afirmada')
    expect(previa).toHaveTextContent('Sobre TESTEG: 1a')
    expect(previa).toHaveTextContent('Clique no trecho para abrir a figura')
    await userEvent.unhover(h1!)
    await userEvent.hover(h3!)
    expect(h3!.querySelector('.ancora-previa')).toHaveTextContent('Sobre estrela de prova (TESTEG: 1b)')
  })

  it('sem hipóteses a página não muda (o § 1, com o alemão aberto)', async () => {
    instalarMatchMedia(1280)
    localStorage.setItem('iconodb:paragrafo-linguas', JSON.stringify({ de: true, en: true }))
    const { container } = abrir('/paragrafo/TESTEG/1')
    await alemao('computador')
    expect(ancoras(container)).toEqual([])
    // os ids do useId dependem da ordem dos testes: fora da foto
    expect(container.innerHTML.replace(/_r_[0-9a-z]+_/g, '_id_')).toMatchSnapshot()
  })

  describe('hipotesesDoParagrafo (as âncoras, os destinos e a prévia)', () => {
    const hipotese = (id: string, extra: Partial<Hipotese> = {}): Hipotese =>
      ({
        id,
        nivel: 'iconographic',
        modalidade: 'probable',
        passagemId: 'PA-X-§5-txt-1',
        citacao: 'Probe',
        citacaoInicio: 3,
        citacaoFim: 8,
        termos: [],
        alvo: { tipo: 'item', id: 'X-0001a', numero: 'CA00009', itemId: 'X-0001a', rotulo: null },
        ...extra,
      }) as Hipotese
    const p = (hipoteses: Hipotese[]) =>
      ({ sigla: 'X', referencias: [{ itemId: 'X-0001a', objeto: 'CA00009', numero: 1, sufixo: 'a' }], figuras: [], hipoteses }) as unknown as ParagrafoDetalhe

    it('sem hipótese: null (a página fica como antes)', () => {
      expect(hipotesesDoParagrafo(p([]), new Map())).toBeNull()
    })

    it('a âncora pelo trecho, o destino com a hipótese, o termo na forma em uso e a figura (ou o elemento) de que fala', () => {
      const h = hipotesesDoParagrafo(
        p([
          hipotese('HY-1', { termos: [{ glId: 'GL-1', pt: 'leão', de: 'Löwe' }] }),
          hipotese('HY-2', { alvo: { tipo: 'element', id: 'EL-1', numero: 'CA00009', itemId: 'X-0001a', rotulo: 'estrela' }, passagemId: 'PA-X-§5-nota-1' }),
        ]),
        new Map([['GL-1', 'leão-de-prova']]),
      )!
      expect(h.ancoras.get('PA-X-§5-txt-1')).toEqual([{ hipoteseId: 'HY-1', glId: 'GL-1', inicio: 3, fim: 8, nivel: 'iconographic', modalidade: 'probable' }])
      expect(h.ancoras.get('PA-X-§5-nota-1')!.map((a) => a.hipoteseId)).toEqual(['HY-2'])
      expect(h.destino('HY-1')).toBe('/item/CA00009?hipotese=HY-1')
      expect(h.resumo('HY-1')).toEqual({ termo: 'leão-de-prova', sobre: 'X: 1a' })
      expect(h.resumo('HY-2')).toEqual({ termo: null, sobre: 'estrela (X: 1a)' })
    })

    it('a hipótese sem figura (sem objeto) ou sem citação não vira âncora', () => {
      const semFigura = hipotese('HY-1', { alvo: { tipo: 'item', id: 'Y', numero: null, itemId: null, rotulo: null } })
      const semCitacao = hipotese('HY-2', { citacaoInicio: null })
      expect(hipotesesDoParagrafo(p([semFigura, semCitacao]), new Map())).toBeNull()
    })
  })
})
