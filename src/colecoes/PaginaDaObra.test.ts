import type { Grupo } from '../banco/tipos'
import { emBlocos } from './PaginaDaObra'

const grupo = (id: string, comCapa: boolean) => ({ id, capa: comCapa ? { miniatura: `imagens/${id}.webp` } : null }) as unknown as Grupo

describe('os capítulos da obra em blocos (25/12/2026)', () => {
  it('na ordem do livro: os seguidos com desenho num bloco, os seguidos só de texto noutro', () => {
    const blocos = emBlocos([grupo('A', false), grupo('B', false), grupo('C', true), grupo('D', true), grupo('E', false)])
    expect(blocos.map((b) => [b.comImagem, b.grupos.map((g) => g.id)])).toEqual([
      [false, ['A', 'B']],
      [true, ['C', 'D']],
      [false, ['E']],
    ])
  })
  it('sem capítulos, nenhum bloco', () => expect(emBlocos([])).toEqual([]))
})
