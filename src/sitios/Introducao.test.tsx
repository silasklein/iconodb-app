/**
 * A introdução do sítio no catálogo na página do sítio (pedido do usuário, 30/11/2026): a seção «Introdução ao sítio» com a
 * obra e a página, o português, a tabela de estratos e a chave «Mostrar o alemão»; sem tradução, o original com o aviso.
 * A consulta está em `consultas.introducao.test.ts`; aqui ela é substituída.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { IntroducaoDoSitio } from '../banco/consultas'
import { IntroducoesDoSitio } from './Introducao'

const PT = 'Árabe: tell probe; c. 5 km a norte de Akko; 1585/2585.\n\nEscavações a cargo da IAA.\n\n| Estrato | Período |\n| --- | --- |\n| IV | BT IIA |\n| III | Ferro I |'
const DE = 'Arabisch: tell probe; ca. 5 km nördlich von Akko; 1585/2585. Ausgrabungen im Auftrag der IAA.'
const dados: Record<string, IntroducaoDoSitio[]> = {
  'TESTE-1': [{ numero: 1, livro: 'CSAPI IV', pagina: 124, nome: 'Tell Probe', lingua: 'de', original: DE, textoPt: PT }],
  'CSSL-2': [{ numero: 2, livro: 'CSSL VI', pagina: 3, nome: 'Lachish', lingua: 'en', original: 'Tel Lachish is located in the Shephelah.', textoPt: null }],
}
vi.mock('../banco/consultas', () => ({ introducoesDosSitios: async (ids: string[]) => ids.flatMap((id) => dados[id] ?? []) }))

describe('a seção «Introdução ao sítio»', () => {
  it('o português, a tabela e a chave do original', async () => {
    render(<IntroducoesDoSitio ids={['TESTE-1']} />)
    const secao = await screen.findByRole('region', { name: 'Introdução ao sítio' })
    expect(within(secao).getByText('Keel 2013 (CSAPI IV), p. 124')).toBeInTheDocument()
    expect(within(secao).getByText(/c\. 5 km a norte de Akko/)).toBeInTheDocument()
    expect(within(secao).getByRole('columnheader', { name: 'Período' })).toBeInTheDocument()
    expect(within(secao).getByRole('cell', { name: 'Ferro I' })).toBeInTheDocument()
    const chave = within(secao).getByRole('switch', { name: 'Mostrar o alemão' })
    await userEvent.click(chave)
    expect(chave).toHaveAttribute('aria-checked', 'true')
    expect(within(secao).getByText(/nördlich von Akko/)).toHaveAttribute('lang', 'de')
  })

  it('sem tradução: o original em inglês, com o aviso, e sem a chave', async () => {
    render(<IntroducoesDoSitio ids={['CSSL-2']} />)
    const secao = await screen.findByRole('region', { name: 'Introdução ao sítio' })
    expect(within(secao).getByText('sem tradução ainda; o original:')).toBeInTheDocument()
    expect(within(secao).getByText(/Shephelah/)).toHaveAttribute('lang', 'en')
    expect(within(secao).queryByRole('switch')).not.toBeInTheDocument()
    expect(within(secao).getByText('CSSL VI (2025), p. 3')).toBeInTheDocument()
  })

  it('a tabela sem cabeçalho no livro: o cabeçalho vazio não vira linha nem promove a primeira', async () => {
    const { blocosDoTexto } = await vi.importActual<typeof import('./Introducao')>('./Introducao')
    expect(blocosDoTexto('|  |  |\n| --- | --- |\n| V | BM IIB |\n| IV | BT I |')).toEqual([
      { tipo: 'tabela', cabecalho: [], linhas: [['V', 'BM IIB'], ['IV', 'BT I']] },
    ])
  })

  it('nada sem introdução', async () => {
    const { container } = render(<IntroducoesDoSitio ids={['X-9']} />)
    await new Promise((r) => setTimeout(r, 20))
    expect(container).toBeEmptyDOMElement()
  })
})
