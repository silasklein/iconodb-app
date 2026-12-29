/** A seção (ou o capítulo) que não tem peça própria mostra as que o texto dela cita, em todos os livros (pedido do usuário de 29/12/2026, 09:17). */
import { rmSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { grupo } from '../banco/consultas'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let raiz: string
beforeAll(async () => {
  Element.prototype.scrollIntoView = vi.fn()
  // o livro em parágrafos: a seção fica sem figura própria, e os §§ dela citam três
  raiz = await pacoteComSql({ 'pub-TESTEG': `DELETE FROM author_group_item WHERE group_id = 'GR-TESTEG-01-01'` })
  usarMotor(await bancoDeTeste({ raiz }))
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})
beforeEach(() => instalarMatchMedia(375))

const cartoes = async () => within(await screen.findByRole('region', { name: 'Peças citadas' })).getAllByRole('link').length

describe('no livro em capítulos', () => {
  it('a seção sem peça traz as que o texto cita, na ordem do livro; a que tem peças, nenhuma lista à parte', async () => {
    const g = await grupo('GR-TESTEN-02-01')
    expect(g).toMatchObject({ objetos: 0 })
    expect(g!.citadas!.length).toBe(2)
    expect((await grupo('GR-TESTEN-01-01'))!.citadas ?? []).toEqual([])
  })
  it('na página da seção', async () => {
    renderizarRota('/grupo/GR-TESTEN-02-01')
    expect(await cartoes()).toBe(2)
  })
  it('na página do capítulo que é só texto', async () => {
    renderizarRota('/grupo/GR-TESTEN-03')
    expect(await cartoes()).toBeGreaterThan(1)
  })
})

describe('no livro em parágrafos', () => {
  it('na página da seção, no lugar de «Figuras da seção 0»', async () => {
    renderizarRota('/grupo/GR-TESTEG-01-01')
    expect(await cartoes()).toBe((await grupo('GR-TESTEG-01-01'))!.citadas!.length)
    expect(screen.queryByRole('region', { name: 'Figuras da seção' })).toBeNull()
  })
  it('no computador, ao lado da lista das seções', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/grupo/GR-TESTEG-01?sub=GR-TESTEG-01-01')
    expect(await cartoes()).toBeGreaterThan(1)
  })
})
