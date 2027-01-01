/**
 * Avigad e Sass (WSS) nas linhas da inscrição e dos nomes (pedidos do usuário, 31/12/2026, 13:48, e 01/01/2027, 01:26): a ordem PN → WSS → CSSL, as
 * leituras iguais numa linha só, o número com a letra da impressão, e o aviso de que o corpus lê o selo, e não a peça. Dados inventados (TESTE).
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { InscricaoCssl, LeituraDaInscricao, NomeNaInscricao } from './consultas'
import { linhasDasInscricoes } from '../item/InscricaoDosLivros'
import { linhasDaInscricao } from './NomesNaFicha'

const leitura = (fonte: LeituraDaInscricao['fonte'], texto: string, mais: Partial<LeituraDaInscricao> = {}): LeituraDaInscricao => ({
  fonte,
  estado: fonte === 'CSSL' || fonte === 'SKC' ? 'principal' : 'conferencia',
  leitura: texto,
  he: null,
  traducao: null,
  autor: null,
  ref: null,
  ...mais,
})
const nome = (mais: Partial<NomeNaInscricao>): NomeNaInscricao => ({
  posicao: 0, papel: 'dono', genero: 'm', glId: 'GL-T1', pt: 'Teste', he: null, transliteracao: null, leitura: 'tšt', fragmento: false, titulo: null, fontes: ['CSSL'],
  outras: [], identificacao: null, elementos: [], alternativas: [], titulos: [], ...mais,
})
const WSS = { ref: 'nº 999 D', pagina: 250, impressoes: 11 }

function mostrar(leituras: LeituraDaInscricao[], nomes: NomeNaInscricao[] = []) {
  const i: InscricaoCssl = { leituras, nomes, lingua: null, linguaFonte: null }
  render(
    <MemoryRouter>
      {linhasDaInscricao(i).map(([rotulo, valor], k) => (
        <div key={k} role="group" aria-label={rotulo}>
          {valor}
        </div>
      ))}
    </MemoryRouter>,
  )
}
const linhas = (rotulo: string) =>
  [...screen.getByRole('group', { name: rotulo }).querySelectorAll('.nome-leitura')].map((l) => [
    l.querySelector('.nome-translit')!.textContent,
    within(l as HTMLElement).queryAllByTestId('marca-da-fonte').map((m) => m.querySelector('.marca-skc')!.textContent),
  ])

it('as três iguais numa linha só; o número do corpus com a letra desta impressão', () => {
  mostrar([leitura('CSSL', 'ltšt / <b>n ʾb'), leitura('PN', 'ltšt bn ʾb'), leitura('WSS', 'ltšt / bn ʾb', WSS)])
  expect(linhas('Inscrição')).toEqual([['ltšt bn ʾb', ['PN', 'WSS 999 D', 'CSSL']]])
  expect(screen.getByText(/nº 999, impressão D, p\. 250; o corpus lê o selo, por 11 impressões/)).toBeInTheDocument()
})

it('o que diverge fica noutra linha, na ordem PN, Avigad e Sass, CSSL', () => {
  mostrar([leitura('CSSL', 'ltšṭ'), leitura('PN', 'ltšt'), leitura('WSS', 'ltšk', WSS)])
  expect(linhas('Inscrição').map((l) => l[0])).toEqual(['ltšt', 'ltšk', 'ltšṭ'])
})

it('sem o PN, a do corpus vem antes da CSSL; a que a CSSL relata dele não se repete', () => {
  mostrar([leitura('CSSL', 'ltšṭ'), leitura('CSSL', 'ltšk', { estado: 'alternativa', autor: 'Avigad e Sass' }), leitura('CSSL', 'ltšq', { estado: 'alternativa', autor: 'Outro' }), leitura('WSS', 'ltšk', WSS)])
  expect(linhas('Inscrição').map((l) => l[0])).toEqual(['ltšk', 'ltšṭ'])
  expect(screen.getByRole('group', { name: 'Inscrição' })).toHaveTextContent(/outra leitura \(Outro\): ltšq/)
})

it('o ś é o š sem o ponto: a mesma leitura, e lê-se a que os distingue', () => {
  mostrar([leitura('CSSL', 'lšwk'), leitura('PN', 'lšwk'), leitura('WSS', 'lśwk', WSS)])
  expect(linhas('Inscrição')).toEqual([['lśwk', ['PN', 'WSS 999 D', 'CSSL']]])
})

it('a leitura dele (SKC) fica em primeiro lugar', () => {
  mostrar([leitura('SKC', 'ltšt'), leitura('PN', 'ltšk'), leitura('WSS', 'ltšk', WSS)])
  expect(linhas('Inscrição')).toEqual([
    ['ltšt', ['SKC']],
    ['ltšk', ['PN', 'WSS 999 D']],
  ])
})

it('a peça que só o corpus lê, com a tradução; o comentário dele fechado, com os itálicos e o original', () => {
  mostrar([leitura('WSS', 'ltšt', { ...WSS, traducao: '(Pertencente) a Teste', nota: { pt: 'O *waw* é TESTE.', original: 'The *waw* is TESTE.' } })])
  const grupo = screen.getByRole('group', { name: 'Inscrição' })
  expect(grupo).toHaveTextContent('«(Pertencente) a Teste»')
  const nota = screen.getByText('Comentário de Avigad e Sass').closest('details')!
  expect(nota).not.toHaveAttribute('open')
  expect(within(nota).getAllByText('waw')[0]!.tagName).toBe('I')
  expect(within(nota).getByText('Original em inglês')).toBeInTheDocument()
})

it('o nome que o corpus lê de outro modo: com o verbete dele em primeiro lugar, e o da CSSL embaixo', () => {
  mostrar([leitura('CSSL', 'ltšt')], [nome({ outras: [{ fonte: 'WSS', leitura: 'mnḥm', he: null, glId: 'GL-T2', pt: 'Menaém' }] })])
  expect(linhas('Dono').map((l) => l[0])).toEqual(['mnḥm', 'tšt'])
  const [um, dois] = within(screen.getByRole('group', { name: 'Dono' })).getAllByRole('link')
  expect(um).toHaveTextContent('Menaém')
  expect(dois).toHaveTextContent('Teste')
})

it('sem verbete para a leitura do corpus, ela não leva o nome da outra leitura', () => {
  mostrar([leitura('CSSL', 'ltšt')], [nome({ outras: [{ fonte: 'WSS', leitura: 'bytm', he: null }] })])
  const dono = screen.getByRole('group', { name: 'Dono' })
  expect(dono.querySelector('.nome-leitura')!.querySelector('a')).toBeNull()
  expect(within(dono).getByRole('link', { name: 'Teste' })).toBeInTheDocument()
})

it('com o PN a favor da CSSL, a do corpus vem depois', () => {
  mostrar([leitura('CSSL', 'ltšt')], [nome({ fontes: ['CSSL', 'PN'], outras: [{ fonte: 'WSS', leitura: 'tšk', he: null }] })])
  expect(linhas('Dono')).toEqual([
    ['tšt', ['PN', 'CSSL']],
    ['tšk', ['WSS']],
  ])
})

it('a peça dos livros que a CSSL não tem: o corpus primeiro, com a marca do livro que lê o mesmo (sem o l-); o que lê outra coisa fica embaixo', () => {
  const doLivro = (publicacao: string, texto: string | null) => ({ publicacao, leitura: texto, linguas: ['hebraico'], escrita: null, base: 'dita', trecho: null })
  const corpus = { ref: 'nº 999', leitura: 'ltšt ʿ / bd ʾb', he: 'לתשת ע / בד אב', lingua: 'hebraico', pagina: 51, impressoes: null, nota: null, traducao: 'Pertencente a Teste, servo de Ab', palavras: [{ inicio: 14, fim: 19, glId: 'GL-TESTE' }] }
  render(<MemoryRouter>{linhasDasInscricoes([doLivro('LIVRO-A', 'tšt ʿbd ʾb'), doLivro('LIVRO-B', 'tšt (bn) ʾb'), doLivro('LIVRO-C', null)], corpus)[0]![1]}</MemoryRouter>)
  const ls = [...document.querySelectorAll('.nome-leitura')].map((l) => l.textContent)
  expect(ls).toHaveLength(2)
  expect(ls[0]).toMatch(/לתשת ע \/ בד אב ltšt ʿ \/ bd ʾb.*WSS 999.*LIVRO-A/)
  expect(ls[1]).toMatch(/tšt \(bn\) ʾb.*LIVRO-B/)
  expect(document.querySelector('.nome-traducao')).toHaveTextContent('«Pertencente a Teste, servo de Ab»')
  expect(screen.getByRole('link', { name: 'Teste' })).toHaveAttribute('href', '/verbete/GL-TESTE')
  // o número já está na marca da leitura: a língua leva só a sigla
  expect(document.querySelector('.nome-lingua')).toHaveTextContent(/^Língua: hebraico WSS/)
  expect(document.querySelector('.nome-lingua')!.textContent).not.toContain('nº 999')
})

it('a tradução fica logo abaixo da leitura de quem a dá', () => {
  mostrar([leitura('CSSL', 'ltšt', { traducao: '(Pertencente) a Teste' }), leitura('PN', 'ltšt'), leitura('WSS', 'lmnḥm', WSS)])
  const filhos = [...screen.getByRole('group', { name: 'Inscrição' }).querySelectorAll('.nome-leitura, .nome-traducao')].map((e) => e.className)
  expect(filhos).toEqual(['nome-leitura', 'nome-traducao', 'nome-leitura'])
})

it('a leitura diferente de Avigad e Sass leva a tradução deles; na linha comum fica a da principal', () => {
  mostrar([leitura('CSSL', 'ltšt', { traducao: '(Pertencente) a Teste' }), leitura('WSS', 'lmnḥm', { ...WSS, traducao: 'Pertencente a Menaém' })])
  const ts = () => [...document.querySelectorAll('.nome-traducao')].map((e) => e.textContent)
  expect(ts()).toEqual(['«Pertencente a Menaém»', '«(Pertencente) a Teste»'])
  cleanup()
  mostrar([leitura('CSSL', 'ltšt', { traducao: '(Pertencente) a Teste' }), leitura('WSS', 'ltšt', { ...WSS, traducao: 'Pertencente a Teste' })])
  expect(ts()).toEqual(['«(Pertencente) a Teste»'])
})
