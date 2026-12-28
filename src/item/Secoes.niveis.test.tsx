/**
 * Tarefa 18, decisão 35: "Hipóteses por nível" com cada nível em destaque (ItemNiveis.dc.html, PC-ItemNiveis.dc.html).
 * Dados sintéticos TESTE; nada de conteúdo de livro.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import type { Hipotese, Nivel } from '../banco/tipos'
import type { HipoteseSkc } from '../hipoteses/modelo'
import type { PorNivel } from '../hipoteses/doUsuario'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { agruparHipoteses, contarHipoteses, HipotesesPorNivel, irmasDaHipotese } from './Secoes'

const livro = (id: string, nivel: Nivel, nome: string, extra: Partial<Hipotese> = {}): Hipotese => ({
  id,
  nivel,
  nivelAutomatico: null,
  modalidade: 'asserted',
  publicacao: 'TESTE',
  locator: null,
  passagemId: null,
  citacao: null,
  citacaoInicio: null,
  citacaoFim: null,
  citadaDe: null,
  alvo: { tipo: 'item', id: 'IT-1', numero: 'CA00001', itemId: 'IT-1', rotulo: null },
  termos: [{ glId: `GL-${nome}`, pt: nome, de: null }],
  autores: [],
  verificacao: 'recorded',
  religiosidade: null,
  ancora: { unidade: 'U', metodo: 'termo', glId: 'GL-900001', inicio: 0, fim: 3 },
  ...extra,
})
const skc = (id: string, nivel: Nivel | null, nome: string, extra: Partial<HipoteseSkc> = {}): HipoteseSkc => ({
  id,
  objeto: 'CA00001',
  sobre: { tipo: 'objeto' },
  termos: [{ id: 'GL-900001', rotulo: nome }],
  nivel,
  modalidade: 'probable',
  justificativa: '',
  ancora: null,
  excluido: false,
  criadoEm: '1',
  ...extra,
})
const SEM_SKC: PorNivel = { pre_iconographic: [], iconographic: [], iconological: [], semNivel: [] }

function desenhar(porNivel: Partial<Record<Nivel, Hipotese[]>>, doUsuario: Partial<PorNivel> = {}, outras: Hipotese[] = [], acoes?: ReactNode) {
  const item = {
    hipotesesPorNivel: { pre_iconographic: [], iconographic: [], iconological: [], ...porNivel },
    outrasHipoteses: outras,
  }
  return render(
    <MemoryRouter initialEntries={['/item/CA00001']}>
      <HipotesesPorNivel item={item} skc={{ ...SEM_SKC, ...doUsuario }} acoes={acoes} />
    </MemoryRouter>,
  )
}

const bloco = (nome: string) => screen.getByRole('region', { name: nome })

describe('cada nível é um bloco (decisão 35)', () => {
  beforeEach(() => instalarMatchMedia(375))

  it('título, linha explicativa e contagem; o título é o nome escrito, sem a contagem dentro dele', () => {
    desenhar({
      pre_iconographic: [livro('HY-900101', 'pre_iconographic', 'olhos de teste'), livro('HY-900102', 'pre_iconographic', 'boca de teste')],
      iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')],
      iconological: [livro('HY-900104', 'iconological', 'ideia de teste')],
    })
    const pre = bloco('Pré-iconográfico')
    expect(within(pre).getByRole('heading', { level: 3, name: 'Pré-iconográfico' })).toBeInTheDocument()
    expect(within(pre).getByText('O que se vê')).toBeInTheDocument()
    expect(within(pre).getByText('2 hipóteses')).toBeInTheDocument()
    expect(within(bloco('Iconográfico')).getByText('O que significa')).toBeInTheDocument()
    expect(within(bloco('Iconográfico')).getByText('1 hipótese')).toBeInTheDocument()
    expect(within(bloco('Iconológico')).getByText('O que revela da cultura')).toBeInTheDocument()
  })

  it('a contagem tem texto de verdade para o leitor de tela («2 hipóteses»), e o número escrito fica fora da leitura (nada de aria-label num span)', () => {
    desenhar({ pre_iconographic: [livro('HY-900101', 'pre_iconographic', 'olhos de teste'), livro('HY-900102', 'pre_iconographic', 'boca de teste')] })
    const cabeca = bloco('Pré-iconográfico').querySelector('.nivel-cabeca') as HTMLElement
    expect(cabeca.querySelector('[aria-label]')).toBeNull()
    const contagem = cabeca.querySelector('.nivel-contagem') as HTMLElement
    expect(within(contagem).getByText('2')).toHaveAttribute('aria-hidden', 'true')
    expect(within(contagem).getByText('2 hipóteses')).toHaveClass('so-leitor')
    // O texto que sobra para o leitor de tela (sem o que é aria-hidden) é só «2 hipóteses».
    const lido = [...contagem.childNodes].filter((n) => !(n instanceof HTMLElement && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join('')
    expect(lido).toBe('2 hipóteses')
  })

  it('o bloco leva o marcador do nível no título (■□□, ■■□, ■■■), só os quadrados: o nome já está escrito ao lado e o leitor de tela o ouve uma vez', () => {
    desenhar({
      pre_iconographic: [livro('HY-900101', 'pre_iconographic', 'olhos de teste')],
      iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')],
      iconological: [livro('HY-900104', 'iconological', 'ideia de teste')],
    })
    const cabeca = (nome: string) => bloco(nome).querySelector('.nivel-cabeca') as HTMLElement
    expect(cabeca('Pré-iconográfico').querySelectorAll('rect[data-cheio="true"]')).toHaveLength(1)
    expect(cabeca('Iconográfico').querySelectorAll('rect[data-cheio="true"]')).toHaveLength(2)
    expect(cabeca('Iconológico').querySelectorAll('rect[data-cheio="true"]')).toHaveLength(3)
    for (const nome of ['Pré-iconográfico', 'Iconográfico', 'Iconológico']) {
      expect(cabeca(nome).querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
      expect(cabeca(nome).textContent).not.toMatch(/nível/i)
    }
    // O nome da região e o do título são o nome do nível, uma vez: a árvore de acessibilidade não repete «nível …».
    expect(bloco('Pré-iconográfico')).toHaveAccessibleName('Pré-iconográfico')
  })

  it('cada linha leva o marcador do próprio nível; o nome do link NÃO repete o nível (o bloco já o diz), e começa pelo termo', () => {
    desenhar({
      pre_iconographic: [livro('HY-900101', 'pre_iconographic', 'olhos de teste')],
      iconological: [livro('HY-900104', 'iconological', 'ideia de teste')],
    })
    const l1 = bloco('Pré-iconográfico').querySelector('[data-hipotese-linha="HY-900101"]') as HTMLElement
    expect(l1.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(1)
    expect(l1.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(l1).toHaveAccessibleName(/^olhos de teste objeto inteiro/)
    expect(within(bloco('Pré-iconográfico')).getByRole('link', { name: /^olhos de teste/ })).toBe(l1)
    const l3 = bloco('Iconológico').querySelector('[data-hipotese-linha="HY-900104"]') as HTMLElement
    expect(l3.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(3)
    expect(l3).toHaveAccessibleName(/^ideia de teste/)
    for (const l of [l1, l3]) expect(l.textContent).not.toMatch(/nível/i)
  })

  it('nível sem hipótese não aparece (decisão: nada de bloco vazio); a legenda ainda diz os três', () => {
    desenhar({ iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] })
    expect(screen.queryByRole('region', { name: 'Pré-iconográfico' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Iconológico' })).toBeNull()
    expect(bloco('Iconográfico')).toBeInTheDocument()
    const legenda = screen.getByRole('group', { name: 'Legenda dos níveis e dos sinais' })
    expect(legenda).toHaveTextContent('Pré-iconográfico')
    expect(legenda).toHaveTextContent('Iconológico')
  })

  it('a legenda aparece uma vez; sem hipótese nenhuma, só a frase de vazio e nenhuma legenda', () => {
    const { unmount } = desenhar({
      pre_iconographic: [livro('HY-900101', 'pre_iconographic', 'olhos de teste')],
      iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')],
    })
    expect(screen.getAllByRole('group', { name: 'Legenda dos níveis e dos sinais' })).toHaveLength(1)
    unmount()
    desenhar({})
    expect(screen.getByText('Nenhuma hipótese registrada para este objeto.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Legenda dos níveis e dos sinais' })).toBeNull()
  })

  it('decisão 52: a legenda vem DEPOIS de «Registrar hipótese» (e dos blocos), não entre eles', () => {
    desenhar({ iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] }, {}, [], <button type="button">Registrar hipótese</button>)
    const botao = screen.getByRole('button', { name: 'Registrar hipótese' })
    const legenda = screen.getByRole('group', { name: 'Legenda dos níveis e dos sinais' })
    const ultimaLinha = bloco('Iconográfico').querySelector('[data-hipotese-linha]') as HTMLElement
    expect(ultimaLinha.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(botao.compareDocumentPosition(legenda) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each([375, 1280])('%i px: a legenda, igual nas duas telas: os níveis numa linha («■□□ vê», «■■□ significa», «■■■ cultura») e, embaixo, os sinais da dúvida', (largura) => {
    instalarMatchMedia(largura)
    desenhar({ iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] })
    const legenda = screen.getByRole('group', { name: 'Legenda dos níveis e dos sinais' })
    const [niveis, sinais] = [...legenda.querySelectorAll('.nivel-legenda-linha')]
    const doNivel = [...niveis!.querySelectorAll('.nivel-legenda-item')]
    expect(doNivel.map((i) => i.querySelectorAll('rect[data-cheio="true"]').length)).toEqual([1, 2, 3])
    expect(doNivel.map((i) => i.querySelector('[aria-hidden="true"]:not(svg)')?.textContent)).toEqual(['vê', 'significa', 'cultura'])
    expect(within(legenda).getByText('Pré-iconográfico, o que se vê')).toHaveClass('so-leitor')
    expect(within(legenda).getByText('Iconológico, o que revela da cultura')).toHaveClass('so-leitor')
    expect([...sinais!.querySelectorAll('.nivel-legenda-item')].map((i) => [i.querySelector('[data-certeza]')?.getAttribute('data-certeza'), i.textContent])).toEqual([
      ['probable', 'provável'],
      ['possible', 'possível'],
      ['questioned', 'questionada'],
    ])
    expect(legenda).toHaveTextContent('Linha sem sinal: hipótese afirmada pela fonte.')
  })

  it('os títulos «Sem nível» e «Sobre outros objetos» guardam a coluna do marcador vazia: ficam na mesma vertical dos dos níveis', () => {
    desenhar(
      { iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] },
      { semNivel: [skc('HY-testeaaa-3', null, 'sem nível de teste')] },
      [livro('HY-900110', 'iconographic', 'figura de outro', { alvo: { tipo: 'item', id: 'IT-2', numero: 'CA00002', itemId: 'IT-2', rotulo: null } })],
    )
    for (const nome of ['Iconográfico', 'Sem nível', 'Sobre outros objetos']) {
      const cabeca = bloco(nome).querySelector('.nivel-cabeca') as HTMLElement
      expect(cabeca.children, nome).toHaveLength(3)
      // A primeira coluna é o marcador (ou um vazio no lugar dele); depois, os títulos; por fim, a contagem.
      expect(cabeca.children[1]).toHaveClass('nivel-titulos')
      expect(cabeca.children[2]).toHaveClass('nivel-contagem')
    }
    expect((bloco('Sem nível').querySelector('.nivel-cabeca') as HTMLElement).children[0]).toBeEmptyDOMElement()
  })

  it('o mesmo bloco duas vezes na página (o Item e o Objeto SKC): ids únicos, e cada região é nomeada pelo próprio título', () => {
    const item = { hipotesesPorNivel: { pre_iconographic: [], iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')], iconological: [] }, outrasHipoteses: [] }
    render(
      <MemoryRouter initialEntries={['/item/CA00001']}>
        <HipotesesPorNivel item={item} skc={SEM_SKC} />
        <HipotesesPorNivel item={item} skc={SEM_SKC} />
      </MemoryRouter>,
    )
    const regioes = screen.getAllByRole('region', { name: 'Iconográfico' })
    expect(regioes).toHaveLength(2)
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('celular: o alvo e o sinal «◌» (sem trecho no texto em português, O-1 de 04/12/2026) ficam numa segunda linha, e a certeza à direita', () => {
    desenhar({ iconological: [livro('HY-900104', 'iconological', 'ideia de teste', { ancora: null })] })
    const linha = bloco('Iconológico').querySelector('[data-hipotese-linha="HY-900104"]') as HTMLElement
    const nome = linha.querySelector('.item-hipotese-linha-nome') as HTMLElement
    const sobre = linha.querySelector('.item-hipotese-linha-sobre') as HTMLElement
    expect(nome).toHaveTextContent('ideia de teste')
    expect(sobre).toHaveTextContent('objeto inteiro ◌sem trecho no texto em português')
    // Linhas separadas: o nome e o alvo são irmãos, sem o «·» na ponta do nome.
    expect(nome.parentElement).toBe(sobre.parentElement)
    expect(nome).not.toHaveTextContent('·')
    // afirmada: sem sinal (22/12/2026); só o leitor de tela ouve a palavra
    expect(linha.querySelector('.item-hipotese-linha-certeza svg')).toBeNull()
    expect(within(linha).getByText('afirmada')).toHaveClass('so-leitor')
    // O sinal é só visual (o leitor de tela ouve o texto), com a dica; os «·» também são só visuais: o nome do link não os lê.
    const aviso = sobre.querySelector('.item-hipotese-sem-trecho') as HTMLElement
    expect(aviso).toHaveAttribute('data-tip', 'sem trecho no texto em português')
    expect(aviso.querySelector('[aria-hidden="true"]')).toHaveTextContent('◌')
    expect(linha.textContent).toContain('·')
    expect(linha).toHaveAccessibleName(/ideia de teste.*objeto inteiro.*sem trecho no texto em português.*afirmada/)
    expect(linha.getAttribute('aria-label') ?? '').not.toContain('·')
    expect(linha.querySelector('.item-hipotese-linha-sep')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('as hipóteses SKC entram no nível delas (decisão 35 + Tarefa 10)', () => {
  beforeEach(() => instalarMatchMedia(375))

  it('a linha SKC leva o marcador, a marca SKC e conta no bloco junto com as do livro', () => {
    desenhar(
      { iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] },
      { iconographic: [skc('HY-testeaaa-1', 'iconographic', 'forma de teste')], iconological: [skc('HY-testeaaa-2', 'iconological', 'ideia sua')] },
    )
    const ico = bloco('Iconográfico')
    expect(within(ico).getByText('2 hipóteses')).toBeInTheDocument()
    expect(ico.querySelectorAll('[data-hipotese-linha]')).toHaveLength(2)
    const linha = ico.querySelector('[data-hipotese-linha="HY-testeaaa-1"]') as HTMLElement
    expect(linha.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(2)
    expect(linha).not.toHaveTextContent(/nível/i)
    expect(linha).toHaveTextContent('SKC')
    // Um bloco só com SKC também aparece, com a contagem certa.
    expect(within(bloco('Iconológico')).getByText('1 hipótese')).toBeInTheDocument()
  })

  it('a contagem do bloco é o número de linhas dele, e a da seção, a soma de todas (SKC sem nível inclusive)', () => {
    const porNivel = { iconographic: [livro('HY-900103', 'iconographic', 'figura de teste')] }
    const doUsuario = { iconographic: [skc('HY-testeaaa-1', 'iconographic', 'forma de teste')], semNivel: [skc('HY-testeaaa-3', null, 'sem nível de teste')] }
    desenhar(porNivel, doUsuario)
    for (const nome of ['Iconográfico', 'Sem nível']) {
      const b = bloco(nome)
      const n = b.querySelectorAll('[data-hipotese-linha]').length
      expect(within(b).getByText(n === 1 ? '1 hipótese' : `${n} hipóteses`)).toBeInTheDocument()
    }
    expect(contarHipoteses({ hipotesesPorNivel: { pre_iconographic: [], iconographic: porNivel.iconographic, iconological: [] } }, { ...SEM_SKC, ...doUsuario })).toBe(3)
  })

  it('SKC sem nível: nem quadrados nem texto de nível; o bloco «Sem nível» não leva explicação inventada', () => {
    desenhar({}, { semNivel: [skc('HY-testeaaa-3', null, 'sem nível de teste')] })
    const b = bloco('Sem nível')
    expect(b.querySelector('.marcador-nivel')).toBeNull()
    expect(b).not.toHaveTextContent(/nível pré|nível icon/)
    expect(within(b).getByRole('link', { name: /sem nível de teste/ })).toBeInTheDocument()
    expect(b.querySelector('.nivel-explica')).toBeNull()
    expect(within(b).getByText('1 hipótese')).toBeInTheDocument()
  })

  it('SKC com termo criado pelo usuário (decisão 41): o rótulo guardado é o nome, com o marcador', () => {
    desenhar({}, { iconological: [skc('HY-testeaaa-4', 'iconological', 'termo só meu', { termos: [{ id: 'GL-testeaaa-1', rotulo: 'termo só meu' }] })] })
    const linha = bloco('Iconológico').querySelector('[data-hipotese-linha="HY-testeaaa-4"]') as HTMLElement
    expect(linha).toHaveTextContent('termo só meu')
    expect(linha.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(3)
  })

  it('SKC sem trecho: o sinal «◌» na segunda linha, junto do alvo', () => {
    desenhar({}, { iconographic: [skc('HY-testeaaa-1', 'iconographic', 'forma de teste')] })
    const sobre = bloco('Iconográfico').querySelector('.item-hipotese-linha-sobre')!
    expect(sobre).toHaveTextContent('objeto inteiro ◌sem trecho no texto')
    expect(sobre.querySelector('.item-hipotese-sem-trecho')).toHaveAttribute('data-tip', 'sem trecho no texto')
  })
})

describe('hipóteses sobre outros objetos', () => {
  beforeEach(() => instalarMatchMedia(375))

  const outra = () => livro('HY-900110', 'iconographic', 'figura de outro', { alvo: { tipo: 'item', id: 'IT-2', numero: 'CA00002', itemId: 'IT-2', rotulo: null } })

  it('o bloco «Sobre outros objetos» não leva marcador no título, e cada linha leva o do próprio nível', () => {
    desenhar({}, {}, [outra()])
    const b = bloco('Sobre outros objetos')
    expect(b.querySelector('.nivel-cabeca svg')).toBeNull()
    const linha = b.querySelector('[data-hipotese-linha="HY-900110"]') as HTMLElement
    expect(linha.querySelectorAll('rect[data-cheio="true"]')).toHaveLength(2)
    expect(within(b).getByText('1 hipótese')).toBeInTheDocument()
  })

  it('o mesmo termo dito de várias peças é uma linha, com o número de cada peça (28/12/2026); com mais de quatro, «e mais n»', () => {
    const de = (id: string, numero: string, nome = 'figura de outro') => livro(id, 'iconographic', nome, { alvo: { tipo: 'item', id: numero, numero, itemId: numero, rotulo: null } })
    desenhar({}, {}, [de('HY-1', 'CA00002'), de('HY-2', 'CA00003'), ...[4, 5, 6, 7, 8].map((n) => de(`HY-1${n}`, `CA0000${n}`, 'outra coisa'))])
    const b = bloco('Sobre outros objetos')
    const linhas = [...b.querySelectorAll('[data-hipotese-linha]')]
    expect(linhas).toHaveLength(2)
    expect(linhas[0]!.querySelector('.item-hipotese-linha-sobre')).toHaveTextContent('CA00002, CA00003')
    expect(linhas[1]!.querySelector('.item-hipotese-linha-sobre')).toHaveTextContent('CA00004, CA00005, CA00006 e mais 2')
    expect(within(b).getByText('2 hipóteses')).toBeInTheDocument()
  })

  it('aqui os níveis se misturam, então o nível de cada linha CONTINUA no nome do link, mas depois do termo («figura de outro, …, nível iconográfico»)', () => {
    desenhar({}, {}, [outra(), livro('HY-900111', 'iconological', 'ideia de outro', { alvo: { tipo: 'item', id: 'IT-2', numero: 'CA00002', itemId: 'IT-2', rotulo: null } })])
    const b = bloco('Sobre outros objetos')
    const um = within(b).getByRole('link', { name: /^figura de outro/ })
    expect(um).toHaveAccessibleName(/^figura de outro.*nível iconográfico/)
    expect(within(b).getByRole('link', { name: /^ideia de outro.*nível iconológico/ })).toBeInTheDocument()
    expect(um.getAttribute('aria-label') ?? um.textContent).not.toMatch(/^nível/)
  })
})

describe('hipóteses iguais de fontes diferentes numa linha só (O-1, 04/12/2026)', () => {
  const bloco = (nome: string) => screen.getByRole('region', { name: nome })

  it('o mesmo termo, alvo e certeza em duas fontes: uma linha, com as marcas das duas, que abre a que tem trecho', () => {
    const a = livro('HY-1', 'iconographic', 'deusa de teste', { publicacao: 'IPIAO', ancora: null })
    const b = livro('HY-2', 'iconographic', 'deusa de teste', { publicacao: 'GGG' })
    desenhar({ iconographic: [a, b] })
    const linhas = bloco('Iconográfico').querySelectorAll('[data-hipotese-linha]')
    expect(linhas).toHaveLength(1)
    expect(linhas[0]).toHaveAttribute('data-hipotese-linha', 'HY-2')
    expect(linhas[0]!.querySelector('.item-hipotese-linha-fontes')).toHaveTextContent('IPIAO · GGG')
    // com trecho (a do GGG): sem o sinal
    expect(linhas[0]!.querySelector('.item-hipotese-sem-trecho')).toBeNull()
    expect(within(bloco('Iconográfico')).getByText('1 hipótese')).toBeInTheDocument()
    expect(contarHipoteses({ hipotesesPorNivel: { pre_iconographic: [], iconographic: [a, b], iconological: [] } })).toBe(1)
    expect(irmasDaHipotese({ hipotesesPorNivel: { pre_iconographic: [], iconographic: [a, b], iconological: [] } }, 'HY-2').map((h) => h.id)).toEqual(['HY-1'])
  })

  const noElemento = (id: string, rotulo: string) => ({ alvo: { tipo: 'element' as const, id, numero: null, itemId: 'IT-1', rotulo } })
  it('de trechos diferentes, com outra certeza, ou num elemento em um livro e na peça inteira no outro: uma linha só (28/12/2026)', () => {
    const hs = [
      livro('HY-1', 'iconographic', 'deusa de teste', { publicacao: 'IPIAO', modalidade: 'possible' }),
      livro('HY-2', 'iconographic', 'deusa de teste', { publicacao: 'IPIAO' }),
      livro('HY-3', 'iconographic', 'deusa de teste', { publicacao: 'GGG', modalidade: 'possible' }),
      livro('HY-4', 'iconographic', 'deusa de teste', { publicacao: 'CSSL', ...noElemento('E', 'ramo') }),
      livro('HY-5', 'iconographic', 'outra de teste', { publicacao: 'GGG' }),
      livro('HY-6', 'iconographic', 'deusa de teste', { publicacao: 'GGG', modalidade: 'questioned' }),
    ]
    const grupos = agruparHipoteses(hs)
    expect(grupos.map((g) => g.todas.map((h) => h.id))).toEqual([['HY-1', 'HY-2', 'HY-3', 'HY-4'], ['HY-5'], ['HY-6']])
    expect(grupos[0]!.fontes).toEqual(['IPIAO', 'GGG', 'CSSL'])
    // a mais certa é a que a linha abre
    expect(grupos[0]!.principal.id).toBe('HY-2')
    desenhar({ iconographic: hs })
    const linha = bloco('Iconográfico').querySelector('[data-hipotese-linha="HY-2"]')!
    // o elemento que um dos livros diz; e o sinal da dúvida junto da marca do livro que duvida, e só ali
    expect(linha.querySelector('.item-hipotese-linha-sobre')).toHaveTextContent('ramo')
    expect(linha.querySelector('.item-hipotese-linha-certeza')).toHaveTextContent('IPIAO · GGG possível · CSSL')
    expect(linha.querySelectorAll('[data-certeza]')).toHaveLength(1)
  })

  it('o mesmo termo em dois elementos da peça: cada um na sua linha, e a da peça inteira na dela', () => {
    const grupos = agruparHipoteses([
      livro('HY-1', 'iconographic', 'deusa de teste', noElemento('A', 'à esquerda')),
      livro('HY-2', 'iconographic', 'deusa de teste', noElemento('B', 'à direita')),
      livro('HY-3', 'iconographic', 'deusa de teste'),
    ])
    expect(grupos.map((g) => g.todas.map((h) => h.id))).toEqual([['HY-1'], ['HY-2'], ['HY-3']])
  })

  it('no nível iconológico, o nome próprio vem com o que se diz dele: três frases, três linhas diferentes', () => {
    const deus = { glId: 'GL-000009', pt: 'Deus de Teste', de: 'Testgott', figura: true as const }
    const de = (id: string, nivel: Hipotese['nivel'], outros: Hipotese['termos'], mais: Partial<Hipotese> = {}) => livro(id, nivel, 'x', { termos: [deus, ...outros], ...mais })
    const vida = { glId: 'GL-000010', pt: 'vida de teste', de: null }
    const sol = { glId: 'GL-000011', pt: 'sol de teste', de: null }
    desenhar({ iconographic: [de('HY-1', 'iconographic', [vida])], iconological: [de('HY-2', 'iconological', [vida]), de('HY-3', 'iconological', [sol], { modalidade: 'probable' }), de('HY-4', 'iconological', [vida], { modalidade: 'possible' })] })
    const nomes = (n: string) => [...bloco(n).querySelectorAll('.item-hipotese-linha-nome')].map((x) => x.textContent)
    expect(nomes('Iconográfico')).toEqual(['Deus de Teste'])
    expect(nomes('Iconológico')).toEqual(['Deus de Teste: vida de teste', 'Deus de Teste: sol de teste'])
  })

  it('no nível iconológico, a figura seguida de outra figura leva o que se diz dela, e não a outra figura', () => {
    const cetro = { glId: 'GL-000012', pt: 'cetro de teste', de: null, figura: true as const }
    const flor = { glId: 'GL-000013', pt: 'flor de teste', de: null, figura: true as const }
    const poder = { glId: 'GL-000014', pt: 'poder de teste', de: null }
    desenhar({ iconological: [livro('HY-1', 'iconological', 'x', { termos: [cetro, flor, poder] }), livro('HY-2', 'iconological', 'x', { termos: [cetro, flor] }), livro('HY-3', 'iconological', 'x', { termos: [poder, cetro] })] })
    expect([...bloco('Iconológico').querySelectorAll('.item-hipotese-linha-nome')].map((x) => x.textContent)).toEqual(['cetro de teste: poder de teste', 'cetro de teste: flor de teste', 'poder de teste'])
  })

  it('o que o livro diz da peça e do tipo dela, com o mesmo termo: uma linha, a da peça, com o número de trechos', () => {
    const doTipo = { grupo: 'GR-TESTE', titulo: 'Tipo de teste', pecas: 3 }
    const a = livro('HY-1', 'iconological', 'deusa de teste', { publicacao: 'TESTE', doTipo, citacaoPt: 'uma frase' })
    const b = livro('HY-2', 'iconological', 'deusa de teste', { publicacao: 'TESTE', citacaoPt: 'outra frase' })
    const c = livro('HY-3', 'iconological', 'deusa de teste', { publicacao: 'TESTE', doTipo, citacaoPt: 'mais uma frase' })
    // da mesma frase de `a`: não é outro trecho
    const d = livro('HY-5', 'iconological', 'deusa de teste', { publicacao: 'TESTE', doTipo, citacaoPt: 'uma frase' })
    desenhar({ iconological: [a, b, c, d, livro('HY-4', 'iconological', 'outra de teste', { publicacao: 'TESTE' })] })
    const linhas = [...bloco('Iconológico').querySelectorAll('[data-hipotese-linha]')]
    expect(linhas.map((l) => l.getAttribute('data-hipotese-linha'))).toEqual(['HY-2', 'HY-4'])
    expect(linhas[0]!.querySelector('.item-hipotese-linha-sobre')).toHaveTextContent('objeto inteiro · 3 trechos')
    expect(linhas[1]!.querySelector('.item-hipotese-linha-sobre')).not.toHaveTextContent('trecho')
    expect(within(bloco('Iconológico')).getByText('2 hipóteses')).toBeInTheDocument()
  })

  it('o objeto de uma fonte só: a linha não leva marca de fonte (O-8)', () => {
    desenhar({ iconographic: [livro('HY-1', 'iconographic', 'deusa de teste', { publicacao: 'IPIAO' })] })
    expect(bloco('Iconográfico').querySelector('.item-hipotese-linha-fontes')).toBeNull()
  })
})

describe('a certeza (22/12/2026): só a dúvida ganha sinal, e a questionada pela fonte fica à parte', () => {
  beforeEach(() => {
    localStorage.clear()
    instalarMatchMedia(375)
  })
  const deusa = livro('HY-900201', 'iconographic', 'deusa de teste', { modalidade: 'questioned' })
  const escrita = livro('HY-900202', 'iconographic', 'escrita de teste', { modalidade: 'probable' })
  const letra = livro('HY-900203', 'pre_iconographic', 'letra de teste')
  const sinal = (id: string) => document.querySelector(`[data-hipotese-linha="${id}"] [data-certeza]`)?.getAttribute('data-certeza') ?? null

  it('≈ provável e ? possível à direita da linha, com a palavra para o leitor de tela; afirmada, nenhum sinal', () => {
    desenhar({ pre_iconographic: [letra], iconographic: [escrita, livro('HY-900204', 'iconographic', 'leão de teste', { modalidade: 'possible' })] })
    expect([sinal('HY-900202'), sinal('HY-900204'), sinal('HY-900203')]).toEqual(['probable', 'possible', null])
    expect(screen.getByRole('link', { name: /escrita de teste.*provável/ })).toBeInTheDocument()
  })

  it('a questionada sai do nível e da contagem, para «Questionadas pela fonte», que fecha e lembra', async () => {
    const { unmount } = desenhar({ pre_iconographic: [letra], iconographic: [deusa, escrita] })
    expect(within(bloco('Iconográfico')).queryByText('deusa de teste')).toBeNull()
    expect(within(bloco('Iconográfico')).getByText('1 hipótese')).toBeInTheDocument()
    const grupo = screen.getByRole('region', { name: 'Hipóteses questionadas pela fonte' })
    const botao = within(grupo).getByRole('button', { name: /Questionadas pela fonte\s*1/ })
    expect(botao).toHaveAttribute('aria-expanded', 'true')
    expect(within(grupo).getByRole('link', { name: /deusa de teste/ })).toHaveAttribute('data-hipotese-linha', 'HY-900201')
    // o sinal está no título do grupo, não em cada linha
    expect(sinal('HY-900201')).toBeNull()
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-expanded', 'false')
    expect(within(grupo).queryByRole('link', { name: /deusa de teste/ })).toBeNull()
    unmount()
    desenhar({ iconographic: [deusa] })
    expect(screen.getByRole('button', { name: /Questionadas pela fonte/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: 'Iconográfico' })).toBeNull()
  })

  it('a contagem da seção não conta as questionadas; só com elas, nenhum número (nem zero)', () => {
    const de = (iconographic: Hipotese[]) => ({ hipotesesPorNivel: { pre_iconographic: [letra], iconographic, iconological: [] } })
    expect(contarHipoteses(de([deusa, escrita]))).toBe(2)
    expect(contarHipoteses({ hipotesesPorNivel: { pre_iconographic: [], iconographic: [deusa], iconological: [] } })).toBeNull()
    expect(contarHipoteses({ hipotesesPorNivel: { pre_iconographic: [], iconographic: [], iconological: [] } })).toBe(0)
  })

  it('a SKC marcada questionada vai para o mesmo grupo', () => {
    desenhar({ iconographic: [escrita] }, { iconographic: [skc('HY-testeaaa-9', 'iconographic', 'dúvida minha', { modalidade: 'questioned' })] })
    expect(within(screen.getByRole('region', { name: 'Hipóteses questionadas pela fonte' })).getByRole('link', { name: /dúvida minha/ })).toBeInTheDocument()
    expect(within(bloco('Iconográfico')).getByText('1 hipótese')).toBeInTheDocument()
  })
})
