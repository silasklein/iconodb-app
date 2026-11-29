/**
 * A CSSL na página do objeto, sobre o pacote sintético. Desde a fase 1 da integração (auditoria e plano de 29/11/2026) não há
 * mais a seção «CSSL» separada: o identificador e o DOI estão na cabeça, a descrição é uma voz, os dados estão na ficha com a
 * marca «CSSL», a bibliografia do registro e o crédito estão na Bibliografia. Os testes de antes continuam aqui, com as
 * mesmas asserções de conteúdo, procurando cada coisa no lugar novo. E a regra das imagens (a primeira é sempre um desenho
 * de traço quando houver).
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Imagem } from '../telas/Imagem'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
        <Route path="/imagem/:id" element={<Imagem />} />
      </Routes>
    </MemoryRouter>,
  )
}
const painel = async () => (await screen.findAllByRole('region', { name: 'Imagem' }))[0]!

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => usarMotor(null))
beforeEach(() => instalarMatchMedia(390))

/** A cabeça (os números nas fontes), onde estão o identificador da CSSL e o DOI. */
const cabeca = async () => screen.findByTestId('numeros-nas-fontes')
/** A voz da descrição da CSSL. */
const voz = async (identificador: string) => screen.findByRole('group', { name: `CSSL ${identificador}` })
/** A seção Bibliografia aberta: a bibliografia do registro e «Fontes e licenças». */
async function abrirBibliografia() {
  const botao = await screen.findByRole('button', { name: /^Bibliografia/ })
  await userEvent.click(botao)
  return screen.getByRole('region', { name: 'Bibliografia' })
}

describe('a CSSL na página do objeto', () => {
  it('o livro tem desenho (PE00005): a imagem do livro continua a primeira; o registro está na cabeça, na voz e na bibliografia', async () => {
    abrir('/item/PE00005')
    const img = await within(await painel()).findByRole('img', { name: /^Imagem 1 de PE00005/ })
    expect(img.getAttribute('src')).toContain('imagens/TESTEN/')
    const link = await within(await cabeca()).findByRole('link', { name: 'Teste-CSSL 1' })
    expect(link).toHaveAttribute('href', 'https://doi.org/10.0000/teste-1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(within(await voz('Teste-CSSL 1')).getByText(/Um/)).toHaveTextContent('Um leão-de-teste com prova e a deusa (Teste 1).')
    const bibliografia = await abrirBibliografia()
    expect(within(bibliografia).getByText('Teste 2005: 1, No. 1')).toBeInTheDocument()
    expect(within(bibliografia).getByText(/Corpus de teste \(inventado\)/)).toHaveTextContent('Dados: CC BY-NC 4.0; imagens: CC BY-NC-ND 4.0')
  })

  it('o livro só tem foto (F200002): o desenho da CSSL é a primeira imagem, invertido como os desenhos, com o crédito', async () => {
    abrir('/item/F200002')
    // o texto alternativo diz de que registro e de que vista é a imagem da CSSL (auditoria de 29/11/2026, C-10)
    const img = await within(await painel()).findByRole('img', { name: 'Imagem 1 de F200002: CSSL Teste-CSSL 2, desenho da base, invertida' })
    expect(img.getAttribute('src')).toContain('imagens/CSSL/0000C551-0000-4000-8000-000000000002/screen-1.webp')
    expect(within(await painel()).getByText('© Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')).toBeInTheDocument()
  })

  it('a ligação a confirmar aparece marcada; a descrição sem tradução mostra o original com o aviso', async () => {
    abrir('/item/PE00006')
    // o motivo, antes só no `title`, agora é dica real e descrição acessível (auditoria de 29/11/2026, C-11)
    const marca = await within(await cabeca()).findByText('ligação a confirmar')
    expect(marca).toHaveAttribute('data-tip', 'inventado')
    expect(marca).toHaveAccessibleDescription('Motivo: inventado')
    const descricao = await voz('Teste-CSSL 3')
    expect(within(descricao).getByText('Sem tradução ainda; o original, em alemão.')).toBeInTheDocument()
    expect(within(descricao).getByText('Ein Testlöwe mit Probe und der Göttin (Teste 3).')).toHaveAttribute('lang', 'de')
  })

  it('as remissões viram links: a peça do app abre no app, o registro fora do pacote abre o DOI numa aba nova', async () => {
    abrir('/item/PE00005')
    const interno = within(await voz('Teste-CSSL 1')).getByRole('link', { name: 'CSSL Teste-CSSL 2' })
    expect(interno).toHaveTextContent('1')
    expect(interno).toHaveAttribute('href', '/item/F200002')
    expect(interno).not.toHaveAttribute('target')
    const bibliografia = await abrirBibliografia()
    const externo = within(bibliografia).getByRole('link', { name: 'CSSL Teste-CSSL 9 (abre a CSSL)' })
    expect(externo).toHaveTextContent('4')
    expect(externo).toHaveAttribute('href', 'https://doi.org/10.0000/teste-9')
    expect(externo).toHaveAttribute('target', '_blank')
    expect(within(bibliografia).getByRole('link', { name: 'Obra Teste 2030' })).toHaveAttribute('href', '/obra/BIB-990001')
    // a citação inteira, na linha dela (sem o ponto que fecha a lista)
    expect(externo.closest('li')).toHaveTextContent('Teste 1997: No. 4')
  })

  it('objeto sem CSSL: nada da CSSL na cabeça, nenhuma voz, nenhuma marca, nenhuma seção', async () => {
    abrir('/item/CA00001')
    await within(await painel()).findByRole('img', { name: /^Imagem 1 de CA00001/ })
    expect(screen.queryByRole('button', { name: /^CSSL/ })).toBeNull()
    expect(screen.queryByTestId('cssl-na-cabeca')).toBeNull()
    expect(screen.queryByTestId('voz-cssl')).toBeNull()
    expect(screen.queryByTestId('marca-cssl')).toBeNull()
    expect(screen.queryByTestId('fontes-e-licencas')).toBeNull()
  })

  it('o visualizador abre a imagem da CSSL', async () => {
    abrir('/imagem/CSSL-0000C551-0000-4000-8000-000000000001-2')
    expect(await screen.findByText('© Teste/OBO · CSSL, Teste-CSSL 1 · CC BY-NC-ND 4.0')).toBeInTheDocument()
  })
})
