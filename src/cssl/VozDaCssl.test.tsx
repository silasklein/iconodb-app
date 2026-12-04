/** A voz da CSSL (O-5, 04/12/2026): as citações entre parênteses em tom mais claro; a descrição longa com «Ler tudo». */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { RegistroCssl } from './consultas'
import { LIMITE_DA_DESCRICAO, VozDaCssl } from './VozDaCssl'

const registro = (texto: string): RegistroCssl => ({
  uuid: 'u',
  identificador: 'Teste 1',
  doi: null,
  sitio: 'Tell Teste',
  objeto: null,
  contexto: null,
  datacao: null,
  acervo: null,
  bibliografia: null,
  iconografia: texto,
  lingua: 'de',
  pt: { iconografia: { texto, termos: [], estado: 'ok', desatualizada: false } as never },
  links: {},
  ligacoes: [],
  imagens: [],
})

const desenhar = (texto: string) =>
  render(
    <MemoryRouter>
      <VozDaCssl voz={{ registros: [registro(texto)] }} idioma="pt" />
    </MemoryRouter>,
  )

it('as citações entre parênteses vão em tom mais claro; o resto do texto, não', () => {
  desenhar('Deusa de teste, de pé (Autor 1995: § 574-576); com ramos (à esquerda).')
  expect(screen.getByText('(Autor 1995: § 574-576)')).toHaveClass('texto-citacao')
  expect(document.querySelectorAll('.texto-citacao')).toHaveLength(1)
})

it('curta: sem «Ler tudo»; longa: recolhida, e «Ler tudo» abre no lugar', async () => {
  const { unmount } = desenhar('Curta.')
  expect(screen.queryByRole('button', { name: 'Ler tudo' })).toBeNull()
  unmount()
  desenhar('palavra '.repeat(Math.ceil(LIMITE_DA_DESCRICAO / 8) + 5))
  const botao = screen.getByRole('button', { name: 'Ler tudo' })
  expect(botao).toHaveAttribute('aria-expanded', 'false')
  expect(document.querySelector('.voz-cssl-recolhida')).not.toBeNull()
  await userEvent.click(botao)
  expect(screen.getByRole('button', { name: 'Recolher' })).toHaveAttribute('aria-expanded', 'true')
  expect(document.querySelector('.voz-cssl-recolhida')).toBeNull()
})
