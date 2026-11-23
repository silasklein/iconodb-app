/**
 * Tarefa 25a da Nunn (conferência com o pacote real): o achado «do texto» do livro em capítulos. Antes, sem § (o livro não tem
 * §§), a marca dizia «pelo crédito; nenhum § diz o lugar» também quando o lugar vinha da linha do achado da entrada do catálogo
 * ou de uma seção, e a página do sítio explicava «não de um campo do catálogo». Agora a marca diz de onde veio e leva ao passo
 * da leitura: «na entrada TESTEN Gl. 12» (a afirmação com o localizador `TESTEN-G0012#3`, sem trecho) ou «em Kap. 2 · B. III. 2»
 * (a afirmação com o trecho da seção, banco de escrita). O tirado do crédito (sem trecho nem localizador) diz «pelo crédito», e,
 * num livro sem §§, fala do texto do capítulo, não de um § (Tarefa 25b).
 * O `TESTEN` faz as vezes da Nunn: `PE00004` é o G 12, achado no sítio TESTEN-10 «Tell Musterhügel». Tudo inventado.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { item, resumosDosItens } from '../banco/consultas'
import { rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import { EXPLICACAO_DO_CREDITO_NO_CAPITULO, EXPLICACAO_DO_TEXTO, EXPLICACAO_DO_TEXTO_NO_CAPITULO, explicacaoDoTexto } from '../item/Figura'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

afterEach(() => instalarMatchMedia(375))

const ENTRADA = rotaDaEntrada('TESTEN', 'G12')
const SECAO = 'PA-TESTEN-K2.B.III.2-txt-1'

function abrirItem(numero: string) {
  return render(
    <MemoryRouter initialEntries={[`/item/${numero}`]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function cartaoDoSitio() {
  renderizarRota('/sitio/TESTEN-10')
  const secao = await screen.findByRole('region', { name: 'Objetos deste sítio' })
  await within(secao).findByRole('link', { name: /PE00004/ })
  return secao
}

async function cartaoDoPonto() {
  instalarMatchMedia(1280, { hover: true })
  renderizarRota('/sitios')
  await screen.findByRole('group', { name: 'Mapa dos sítios' })
  await userEvent.click(await screen.findByRole('button', { name: /^Tell Musterhügel, / }))
  const cartao = await screen.findByRole('dialog', { name: 'Sítio selecionado: Tell Musterhügel' })
  return within(cartao).findByRole('list', { name: 'Objetos de Tell Musterhügel' })
}

describe('a explicação da marca (explicacaoDoTexto)', () => {
  it('a do livro em parágrafos, a do livro em capítulos, as duas, ou nada', () => {
    const doParagrafo = { sigla: 'TESTEG', trechoId: 't', paragrafo: 3 }
    const doCapitulo = { sigla: 'TESTEN', trechoId: null, paragrafo: null, noCapitulo: { tipo: 'entrada' as const, titulo: 'TESTEN Gl. 12', rota: ENTRADA } }
    expect(explicacaoDoTexto([undefined, doParagrafo])).toBe(EXPLICACAO_DO_TEXTO)
    expect(explicacaoDoTexto([doCapitulo])).toBe(EXPLICACAO_DO_TEXTO_NO_CAPITULO)
    expect(explicacaoDoTexto([doCapitulo, doParagrafo])).toBe(`${EXPLICACAO_DO_TEXTO} ${EXPLICACAO_DO_TEXTO_NO_CAPITULO}`)
    expect(explicacaoDoTexto([undefined])).toBeNull()
    // o tirado só do crédito no livro em capítulos (Tarefa 25b): a linha fala do texto do capítulo, não de um §
    const doCredito = { sigla: 'TESTEN', trechoId: null, paragrafo: null, emCapitulos: true as const }
    expect(explicacaoDoTexto([doCredito])).toBe(EXPLICACAO_DO_CREDITO_NO_CAPITULO)
    expect(EXPLICACAO_DO_CREDITO_NO_CAPITULO).not.toContain('§')
    expect(EXPLICACAO_DO_CREDITO_NO_CAPITULO).toContain('texto do capítulo')
    expect(explicacaoDoTexto([doCapitulo, doCredito])).toBe(`${EXPLICACAO_DO_TEXTO_NO_CAPITULO} ${EXPLICACAO_DO_CREDITO_NO_CAPITULO}`)
    expect(explicacaoDoTexto([doParagrafo, doCredito])).toBe(`${EXPLICACAO_DO_TEXTO} ${EXPLICACAO_DO_CREDITO_NO_CAPITULO}`)
  })
})

describe('o achado pela linha do achado da entrada (o pacote sintético)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste())
    usarFoldDoPacoteSintetico()
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))

  it('as consultas: o resumo e o sítio do objeto levam a entrada, com o título e a rota do passo', async () => {
    const lugar = { tipo: 'entrada', titulo: 'TESTEN Gl. 12', rota: ENTRADA }
    const [r] = await resumosDosItens(['TESTEN-G0012'], 'dada')
    expect(r!.achadoDoTexto).toEqual({ sigla: 'TESTEN', trechoId: null, paragrafo: null, emCapitulos: true, noCapitulo: lugar })
    expect((await item('PE00004'))!.sitio).toMatchObject({ doTexto: true, trechoId: null, paragrafo: null, emCapitulos: true, noCapitulo: lugar })
  })

  it('o achado do livro em parágrafos não muda (sem `noCapitulo`)', async () => {
    const [r] = await resumosDosItens(['TESTEG-0002'], 'dada')
    expect(r!.achadoDoTexto).toEqual({ sigla: 'TESTEG', trechoId: 'PA-TESTEG-§3-txt-1', paragrafo: 3 })
  })

  describe.each([
    ['celular', 375],
    ['computador', 1280],
  ])('nas telas (%s)', (_, largura) => {
    beforeEach(() => instalarMatchMedia(largura, { hover: largura >= 768 }))

    it('a ficha: «do texto na entrada TESTEN Gl. 12», com o link à entrada, e nunca «pelo crédito»', async () => {
      abrirItem('PE00004')
      const marca = await screen.findByTestId('marca-do-texto')
      expect(marca).toHaveTextContent(/^do texto na entrada TESTEN Gl\. 12$/)
      expect(within(marca).getByRole('link', { name: 'TESTEN Gl. 12' })).toHaveAttribute('href', ENTRADA)
    })

    it('a página do sítio: a explicação do livro em capítulos e, no cartão, «do texto na entrada TESTEN Gl. 12»', async () => {
      const secao = await cartaoDoSitio()
      expect(within(secao).getByText(EXPLICACAO_DO_TEXTO_NO_CAPITULO)).toBeInTheDocument()
      expect(within(secao).queryByText(EXPLICACAO_DO_TEXTO)).toBeNull()
      const marca = within(secao).getByTestId('marca-do-texto')
      expect(marca).toHaveTextContent(/^do texto na entrada TESTEN Gl\. 12$/)
      expect(within(marca).getByRole('link', { name: 'TESTEN Gl. 12' })).toHaveAttribute('href', ENTRADA)
    })
  })

  it('o cartão do ponto do mapa: a marca é o link à entrada', async () => {
    const lista = await cartaoDoPonto()
    const marca = await within(lista).findByRole('link', { name: 'PE00004: do texto, na entrada TESTEN Gl. 12' })
    expect(marca).toHaveAttribute('href', ENTRADA)
    expect(marca).toHaveTextContent(/^do texto$/)
  })
})

describe('o achado pelo trecho de uma seção (banco de escrita)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    usarFoldDoPacoteSintetico()
    Element.prototype.scrollIntoView = vi.fn()
    await executar(`UPDATE pub_TESTEN.assertion SET passage_id = '${SECAO}', locator = 'K2.B.III.2' WHERE subject_id = 'TESTEN-G0012' AND field = 'findspot'`)
  })
  afterAll(() => usarMotor(null))

  it('a ficha e o cartão do sítio: «do texto em Kap. 2 · B. III. 2», com o link à seção', async () => {
    instalarMatchMedia(1280, { hover: true })
    abrirItem('PE00004')
    const marca = await screen.findByTestId('marca-do-texto')
    expect(marca).toHaveTextContent(/^do texto em Kap\. 2 · B\. III\. 2$/)
    expect(within(marca).getByRole('link', { name: 'Kap. 2 · B. III. 2' })).toHaveAttribute('href', rotaDoTrecho('TESTEN', SECAO))
  })

  it('no cartão da página do sítio', async () => {
    const secao = await cartaoDoSitio()
    const marca = within(secao).getByTestId('marca-do-texto')
    expect(marca).toHaveTextContent(/^do texto em Kap\. 2 · B\. III\. 2$/)
    expect(within(marca).getByRole('link')).toHaveAttribute('href', rotaDoTrecho('TESTEN', SECAO))
  })
})

describe('o achado tirado só do crédito no livro em capítulos (banco de escrita)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    usarFoldDoPacoteSintetico()
    Element.prototype.scrollIntoView = vi.fn()
    await executar("UPDATE pub_TESTEN.assertion SET passage_id = NULL, locator = NULL WHERE subject_id = 'TESTEN-G0012' AND field = 'findspot'")
  })
  afterAll(() => usarMotor(null))

  it('a ficha: «pelo crédito; o texto do capítulo não diz o lugar», sem link e sem «§» (Tarefa 25b)', async () => {
    abrirItem('PE00004')
    const marca = await screen.findByTestId('marca-do-texto')
    expect(marca).toHaveTextContent(/^do texto pelo crédito; o texto do capítulo não diz o lugar$/)
    expect(marca.textContent).not.toContain('§')
    expect(within(marca).queryByRole('link')).toBeNull()
    expect((await item('PE00004'))!.sitio).toMatchObject({ doTexto: true, paragrafo: null, emCapitulos: true })
    expect((await item('PE00004'))!.sitio!.noCapitulo).toBeUndefined()
  })

  it('o cartão do sítio: «do texto pelo crédito» e a explicação do livro em capítulos, sem «§» (Tarefa 25b)', async () => {
    const secao = await cartaoDoSitio()
    expect(within(secao).getByTestId('marca-do-texto')).toHaveTextContent(/^do texto pelo crédito$/)
    expect(within(secao).getByText(EXPLICACAO_DO_CREDITO_NO_CAPITULO)).toBeInTheDocument()
    expect(within(secao).queryByText(EXPLICACAO_DO_TEXTO)).toBeNull()
  })

  it('o livro em parágrafos não muda: o tirado do crédito diz «nenhum § diz o lugar»', async () => {
    await executar("UPDATE pub_TESTEG.assertion SET passage_id = NULL, locator = NULL WHERE subject_id = 'TESTEG-0002' AND field = 'findspot'")
    const [r] = await resumosDosItens(['TESTEG-0002'], 'dada')
    expect(r!.achadoDoTexto).toEqual({ sigla: 'TESTEG', trechoId: null, paragrafo: null })
    expect(explicacaoDoTexto([r!.achadoDoTexto])).toBe(EXPLICACAO_DO_TEXTO)
  })
})
