/**
 * Editar o lugar no tesauro (facetas do glossário, 18/12/2026): a faceta, o tipo da relação com o termo mais amplo, os
 * relacionados (ligar, recusar, desfazer, acrescentar) e o tipo das correspondências, gravados na camada do usuário, com a
 * volta ao que o pacote diz. Nenhuma decisão some: o que se grava aparece na leitura, no outro verbete e na árvore.
 */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { instalarMatchMedia } from '../test/larguraDeTela'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

beforeAll(async () => {
  usarMotor(await bancoDeTeste({ escrita: true }))
  usarFoldDoPacoteSintetico()
  // sugestões de relacionados para o filhote: «amuleto de prova» (7 objetos em comum) e «figura denteada» (5)
  await executar("INSERT INTO main.glossary_related (a, b, objetos, origem) VALUES ('GL-900007', 'GL-900010', 7, 'coocorrencia'), ('GL-900002', 'GL-900007', 5, 'coocorrencia')")
})
afterAll(() => usarMotor(null))
afterEach(() => instalarMatchMedia(375))

const lugar = () => screen.getByRole('region', { name: 'Lugar no tesauro' })
const valor = (rotulo: string) => within(lugar()).getByText(rotulo, { selector: 'dt' }).nextElementSibling as HTMLElement
const editar = async () => userEvent.click(within(lugar()).getByRole('button', { name: 'Editar o lugar no tesauro' }))
const concluir = async () => userEvent.click(within(lugar()).getByRole('button', { name: 'Concluir' }))

describe('editar o lugar no tesauro', () => {
  it('a faceta escolhida vale sobre a do pacote, na seção, na trilha e na árvore; «Do pacote» volta', async () => {
    let tela = renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await waitFor(() => expect(valor('Faceta')).toHaveTextContent('Posturas, gestos e ações · pelo termo mais amplo'))
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: 'Faceta' }), 'Seres › divinos e demoníacos')
    await concluir()
    await waitFor(() => expect(valor('Faceta')).toHaveTextContent('Seres › divinos e demoníacos · escolhida por você'))
    const trilha = screen.getByRole('navigation', { name: 'Trilha no tesauro' })
    expect(within(trilha).getAllByRole('link').map((l) => l.textContent)).toEqual(['Seres', 'divinos e demoníacos', 'leão-de-teste'])

    tela.unmount()
    tela = renderizarRota('/glossario?ver=facetas')
    await userEvent.click(await screen.findByRole('button', { name: /^Seres/ }))
    await userEvent.click(screen.getByRole('button', { name: /^divinos e demoníacos/ }))
    expect(Array.from(document.querySelectorAll('a.arvore-termo')).map((a) => a.textContent)).toContain('filhote de leão-de-teste')

    tela.unmount()
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: 'Faceta' }), 'Do pacote: Posturas, gestos e ações')
    await concluir()
    await waitFor(() => expect(valor('Faceta')).toHaveTextContent('Posturas, gestos e ações · pelo termo mais amplo'))
  })

  it('o termo mais amplo escolhido (19/12/2026) vale na seção, na trilha e na árvore; um ciclo é recusado; «Voltar ao dos livros»', async () => {
    let tela = renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await waitFor(() => expect(valor('Mais amplo')).toHaveTextContent('leão-de-teste'))
    await editar()
    const campo = within(lugar()).getByRole('combobox', { name: 'Termo mais amplo' })
    await userEvent.clear(campo)
    await userEvent.type(campo, 'amuleto')
    await userEvent.click(await screen.findByRole('option', { name: /amuleto de prova/ }))
    expect(await within(lugar()).findByText(/Escolhido por você\. Nos livros: leão-de-teste\./)).toBeInTheDocument()
    await concluir()
    await waitFor(() => expect(valor('Mais amplo')).toHaveTextContent('amuleto de prova · escolhido por você'))
    const trilha = screen.getByRole('navigation', { name: 'Trilha no tesauro' })
    expect(within(trilha).getAllByRole('link').map((l) => l.textContent)).toContain('amuleto de prova')

    // o leão não pode ficar sob o filhote: o filhote está abaixo dele
    tela.unmount()
    tela = renderizarRota('/verbete/GL-900001')
    await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })
    await editar()
    const doLeao = within(lugar()).getByRole('combobox', { name: 'Termo mais amplo' })
    await userEvent.type(doLeao, 'filhote')
    await userEvent.click(await screen.findByRole('option', { name: /filhote de leão-de-teste/ }))
    expect(await within(lugar()).findByRole('alert')).toHaveTextContent('está abaixo deste termo')
    await concluir()

    tela.unmount()
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await editar()
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Voltar ao dos livros (leão-de-teste)' }))
    await concluir()
    await waitFor(() => expect(valor('Mais amplo')).not.toHaveTextContent('escolhido por você'))
    expect(valor('Mais amplo')).toHaveTextContent('leão-de-teste')
  })

  it('o tipo da relação com o termo mais amplo', async () => {
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await waitFor(() => expect(valor('Mais amplo')).toHaveTextContent('leão-de-teste · é um tipo de'))
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: 'Relação com o termo mais amplo' }), 'é um exemplo de (instância)')
    await concluir()
    await waitFor(() => expect(valor('Mais amplo')).toHaveTextContent('leão-de-teste · é um exemplo de'))
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: 'Relação com o termo mais amplo' }), 'Do pacote: é um tipo de')
    await concluir()
    await waitFor(() => expect(valor('Mais amplo')).toHaveTextContent('leão-de-teste · é um tipo de'))
  })

  it('ligar e recusar sugestões; o ligado aparece nos dois verbetes; desligar e desfazer a recusa', async () => {
    let tela = renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await waitFor(() => expect(valor('Relacionados')).toHaveTextContent('nenhum ainda. 2 sugestões pelos objetos em comum: amuleto de prova 7, figura denteada 5'))
    await editar()
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Ligar amuleto de prova' }))
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Recusar figura denteada' }))
    expect(await within(lugar()).findByRole('button', { name: 'Desligar amuleto de prova' })).toBeInTheDocument()
    await concluir()
    await waitFor(() => expect(valor('Relacionados')).toHaveTextContent(/^amuleto de prova$/))

    tela.unmount()
    tela = renderizarRota('/verbete/GL-900010')
    await screen.findByRole('heading', { level: 1, name: 'amuleto de prova' })
    await waitFor(() => expect(within(valor('Relacionados')).getByRole('link', { name: 'filhote de leão-de-teste' })).toHaveAttribute('href', '/verbete/GL-900007'))

    tela.unmount()
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await editar()
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Desligar amuleto de prova' }))
    await userEvent.click(within(lugar()).getByRole('button', { name: '1 sugestão recusada' }))
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Desfazer a recusa de figura denteada' }))
    await concluir()
    await waitFor(() => expect(valor('Relacionados')).toHaveTextContent('nenhum ainda. 2 sugestões'))
  })

  it('acrescentar um relacionado que não foi sugerido', async () => {
    renderizarRota('/verbete/GL-900007')
    await screen.findByRole('heading', { level: 1, name: 'filhote de leão-de-teste' })
    await editar()
    await userEvent.type(within(lugar()).getByRole('combobox', { name: 'Acrescentar termo relacionado' }), 'selo')
    await userEvent.click(await screen.findByRole('option', { name: /selo de teste/ }))
    expect(await within(lugar()).findByRole('button', { name: 'Desligar selo de teste' })).toBeInTheDocument()
    await userEvent.click(within(lugar()).getByRole('button', { name: 'Desligar selo de teste' }))
    await waitFor(() => expect(within(lugar()).queryByRole('button', { name: 'Desligar selo de teste' })).toBeNull())
  })

  it('o tipo da correspondência com a Iconclass', async () => {
    renderizarRota('/verbete/GL-900001')
    await screen.findByRole('heading', { level: 1, name: 'leão-de-teste' })
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: /^Iconclass 99A1/ }), 'mais ampla')
    await concluir()
    await waitFor(() => expect(valor('Iconclass')).toHaveTextContent('99A1 · leão-de-teste (inventado) · mais ampla'))
    await editar()
    await userEvent.selectOptions(within(lugar()).getByRole('combobox', { name: /^Iconclass 99A1/ }), 'tipo não dito')
    await concluir()
    await waitFor(() => expect(valor('Iconclass')).not.toHaveTextContent('mais ampla'))
  })
})
