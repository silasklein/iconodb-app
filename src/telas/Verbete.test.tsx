import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { registrar } from '../usuario/estado'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'

/** O verbete do livro abre em modo de leitura (G-1, 04/12/2026): «Editar» abre a edição da forma (no-op quando já aberta). */
async function abrirEdicao() {
  const b = screen.queryByRole('button', { name: 'Editar o verbete' })
  if (b) await userEvent.click(b)
  await abrirDados()
}

/** No celular, «Dados do verbete» começa fechada (sanfonas, 18/12/2026): abre (no-op quando já aberta). */
async function abrirDados() {
  const d = screen.queryByRole('button', { name: 'Dados do verbete' })
  if (d && d.getAttribute('aria-expanded') === 'false') await userEvent.click(d)
}


vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
})
afterAll(() => usarMotor(null))
afterEach(() => {
  instalarMatchMedia(375)
  vi.restoreAllMocks()
})

function comAreaDeTransferencia() {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return writeText
}

/** O valor de uma linha da lista de definições, pelo rótulo. */
const dt = (escopo: HTMLElement, rotulo: string) => within(escopo).getByText(rotulo, { selector: 'dt' }).nextElementSibling as HTMLElement

describe('revisão 4: o locator que não se lê fica como veio, sem a publicação colada com vírgula', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE pub_TESTE.hypothesis SET locator = 'Nr. 1' WHERE id = 'HY-900001'")
    await executar("UPDATE pub_TESTE.hypothesis SET locator = 'S. 12' WHERE id = 'HY-900003'")
  })
  afterAll(async () => usarMotor(await bancoDeTeste()))

  it('"Nr. 1" (sem a obra) e "S. 12" aparecem sem a obra, «nº 1» e «p. 12», nem "TESTE: 1" nem "TESTE, S. 12"', async () => {
    renderizarRota('/verbete/GL-900001')
    const hipoteses = await screen.findByRole('region', { name: 'Hipóteses com este termo' })
    const linhas = within(hipoteses).getAllByRole('link')
    expect(within(linhas[0]!).getByText(/iconográfico · afirmada/)).toHaveTextContent(/afirmada · nº 1$/)
    expect(within(linhas[1]!).getByText(/iconográfico · provável/)).toHaveTextContent(/provável · p\. 12$/)
    expect(hipoteses).not.toHaveTextContent('TESTE')
  })
})

describe('Verbete (celular)', () => {
  it('abre em modo de leitura (G-1, 04/12/2026): sem o campo da forma até «Editar»; «Concluir a edição» o recolhe', async () => {
    renderizarRota('/verbete/GL-900001')
    await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })
    expect(screen.queryByRole('textbox', { name: 'Forma em português' })).toBeNull()
    const editar = screen.getByRole('button', { name: 'Editar o verbete' })
    expect(editar).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: /^Mesclar com outro verbete/ })).toBeInTheDocument()
    await userEvent.click(editar)
    expect(screen.getByRole('textbox', { name: 'Forma em português' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Concluir a edição' }))
    expect(screen.queryByRole('textbox', { name: 'Forma em português' })).toBeNull()
  })

  it('mostra o nome, o tipo, o estado e o código', async () => {
    renderizarRota('/verbete/GL-900001')
    expect(await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })).toBeInTheDocument()
    await abrirEdicao()
    expect(screen.getByText('Conceito · aprovado')).toBeInTheDocument()
    expect(screen.getByText('GL-900001')).toHaveClass('codigo')
    expect(screen.getByRole('link', { name: 'Voltar ao glossário' })).toHaveAttribute('href', '#/glossario')
  })

  it('mostra a forma em uso, a proposta original, o alemão, o inglês, o pai, o Iconclass e o SSSL', async () => {
    renderizarRota('/verbete/GL-900003')
    expect(await screen.findByRole('heading', { level: 1, name: 'olhos (forma de botão)' })).toBeInTheDocument()
    await abrirEdicao()
    const forma = screen.getByRole('region', { name: 'Forma em português' })
    // Tarefa 11: a forma em português é o campo editável; a proposta original, embaixo dele; a do tradutor, só se difere.
    expect(within(forma).getByRole('textbox', { name: 'Forma em português' })).toHaveValue('olhos (forma de botão)')
    expect(within(forma).getByText('Proposta original: olhos (forma de botão)')).toBeInTheDocument()
    expect(within(forma).getByText('Proposta do tradutor')).toBeInTheDocument()
    expect(within(forma).getByText('olhos de botão', { selector: 'dd' })).toBeInTheDocument()
    expect(within(forma).getByText('No texto corrido')).toBeInTheDocument()
    expect(within(forma).getByText('olho em forma de botão', { selector: 'dd' })).toBeInTheDocument()
    expect(within(forma).getByText('masculino')).toBeInTheDocument()
    expect(screen.getByText('Probeknopfaugen', { selector: 'dd' })).toHaveAttribute('lang', 'de')
    expect(screen.getByText('test button eyes', { selector: 'dd' })).toBeInTheDocument()
  })

  it('Tarefa 11: só a forma em português é campo de entrada (o resto é leitura); Aprovar nos a revisar, "Aprovado por você" nos aprovados; sem botão Salvar', async () => {
    const { container, unmount } = renderizarRota('/verbete/GL-900003')
    await screen.findByRole('heading', { level: 1, name: 'olhos (forma de botão)' })
    await abrirEdicao()
    expect(container.querySelectorAll('input, textarea, select, [contenteditable="true"]')).toHaveLength(1)
    expect(screen.getByRole('textbox', { name: 'Forma em português' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Salvar|Voltar à proposta/ })).not.toBeInTheDocument()
    // aprovado no pacote
    expect(screen.queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
    // T17-B-11: a aprovação veio do pacote e ninguém a tocou: não é «por você»
    expect(screen.getByText('Aprovado')).toBeInTheDocument()
    expect(screen.queryByText('Aprovado por você')).toBeNull()
    unmount()
    renderizarRota('/verbete/GL-900008')
    await screen.findByRole('heading', { level: 1 })
    await abrirEdicao()
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeInTheDocument()
  })

  it('traz o pai (link), o Iconclass e o SSSL com os rótulos', async () => {
    renderizarRota('/verbete/GL-900007')
    expect(await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })).toBeInTheDocument()
    await abrirEdicao()
    // facetas do glossário (18/12/2026): o pai é o «Mais amplo» do «Lugar no tesauro», com o tipo da relação, e está na trilha
    const lugar = screen.getByRole('region', { name: 'Lugar no tesauro' })
    expect(within(lugar).getByRole('link', { name: 'leão-de-teste' })).toHaveAttribute('href', '/verbete/GL-900001')
    expect(dt(lugar, 'Mais amplo')).toHaveTextContent('leão-de-teste · é um tipo de')
    expect(dt(lugar, 'Faceta')).toHaveTextContent('Posturas, gestos e ações · pelo termo mais amplo')
    const trilha = screen.getByRole('navigation', { name: 'Trilha no tesauro' })
    expect(within(trilha).getAllByRole('link').map((l) => l.textContent)).toEqual(['Posturas, gestos e ações', 'leão-de-teste'])
    expect(screen.getByText('Conceito · a revisar')).toBeInTheDocument()
  })

  it('T17-B-12: o pai mostra o nome de agora (a forma em uso do pai)', async () => {
    await registrar('verbete', 'GL-900001', 'alterar', { formaEmUso: 'cria-mãe de teste' })
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await abrirEdicao()
    expect(await screen.findByRole('link', { name: 'cria-mãe de teste' })).toHaveAttribute('href', '/verbete/GL-900001')
    await registrar('verbete', 'GL-900001', 'alterar', { formaEmUso: null })
  })

  it('Iconclass com a notação e o texto, SSSL com o código e o rótulo, definição e grafias', async () => {
    renderizarRota('/verbete/GL-900001')
    await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })
    await abrirEdicao()
    const dados = screen.getByRole('region', { name: 'Dados do verbete' })
    // a Iconclass e a SSSL ficam no «Lugar no tesauro» (correspondências; facetas do glossário, 18/12/2026)
    const lugar = screen.getByRole('region', { name: 'Lugar no tesauro' })
    expect(within(lugar).getByText('99A1')).toHaveClass('codigo')
    expect(within(lugar).getByText(/leão-de-teste \(inventado\)/)).toBeInTheDocument()
    expect(within(lugar).getByText('9.1')).toHaveClass('codigo')
    expect(within(lugar).getByText(/Invented test animal/)).toBeInTheDocument()
    expect(dt(lugar, 'Faceta')).toHaveTextContent('Posturas, gestos e ações · pela SSSL')
    expect(within(dados).getByText('Leão inventado para os testes do aplicativo.')).toBeInTheDocument()
    // «Outras grafias» sem o que a página já mostra (G-2, 04/12/2026): «Testlöwe» é o alemão, na linha de cima
    expect(within(dados).getByText('Outras grafias').nextElementSibling).toHaveTextContent(/^Testlöwen$/)
  })

  it('lista os objetos do termo (cartões que levam ao item) e as hipóteses (que levam ao item, aberta)', async () => {
    renderizarRota('/verbete/GL-900001')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    const cartoes = within(objetos).getAllByRole('link')
    expect(cartoes.map((a) => a.getAttribute('href'))).toEqual(['/item/CA00001', '/item/CA00002'])
    expect(within(objetos).getByText('2', { selector: '.codigo' })).toBeInTheDocument()

    const hipoteses = screen.getByRole('region', { name: 'Hipóteses com este termo' })
    const linhas = within(hipoteses).getAllByRole('link')
    expect(linhas.map((a) => a.getAttribute('href'))).toEqual(['/item/CA00001?hipotese=HY-900001', '/item/CA00002?hipotese=HY-900003'])
    expect(within(linhas[0]!).getByText('CA00001')).toBeInTheDocument()
    expect(within(linhas[0]!).getByText(/Testlöwen/)).toHaveAttribute('lang', 'de')
    expect(within(linhas[0]!).getByText(/iconográfico · afirmada/)).toBeInTheDocument()
    expect(within(linhas[1]!).getByText(/iconográfico · provável/)).toBeInTheDocument()
    // Decisão 39: o locator do pacote ("TESTE I, Nr. 1") aparece no formato com dois pontos.
    expect(within(linhas[0]!).getByText(/iconográfico · afirmada/)).toHaveTextContent(/· TESTE I: 1$/)
    expect(hipoteses).not.toHaveTextContent('Nr.')
  })

  it('a hipótese do livro com o nível revisto pela pessoa mostra o nível que vale (Parte 2C, bloco 3, Tarefa 13)', async () => {
    await registrar('nivel', 'HY-900001', 'criar', { nivel: 'iconological' })
    renderizarRota('/verbete/GL-900001')
    const hipoteses = await screen.findByRole('region', { name: 'Hipóteses com este termo' })
    await waitFor(() => expect(within(hipoteses).getAllByRole('link')[0]).toHaveTextContent(/iconológico · afirmada/))
    expect(within(hipoteses).getAllByRole('link')[1]).toHaveTextContent(/iconográfico · provável/)
    await registrar('nivel', 'HY-900001', 'excluir')
    await waitFor(() => expect(within(hipoteses).getAllByRole('link')[0]).toHaveTextContent(/iconográfico · afirmada/))
  })

  it('a peça em que a fonte só questiona o termo sai da contagem e da grade, para «Questionados pela fonte»; a dúvida ganha sinal no cartão (22/12/2026)', async () => {
    localStorage.clear()
    renderizarRota('/verbete/GL-900002')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    expect(objetos.querySelector('.sanfona-secao-topo')).toHaveTextContent('1 objeto')
    const questionados = within(objetos).getByRole('region', { name: 'Objetos em que a fonte questiona este termo' })
    const botao = within(questionados).getByRole('button', { name: /Questionados pela fonte\s*1/ })
    expect(within(questionados).getAllByRole('link')).toHaveLength(1)
    await userEvent.click(botao)
    expect(within(questionados).queryByRole('link')).toBeNull()
    localStorage.clear()
  })

  it('no cartão, o sinal da dúvida vem ao lado do número', async () => {
    renderizarRota('/verbete/GL-900001')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    const sinais = Object.fromEntries([...objetos.querySelectorAll('.cartao-numero')].map((n) => [/^\w+/.exec(n.textContent!)![0], n.querySelector('[data-certeza]')?.getAttribute('data-certeza') ?? null]))
    expect(sinais).toMatchObject({ CA00001: null, CA00002: 'probable' })
  })

  it('um verbete de sítio lista os objetos achados lá', async () => {
    renderizarRota('/verbete/GL-900004')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    expect(within(objetos).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/item/CA00001', '/item/CA00002', '/item/BA00001'])
  })

  it('o ícone de busca leva à busca por este termo', async () => {
    renderizarRota('/verbete/GL-900001')
    const busca = await screen.findByRole('link', { name: 'Buscar objetos com este termo' })
    expect(busca.getAttribute('href')).toBe(`#/busca?q=${encodeURIComponent('leão-de-teste')}&escopo=termo`)
  })

  it('"Copiar referência" copia o nome com o código e avisa "Referência copiada"', async () => {
    const writeText = comAreaDeTransferencia()
    renderizarRota('/verbete/GL-900001')
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar referência' }))
    expect(writeText).toHaveBeenCalledWith('leão-de-teste (GL-900001)')
    expect(await screen.findByRole('status')).toHaveTextContent('Referência copiada')
  })

  it('verbete que não existe: aviso e volta ao glossário', async () => {
    renderizarRota('/verbete/GL-000000')
    expect(await screen.findByRole('heading', { level: 1, name: 'Verbete não encontrado' })).toBeInTheDocument()
    await abrirEdicao()
    expect(screen.getByRole('link', { name: 'Ver o glossário' })).toHaveAttribute('href', '/glossario')
  })
})

describe('Verbete (computador)', () => {
  beforeEach(() => instalarMatchMedia(1280))

  it('o detalhe à direita traz o nome em segundo nível, as ações e os dados', async () => {
    renderizarRota('/verbete/GL-900001')
    expect(await screen.findByRole('heading', { level: 2, name: 'leão-de-teste' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Buscar objetos com este termo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copiar referência' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Voltar ao glossário' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Objetos com este termo' })).toBeInTheDocument())
  })
})

describe('Verbete: direção do texto e unidades', () => {
  it('as formas em árabe e hebraico levam dir="auto" num <bdi> (e a língua no dd)', async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE main.glossary_entry SET ar = 'مرد', he = 'מרדוך' WHERE id = 'GL-900004'")
    renderizarRota('/verbete/GL-900004')
    await screen.findByRole('heading', { level: 1, name: 'Maḥteṣ Teste' })
    await abrirEdicao()
    // fix round 1 da Tarefa 12 (N2): a direção num <bdi>, para o texto correr rtl sem ir para a borda da coluna
    expect(screen.getByText('مرد', { selector: 'bdi' })).toHaveAttribute('dir', 'auto')
    expect(screen.getByText('מרדוך', { selector: 'bdi' })).toHaveAttribute('dir', 'auto')
    expect(screen.getByText('مرد', { selector: 'bdi' }).closest('dd')).toHaveAttribute('lang', 'ar')
    expect(screen.getByText('מרדוך', { selector: 'bdi' }).closest('dd')).toHaveAttribute('lang', 'he')
    usarMotor(await bancoDeTeste())
  })

  it('as contagens das seções dizem a unidade ("2 objetos", "2 hipóteses")', async () => {
    renderizarRota('/verbete/GL-900001')
    const objetos = await screen.findByRole('region', { name: 'Objetos com este termo' })
    expect(within(objetos).getByText('2', { selector: '.codigo' })).toHaveTextContent('2 objetos')
    const hipoteses = screen.getByRole('region', { name: 'Hipóteses com este termo' })
    expect(within(hipoteses).getByText('2', { selector: '.codigo' })).toHaveTextContent('2 hipóteses')
  })
})
