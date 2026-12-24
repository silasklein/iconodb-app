/**
 * A CSSL integrada à página do objeto (auditoria e plano de 29/11/2026, fase 1), sobre o pacote sintético:
 * - a ficha: o valor do livro primeiro e o da CSSL embaixo, com a marca (decisão 1); o sítio da CSSL quando o objeto está
 *   «sem sítio» (decisão 2, opção A); no celular, as linhas que só a CSSL tem atrás de «Mais dados da ficha»;
 * - a voz da descrição: no lugar das vozes, sem seleção para hipótese (decisão 3), e «Nenhuma fonte tem texto» só sem ela;
 * - a bibliografia: a citação da CSSL com a marca, embaixo da mesma obra do livro quando há (C-6);
 * - o botão dos originais diz as línguas que aparecem (C-12); a legenda da imagem diz a vista (C-10).
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { Bibliografia } from '../item/Secoes'
import { ValorComFontes } from './NaPagina'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => usarMotor(null))

/** A linha da ficha pelo rótulo (o `dd` dela), nas sempre à vista ou nas de «Mais dados da ficha», mesmo fechadas (29/11). */
async function linhaDaFicha(rotulo: string) {
  await screen.findByRole('heading', { level: 1 })
  let dt: Element | undefined
  await waitFor(() => {
    dt = [...document.querySelectorAll('.item-ficha dt')].find((t) => t.textContent === rotulo)
    expect(dt).toBeDefined()
  })
  return dt!.nextElementSibling as HTMLElement
}

describe('a ficha com a CSSL (computador)', () => {
  beforeEach(() => instalarMatchMedia(1400))

  it('divergência: a data do livro primeiro, a da CSSL embaixo com a marca (decisão 1)', async () => {
    abrir('/item/PE00005')
    const data = await linhaDaFicha('Data')
    await within(data).findByTestId('marca-cssl')
    const partes = [...data.querySelector(':scope > div > div')!.children].map((e) => e.textContent)
    expect(partes[0]).toMatch(/^Período persa/)
    expect(partes[1]).toBe('MB II B (teste) CSSL')
    expect(within(data).getByText('MB II B (teste)').closest('[lang]')).toHaveAttribute('lang', 'en')
  })

  it('sem valor no livro: só a linha da CSSL (Achado, Tipo, Acervo), com a marca', async () => {
    abrir('/item/PE00005')
    // os dados da CSSL chegam depois da página: espera o texto, não só a linha (sob carga, no CI, a linha vem antes)
    for (const [rotulo, texto] of [
      ['Achado', 'Tomb teste 1. CSSL'],
      ['Tipo', 'Scarab (teste). Measurements: 15.0 mm (L) × 11.0 mm (W). CSSL'],
      ['Acervo', 'Museu de Teste; Inv. T-1. CSSL'],
    ] as const) {
      await waitFor(async () => expect(await linhaDaFicha(rotulo)).toHaveTextContent(texto))
    }
  })

  it('o objeto «sem sítio» mostra o sítio da CSSL, com a marca; o botão de escolher o sítio continua (decisão 2)', async () => {
    abrir('/item/PE00005')
    const sitio = await linhaDaFicha('Sítio')
    await within(sitio).findByTestId('marca-cssl')
    expect(sitio).toHaveTextContent('Tell Probe Teste CSSL')
    expect(sitio).not.toHaveTextContent('sem sítio')
    expect(within(sitio).getByRole('button', { name: 'Escolher ou trocar o sítio' })).toBeInTheDocument()
  })

  it('o objeto com sítio no livro continua com o dele, sem o da CSSL', async () => {
    abrir('/item/F200002')
    const sitio = await linhaDaFicha('Sítio')
    expect(sitio).toHaveTextContent('Tell Achado Teste')
    await screen.findAllByTestId('marca-cssl')
    expect(within(sitio).queryByTestId('marca-cssl')).toBeNull()
  })

  it('a figura do livro em parágrafos ganha a data e o acervo da CSSL (C-5)', async () => {
    abrir('/item/F200002')
    expect(await linhaDaFicha('Data')).toHaveTextContent('MB II B (teste) CSSL')
    expect(await linhaDaFicha('Acervo')).toHaveTextContent('Museu de Teste; Inv. T-1. CSSL')
  })
})

describe('a ficha: o que fica à vista e o que começa fechado (pedido do usuário, 29/11)', () => {
  for (const largura of [390, 1400]) {
    it(`Sítio, Data e Medidas à vista; Achado, Tipo e Acervo atrás de «Mais dados da ficha» (${largura} px)`, async () => {
      instalarMatchMedia(largura)
      abrir('/item/PE00005')
      await linhaDaFicha('Acervo')
      const vista = screen.getByRole('group', { name: 'Ficha' })
      expect(within(vista).getAllByRole('term').map((t) => t.textContent)).toEqual(['Sítio', 'Classe', 'Data', 'Medidas'])
      const botao = screen.getByRole('button', { name: 'Mais dados da ficha (3)' })
      expect(botao).toHaveAttribute('aria-expanded', 'false')
      const mais = document.getElementById(botao.getAttribute('aria-controls')!)!
      expect(mais).not.toBeVisible()
      await userEvent.click(botao)
      expect(botao).toHaveAttribute('aria-expanded', 'true')
      expect(botao).toHaveAccessibleName('Menos dados da ficha')
      expect(mais).toBeVisible()
      expect(within(mais).getAllByRole('term').map((t) => t.textContent)).toEqual(['Achado', 'Tipo', 'Acervo'])
      expect(within(mais).getByText('Achado', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Tomb teste 1. CSSL')
    })
  }
})

describe('a voz, o botão dos originais e a imagem', () => {
  beforeEach(() => instalarMatchMedia(1400))

  it('a voz da CSSL vem depois da voz do livro e não aceita seleção para hipótese (decisão 3)', async () => {
    abrir('/item/PE00005')
    const voz = await screen.findByRole('group', { name: 'CSSL Teste-CSSL 1' })
    const vozes = [...document.querySelectorAll('.item-leituras .leitura')]
    expect(vozes.indexOf(voz)).toBeGreaterThan(0)
    expect(voz.querySelector('[data-trecho-fonte]')).toBeNull()
    expect(within(voz).getByText('CSSL', { selector: '.leitura-sigla' })).toBeInTheDocument()
  })

  it('a figura sem texto de livro: «Nenhuma fonte tem texto» não aparece quando a CSSL tem a descrição (C-1)', async () => {
    abrir('/item/F200002')
    await screen.findByRole('group', { name: 'CSSL Teste-CSSL 2' })
    expect(screen.queryByText('Nenhuma fonte tem texto sobre este objeto.')).toBeNull()
  })

  it('o botão dos originais diz as línguas da página (C-12); sem CSSL, o alemão', async () => {
    const { unmount } = abrir('/item/PE00005')
    expect(await screen.findByRole('button', { name: 'Mostrar os originais (alemão e inglês)' })).toHaveAttribute('aria-keyshortcuts', 'L')
    unmount()
    abrir('/item/CA00001')
    expect(await screen.findByRole('button', { name: 'Mostrar o original alemão' })).toBeInTheDocument()
  })

  it('com o original ligado, os campos da CSSL aparecem em inglês e a descrição na língua dela', async () => {
    abrir('/item/PE00005')
    await userEvent.click(await screen.findByRole('button', { name: 'Mostrar os originais (alemão e inglês)' }))
    const voz = await screen.findByRole('group', { name: 'CSSL Teste-CSSL 1' })
    const texto = voz.querySelector('.leitura-texto')!
    expect(texto).toHaveTextContent('Ein Testlöwe mit Probe und der Göttin (Teste 1).')
    expect(texto).toHaveAttribute('lang', 'de')
    expect(within(await linhaDaFicha('Achado')).getByText('Tomb teste 1.').closest('[lang]')).toHaveAttribute('lang', 'en')
  })

  it('a legenda da imagem da CSSL diz a vista antes do crédito, que fica inteiro (C-10)', async () => {
    abrir('/item/F200002')
    const painel = (await screen.findAllByRole('region', { name: 'Imagem' }))[0]!
    const credito = await within(painel).findByText('© Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')
    expect(credito.closest('p')).toHaveTextContent('desenho da base · © Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')
  })
})

describe('a bibliografia com a CSSL', () => {
  const ref = {
    id: 1,
    sigla: 'IPIAO',
    itemId: 'TESTE-0023',
    categoria: 7,
    bruto: 'Autora 1989: No 41',
    curta: 'Autora 1989',
    paginas: null,
    obraId: 'BIB-1',
    resolvida: true,
    resolvidaPor: 'auto' as const,
    chicago: 'Autora, Fulana. 1989.',
    chicagoHtml: null,
    hipoteseId: null,
    passagemId: null,
  }

  it('a citação da mesma obra fica embaixo da do livro (sem repetir a forma Chicago); a outra vai ao fim; cada uma com a marca', () => {
    render(
      <MemoryRouter>
        <Bibliografia
          referencias={[ref]}
          fonteDe={() => 'TESTE II: 23'}
          outras={[
            { chave: 'CSSL:0', obraId: 'BIB-1', desenhar: (c) => <span>Autora 1989: 99, No. 41 {c ? 'com Chicago' : 'sem Chicago'}</span> },
            { chave: 'CSSL:1', obraId: 'BIB-9', desenhar: (c) => <span>Autor 2004: 91 {c ? 'com Chicago' : 'sem Chicago'}</span> },
          ]}
        />
      </MemoryRouter>,
    )
    // agrupada por obra (O-2, 04/12/2026): a obra uma vez; embaixo, a citação do livro e a da CSSL, sem repetir o Chicago
    const doLivro = screen.getByRole('link', { name: 'Autora 1989: No 41' }).closest('li')!
    expect(within(doLivro).getByText('TESTE II: 23')).toBeInTheDocument()
    const obra = doLivro.closest('.bibliografia-obra') as HTMLElement
    const sub = within(obra).getByRole('list', { name: 'Citações desta obra' })
    expect(sub).toHaveTextContent('Autora 1989: 99, No. 41 sem Chicago')
    const ultima = [...document.querySelectorAll('.bibliografia-item > li')].at(-1)!
    expect(ultima).toHaveTextContent('Autor 2004: 91 com Chicago')
  })

  it('na página: a citação da CSSL com a marca do registro e «Fontes e licenças» no pé', async () => {
    instalarMatchMedia(1400)
    abrir('/item/PE00005')
    await userEvent.click(await screen.findByRole('button', { name: /^Bibliografia/ }))
    const secao = screen.getByRole('region', { name: 'Bibliografia' })
    const linha = (await within(secao).findByRole('link', { name: 'Obra Teste 2030' })).closest('li')!
    expect(within(linha).getByText('CSSL Teste-CSSL 1')).toBeInTheDocument()
    expect(within(secao).getByText('Teste 2005: 1, No. 1').closest('li')).toHaveTextContent('ligou esta peça à CSSL')
    expect(within(secao).getByRole('heading', { name: 'Fontes e licenças' })).toBeInTheDocument()
  })
})

describe('a ficha com dois registros', () => {
  const base = {
    doi: null,
    sitio: 'Tell Probe Teste',
    objeto: null,
    contexto: null,
    acervo: null,
    bibliografia: null,
    iconografia: null,
    lingua: 'de',
    pt: {},
    links: {},
    ligacoes: [],
    imagens: [],
  }
  it('o mesmo valor nos dois: uma linha, com as duas marcas; valores diferentes: uma linha para cada', () => {
    const a = { ...base, uuid: 'a', identificador: 'Prova 7', datacao: 'Iron Age IIA.', acervo: 'Museu de Teste.' }
    const b = { ...base, uuid: 'b', identificador: 'Prova 8', datacao: 'Iron Age IIA.', acervo: 'Museu de Teste; IAA 1.' }
    render(
      <MemoryRouter>
        <p data-testid="data">
          <ValorComFontes doLivro={[]} registros={[a, b]} campo="datacao" idioma="pt" />
        </p>
        <p data-testid="acervo">
          <ValorComFontes doLivro={[]} registros={[a, b]} campo="acervo" idioma="pt" />
        </p>
      </MemoryRouter>,
    )
    const data = screen.getByTestId('data')
    expect(data.children).toHaveLength(1)
    expect(data).toHaveTextContent('Iron Age IIA. CSSL Prova 7 · Prova 8')
    expect(screen.getByTestId('acervo').children).toHaveLength(2)
  })
})

describe('as fontes na ficha (pedidos do usuário, 29/11)', () => {
  const base = {
    doi: null,
    sitio: 'Tell Probe Teste',
    objeto: null,
    contexto: null,
    acervo: null,
    bibliografia: null,
    iconografia: null,
    lingua: 'de',
    pt: {},
    links: {},
    ligacoes: [],
    imagens: [],
  }

  it('convergem: o valor do livro uma vez, com as duas marcas; divergem: os dois, na mesma linha, cada um com a sua', () => {
    const r = { ...base, uuid: 'a', identificador: 'Teste-CSSL 1', datacao: 'Período persa.', acervo: 'Museu de Teste; Inv. T-1.' }
    render(
      <MemoryRouter>
        <p data-testid="data">
          <ValorComFontes doLivro={[{ chave: 'd', texto: 'Período persa', marca: 'TESTEN', conteudo: 'Período persa' }]} registros={[r]} campo="datacao" idioma="pt" />
        </p>
        <p data-testid="acervo">
          <ValorComFontes doLivro={[{ chave: 'a', texto: 'Musterfrau a.O. 7', marca: 'TESTEN', conteudo: 'Musterfrau a.O. 7' }]} registros={[r]} campo="acervo" idioma="pt" />
        </p>
      </MemoryRouter>,
    )
    const data = screen.getByTestId('data')
    expect(data).toHaveTextContent(/^Período persa TESTEN CSSL$/)
    expect(data.children).toHaveLength(1)
    const acervo = screen.getByTestId('acervo')
    expect(acervo).toHaveTextContent(/^Musterfrau a\.O\. 7 TESTEN Museu de Teste; Inv\. T-1\. CSSL$/)
    // na mesma linha: os valores são `inline`, não blocos
    for (const v of acervo.querySelectorAll('.ficha-valor')) expect(v.tagName).toBe('SPAN')
  })

  it('na página: o objeto de uma fonte só não repete a marca dela (O-8, 04/12/2026); o Catálogo fica só com o que não subiu', async () => {
    instalarMatchMedia(1400)
    abrir('/item/CA00001')
    const tipo = await linhaDaFicha('Tipo')
    expect(tipo).toHaveTextContent(/^Pingente com leão-de-teste\. Pedra de teste\.$/)
    expect(within(await linhaDaFicha('Achado')).queryByTestId('marca-da-fonte')).toBeNull()
    expect(within(await linhaDaFicha('Sítio')).queryByTestId('marca-da-fonte')).toBeNull()
    // o que não subiu é o campo 8, que já está em «Paralelos e relações» (O-2, 04/12/2026): o Catálogo não aparece
    expect(screen.queryByRole('button', { name: /^Catálogo/ })).toBeNull()
  })
})

describe('a mesclagem por frase na ficha', () => {
  it('«Túmulo J 9.» do livro está em «Tomb J 9 (…)» da CSSL: sai do livro, e a marca do livro vai ao lado da CSSL, com a frase na dica', () => {
    const livro = 'Tell Probe Teste, no vale de prova. Túmulo J 9.'
    const r = {
      doi: null,
      sitio: 'Tell Probe Teste',
      objeto: null,
      datacao: null,
      acervo: null,
      bibliografia: null,
      iconografia: null,
      lingua: 'de',
      pt: {},
      links: {},
      ligacoes: [],
      imagens: [],
      uuid: 'a',
      identificador: 'Teste-CSSL 1',
      contexto: 'Tomb J 9 (Bronze Médio III), objeto nº 40.',
    }
    render(
      <MemoryRouter>
        <p data-testid="achado">
          <ValorComFontes
            doLivro={[{ chave: 'c3', texto: livro, marca: 'TESTE', conteudo: livro, fonte: { texto: livro, termos: [], lang: 'pt-BR' } }]}
            registros={[r]}
            campo="contexto"
            idioma="pt"
          />
        </p>
      </MemoryRouter>,
    )
    const achado = screen.getByTestId('achado')
    expect(achado).toHaveTextContent(/^Tell Probe Teste, no vale de prova\. TESTE Tomb J 9 \(Bronze Médio III\), objeto nº 40\. CSSL TESTE \(TESTE: Túmulo J 9\.\)$/)
    const marcas = within(achado).getAllByTestId('marca-da-fonte')
    expect(marcas[1]!.querySelector('[data-tip]')).toHaveAttribute('data-tip', 'TESTE: Túmulo J 9.')
  })
})
