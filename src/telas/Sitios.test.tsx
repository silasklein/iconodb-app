import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(usarFoldDoPacoteSintetico)
afterEach(() => {
  instalarMatchMedia(375)
  usarMotor(null)
})

const linhas = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/sitio/'))

describe('Sítios sem região no pacote (R18: uma lista alfabética com letras)', () => {
  beforeEach(async () => usarMotor(await bancoDeTeste()))

  it('lista os sítios com a coordenada em graus, a contagem de objetos e «Mostrar no mapa» (celular)', async () => {
    renderizarRota('/sitios')
    expect(screen.getByRole('heading', { level: 1, name: 'Sítios' })).toBeInTheDocument()
    // Tarefa 6c: enquanto carrega, «Todas» sem o «0» (antes dizia que não havia nenhum sítio)
    expect(screen.getByRole('button', { name: 'Todas, carregando' })).toHaveTextContent(/^Todas$/)
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    expect(screen.getByRole('button', { name: 'Todas, 10 sítios' })).toHaveTextContent('Todas10')
    // TESTE-3: o sítio do usuário publicado pelo pipeline (Tarefa 16)
    // Pacote 8: TESTE-5 a TESTE-8 a mais; TESTE-4, mesclado em TESTE-2, não aparece. Pacote 11: TESTEG-9 «Tell Achado Teste».
    // Tarefa 24b da Nunn: os dois sítios do Anhang da TESTEN (TESTEN-11 sem coordenada, TESTEN-10 com ela).
    await waitFor(() =>
      expect(linhas().map((a) => a.getAttribute('href'))).toEqual([
        '/sitio/TESTE-5',
        '/sitio/TESTEN-11',
        '/sitio/TESTE-8',
        '/sitio/TESTE-1',
        '/sitio/TESTE-7',
        '/sitio/TESTEG-9',
        '/sitio/TESTEN-10',
        '/sitio/TESTE-2',
        '/sitio/TESTE-3',
        '/sitio/TESTE-6',
      ]),
    )
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['A', 'H', 'M', 'T'])
    const tell = screen.getByRole('link', { name: /^Tell Probe Teste/ })
    expect(within(tell).getByText('31,913 N · 35,207 E · Levante Sul')).toBeInTheDocument()
    // o número leva a unidade em texto escondido, para o leitor de tela ("4 objetos": os 3 do catálogo e a figura do TESTEG-2,
    // mesclado no TESTE-2 pelo número, M6)
    await waitFor(() => expect(tell.closest('.sitio-linha')).toHaveTextContent('4 objetos'))
    expect(within(screen.getByRole('link', { name: /^Maḥteṣ Teste/ })).getByText(/^\d+,\d{3} N · \d+,\d{3} E · Levante Sul$/)).toBeInTheDocument()
    expect(screen.getByText('10 sítios · 7 com coordenada')).toBeInTheDocument()
    // «Mostrar no mapa» é um botão (o mapa é do app, sem link externo): leva ao ponto do sítio
    expect(screen.getByRole('button', { name: 'Mostrar Tell Probe Teste no mapa' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /no mapa$/ })).not.toBeInTheDocument()
  })

  it('há o "Novo sítio" (Tarefa 12); as linhas do livro não levam a marca SKC', async () => {
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    expect(screen.getByRole('link', { name: 'Novo sítio' })).toHaveAttribute('href', '/sitios/novo')
    expect(screen.queryByText('SKC')).not.toBeInTheDocument()
  })

  it('a busca acha o nome com a dobra ("mahtes") e também a grafia impressa', async () => {
    renderizarRota('/sitios')
    const campo = await screen.findByRole('searchbox', { name: 'Buscar sítio' })
    await userEvent.type(campo, 'mahtes')
    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(screen.getByRole('link', { name: /^Maḥteṣ Teste/ })).toBeInTheDocument()
    await userEvent.clear(campo)
    await userEvent.type(campo, 'zzzz')
    expect(await screen.findByText('Nenhum sítio encontrado.')).toBeInTheDocument()
  })

  it('no computador a lista fica à esquerda e, sem sítio aberto, o mapa à direita (Tarefa 19)', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    expect(await screen.findByRole('group', { name: 'Mapa dos sítios' })).toBeInTheDocument()
    expect(screen.queryByText('Escolha um sítio na lista.')).not.toBeInTheDocument()
  })
})

describe('Sítios agrupados pela região (verbete-pai do nome do sítio, R18)', () => {
  beforeEach(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE main.glossary_entry SET parent_id = 'GL-900001' WHERE id = 'GL-900004'")
  })

  it('celular: cada região abre e fecha; os sítios sem região vão para "Sem região", no fim', async () => {
    renderizarRota('/sitios')
    const regiao = await screen.findByRole('button', { name: /leão-de-teste/ })
    expect(regiao).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: /^Maḥteṣ Teste/ })).toBeInTheDocument()
    const sem = screen.getByRole('button', { name: /Sem região/ })
    expect(sem).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: /^Tell Probe Teste/ })).not.toBeInTheDocument()
    expect(regiao.compareDocumentPosition(sem) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(sem)
    expect(sem).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: /^Tell Probe Teste/ })).toBeInTheDocument()
    await userEvent.click(regiao)
    expect(screen.queryByRole('link', { name: /^Maḥteṣ Teste/ })).not.toBeInTheDocument()
  })

  it('celular: buscar abre as regiões que têm acertos', async () => {
    renderizarRota('/sitios')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Buscar sítio' }), 'tell')
    expect(await screen.findByRole('link', { name: /^Tell Probe Teste/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /leão-de-teste/ })).not.toBeInTheDocument()
  })

  it('computador: as regiões são cabeçalhos', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['leão-de-teste', 'Sem região'])
    expect(screen.queryByRole('button', { name: /leão-de-teste/ })).not.toBeInTheDocument()
  })
})

describe('Sítios: filtro no endereço e a região aberta', () => {
  beforeEach(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar("UPDATE main.glossary_entry SET parent_id = 'GL-900001' WHERE id = 'GL-900004'")
  })

  it('?filtro= vai para o campo e para a lista', async () => {
    renderizarRota('/sitios?filtro=tell')
    expect(await screen.findByRole('searchbox', { name: 'Buscar sítio' })).toHaveValue('tell')
    expect(await screen.findByRole('link', { name: /^Tell Probe Teste/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Maḥteṣ Teste/ })).not.toBeInTheDocument()
  })

  it('a região que vem aberta é a primeira da lista inteira, pelo nome, e o que o usuário abriu ou fechou fica depois de buscar', async () => {
    renderizarRota('/sitios')
    const primeira = await screen.findByRole('button', { name: /leão-de-teste/ })
    const sem = screen.getByRole('button', { name: /Sem região/ })
    expect(primeira).toHaveAttribute('aria-expanded', 'true')
    expect(sem).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(sem) // abre "Sem região"
    await userEvent.click(primeira) // fecha a primeira
    const campo = screen.getByRole('searchbox', { name: 'Buscar sítio' })
    await userEvent.type(campo, 'tell') // buscar abre o que tem acerto
    expect(await screen.findByRole('link', { name: /^Tell Probe Teste/ })).toBeInTheDocument()
    await userEvent.clear(campo)
    await waitFor(() => expect(screen.getByRole('button', { name: /leão-de-teste/ })).toHaveAttribute('aria-expanded', 'false'))
    expect(screen.getByRole('button', { name: /Sem região/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('depois de buscar, "Sem região" (índice 0 na busca) não vira a primeira: volta a ficar fechada', async () => {
    renderizarRota('/sitios')
    await screen.findByRole('button', { name: /leão-de-teste/ })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar sítio' }), 'tell')
    await screen.findByRole('link', { name: /^Tell Probe Teste/ })
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Buscar sítio' }))
    // sem busca, "Sem região" (índice 0 do que sobrou na busca) volta a ser a segunda: fechada
    await waitFor(() => expect(screen.getByRole('button', { name: /Sem região/ })).toHaveAttribute('aria-expanded', 'false'))
  })

  it('computador: o painel volta ao topo e o título é anunciado', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/sitio/TESTE-1')
    await screen.findByRole('heading', { level: 2, name: 'Maḥteṣ Teste' })
    const painel = document.querySelector('.lista-principal') as HTMLElement
    painel.scrollTop = 60
    await userEvent.click(screen.getByRole('link', { name: /^Tell Probe Teste/ }))
    await screen.findByRole('heading', { level: 2, name: 'Tell Probe Teste' })
    expect(painel.scrollTop).toBe(0)
    expect(document.querySelector('[data-anuncio]')).toHaveTextContent('Tell Probe Teste')
  })
})

describe('Sítios: coordenada 0', () => {
  beforeEach(async () => usarMotor(await bancoDeTeste({ escrita: true })))

  it('coordenada com latitude e longitude 0 é coordenada: tem o link do mapa e os graus', async () => {
    await executar('UPDATE pub_TESTE.site SET lat = 0, lon = 0 WHERE id = 2')
    renderizarRota('/sitios')
    await screen.findByRole('button', { name: 'Mostrar Tell Probe Teste no mapa' })
    expect(screen.getByText('0,000 N · 0,000 E')).toBeInTheDocument()
    // pacote 8: 7 sítios na lista, TESTE-5 e TESTE-6 sem coordenada; pacote 11: mais TESTEG-9; Tarefa 24b da Nunn: mais TESTEN-10
    // (com coordenada) e TESTEN-11 (sem)
    expect(screen.getByText(/7 com coordenada/)).toBeInTheDocument()
  })

  it('só uma das duas em 0 e a outra ausente: sem mapa', async () => {
    // Pacote 8: em TESTE-1 (TESTE-2 herdaria a coordenada de TESTE-4, mesclado nele: regra 4 do §5).
    await executar('UPDATE pub_TESTE.site SET lat = 0, lon = NULL WHERE id = 1')
    renderizarRota('/sitios')
    const linha = await screen.findByRole('link', { name: /^Maḥteṣ Teste/ })
    expect(screen.queryByRole('button', { name: 'Mostrar Maḥteṣ Teste no mapa' })).not.toBeInTheDocument()
    expect(within(linha).getByText('sem coordenada')).toBeInTheDocument()
  })

  it('Parte 2C, bloco 2: um objeto que o livro põe no destino e num absorvido conta uma vez (como na página)', async () => {
    // CA00003 (TESTE-0003) também em TESTE-4, mesclado em TESTE-2; CA00001 (TESTE-0001) também, e só ele é novo para TESTE-2
    // (que já conta 4: os 3 do catálogo e a figura do TESTEG-2, mesclado nele pelo número, M6).
    await executar(`INSERT INTO pub_TESTE.assertion (subject_type, subject_id, field, value, site_id, publication) VALUES
                      ('item', 'TESTE-0003', 'findspot', 'Tel Probe Teste', 4, 'TESTE'), ('item', 'TESTE-0001', 'findspot', 'Tel Probe Teste', 4, 'TESTE')`)
    renderizarRota('/sitios')
    await screen.findByRole('link', { name: /^Tell Probe Teste/ })
    const linha = () => document.querySelector('.sitio-linha[data-sitio="TESTE-2"]')
    await waitFor(() => expect(linha()).toHaveTextContent('5 objetos'))
  })

  it('Parte 2C, bloco 2: o destino sem coordenada mostra a do absorvido (TESTE-4, mesclado em TESTE-2) e vai ao mapa com ela', async () => {
    await executar('UPDATE pub_TESTE.site SET lat = NULL, lon = NULL WHERE id = 2')
    renderizarRota('/sitios')
    const linha = await screen.findByRole('link', { name: /^Tell Probe Teste/ })
    await waitFor(() => expect(within(linha).getByText('31,913 N · 35,207 E · Levante Sul')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Mostrar Tell Probe Teste no mapa' })).toBeInTheDocument()
  })
})

describe('Sítios: o filtro por classe do artefato (pedido do usuário, 04/12/2026)', () => {
  beforeEach(async () => usarMotor(await bancoDeTeste()))

  it('a faixa vem recolhida; marcar uma classe filtra a lista, a linha diz «n/total», e «Limpar filtro» desfaz', async () => {
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    const botao = screen.getByRole('button', { name: 'Classe do artefato' })
    expect(botao).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(botao)
    const grupo = screen.getByRole('group', { name: 'Filtrar por classe do artefato' })
    expect(within(grupo).getByRole('button', { name: 'Todas, 10 sítios' })).toHaveAttribute('aria-pressed', 'true')
    // os rótulos curtos (04/12): «· estampar» embaixo de «Selo»; «Impressão»
    expect(within(grupo).getByRole('button', { name: /^Selo de estampar, / })).toHaveTextContent(/^· estampar/)
    expect(within(grupo).getByRole('button', { name: /^Impressão, / })).toBeInTheDocument()
    // os objetos do TESTE têm tipos de artefato inventados (TST.*): «Outros»
    const outros = await within(grupo).findByRole('button', { name: /^Outros, [1-9]/ })
    await userEvent.click(outros)
    await waitFor(() => expect(linhas().length).toBeGreaterThan(0))
    expect(linhas().length).toBeLessThan(10)
    expect(document.querySelector('.sitio-linha .lista-n')).toHaveTextContent(/nos filtros marcados$/)
    expect(screen.getByRole('button', { name: 'Classe do artefato: Outros' })).toHaveTextContent('Classe do artefato · Outros')
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtro' }))
    await waitFor(() => expect(linhas()).toHaveLength(10))
  })
})

describe('Sítios: o filtro de período (pedido do usuário, 29/11/2026)', () => {
  beforeEach(async () => usarMotor(await bancoDeTeste()))

  it('a faixa «Período» vem recolhida; aberta, as siglas com os sítios de cada período, o nome na dica e no rótulo', async () => {
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    const botao = screen.getByRole('button', { name: 'Período' })
    expect(botao).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: 'Filtrar por período' })).not.toBeInTheDocument()
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-expanded', 'true')
    const grupo = screen.getByRole('group', { name: 'Filtrar por período' })
    expect(within(grupo).getByRole('button', { name: 'Todos, 10 sítios' })).toHaveAttribute('aria-pressed', 'true')
    // TESTE-1 e TESTE-2 têm CA e BA; TESTE-2 (com TESTEG-2 mesclado) e TESTEG-9 têm F2; TESTEN-10 tem PE
    await waitFor(() => expect(within(grupo).getByRole('button', { name: 'Calcolítico, 2 sítios' })).toHaveTextContent(/^CA2$/))
    expect(within(grupo).getByRole('button', { name: 'Bronze Antigo, 2 sítios' })).toBeInTheDocument()
    expect(within(grupo).getByRole('button', { name: 'Ferro II, 2 sítios' })).toHaveAttribute('data-tip', 'Ferro II')
    expect(within(grupo).getByRole('button', { name: 'Persa, 1 sítio' })).toBeInTheDocument()
    const vazio = within(grupo).getByRole('button', { name: 'Natufiano, 0 sítios' })
    expect(vazio).toHaveClass('regiao-chip-vazia')
    // «Sem data» (SD) é a última faixa (pedido do usuário, 30/11/2026)
    expect(within(grupo).getAllByRole('button').map((b) => b.getAttribute('data-periodo')).filter(Boolean)).toEqual(['NT', 'NE', 'CA', 'BA', 'BI', 'BM', 'BT', 'F1', 'F2', 'F3', 'PE', 'HE', 'RO', 'BZ', 'SD'])
  })

  it('marcar um período filtra a lista, a linha mostra «n/total», a faixa fechada diz o marcado e «Limpar filtro» desfaz', async () => {
    renderizarRota('/sitios')
    await screen.findAllByRole('link', { name: /^Tell Probe Teste/ })
    await userEvent.click(screen.getByRole('button', { name: 'Período' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Ferro II, 2 sítios' }))
    await waitFor(() => expect(linhas().map((a) => a.getAttribute('href'))).toEqual(['/sitio/TESTEG-9', '/sitio/TESTE-2']))
    const tell = document.querySelector('.sitio-linha[data-sitio="TESTE-2"]')!
    expect(tell.querySelector('.lista-n')).toHaveTextContent(/^1\/4 objetos, 1 nos períodos marcados$/)
    expect(screen.getByRole('status')).toHaveTextContent('2 sítios · F2')
    await userEvent.click(screen.getByRole('button', { name: 'Período: Ferro II' }))
    expect(screen.getByRole('button', { name: 'Período: Ferro II' })).toHaveTextContent('Período · F2')
    // dois períodos somam; a região cruza
    await userEvent.click(screen.getByRole('button', { name: 'Período: Ferro II' }))
    await userEvent.click(screen.getByRole('button', { name: 'Persa, 1 sítio' }))
    await waitFor(() => expect(linhas()).toHaveLength(3))
    await userEvent.click(screen.getByRole('button', { name: /^Levante Sul, / }))
    await waitFor(() => expect(linhas().map((a) => a.getAttribute('href'))).not.toContain('/sitio/TESTEN-10'))
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtro' }))
    await waitFor(() => expect(linhas()).toHaveLength(10))
    expect(screen.getByRole('button', { name: 'Período' })).toBeInTheDocument()
  })

  it('o período vem do endereço (?periodos=) e conta como o total: o objeto do absorvido uma vez (Parte 2C)', async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar(`INSERT INTO pub_TESTE.assertion (subject_type, subject_id, field, value, site_id, publication) VALUES
                      ('item', 'TESTE-0003', 'findspot', 'Tel Probe Teste', 4, 'TESTE'), ('item', 'TESTE-0001', 'findspot', 'Tel Probe Teste', 4, 'TESTE')`)
    renderizarRota('/sitios?periodos=CA')
    await screen.findByRole('link', { name: /^Tell Probe Teste/ })
    const linha = () => document.querySelector('.sitio-linha[data-sitio="TESTE-2"] .lista-n')
    // CA00003 e CA00004 do TESTE-2, CA00001 do absorvido TESTE-4 (o CA00003 de novo não conta): 3 de 5
    await waitFor(() => expect(linha()).toHaveTextContent(/^3\/5 /))
    expect(linhas().map((a) => a.getAttribute('href'))).toEqual(['/sitio/TESTE-1', '/sitio/TESTE-2'])
  })
})
