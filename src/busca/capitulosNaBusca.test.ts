// @vitest-environment node
/**
 * Tarefa 24a da Nunn (tela 7; decisão 110, q7 A): os trechos do livro em capítulos (o `TESTEN`) entram em «No texto», junto com
 * as páginas do IPIAO, cada um com o rótulo do livro e o lugar, a etiqueta e o caminho em português: a seção, a nota do capítulo
 * (um achado à parte), a descrição da entrada do catálogo (que abre a entrada) e o sítio do Apêndice. Tudo inventado.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { usarMotor } from '../banco/cliente'
import { rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import { buscar } from './consulta'
import { lerTabelaDeFold } from './fold'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
const opcoes = { escopo: 'tudo', filtros: {}, tabela } as const
const linhas = (r: Awaited<ReturnType<typeof buscar>>) => r.paragrafos.map((p) => [p.rotulo, p.rotuloDoTipo, p.caminho, p.trilha])

describe('o livro em capítulos na busca (tela 7)', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('a seção e a nota do capítulo, cada uma com o rótulo do livro, a etiqueta e o caminho; a nota à parte', async () => {
    expect(linhas(await buscar('trono', opcoes))).toEqual([
      [
        'TESTEN, Kap. 2 · B. III. 3',
        'secao',
        rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.3-txt-1'),
        ['2. As terracotas-modelo', 'B. Os tipos-modelo', 'III. Figuras-modelo sentadas', '3. Musterfiguren auf dem Thron'],
      ],
      ['TESTEN, Kap. 2, nota 3', 'nota', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-nota-3'), ['2. As terracotas-modelo']],
    ])
  })

  it('a descrição do catálogo abre a entrada («TESTEN Gl. 12», «Entrada do catálogo»); o sítio do Apêndice, sem caminho', async () => {
    expect(linhas(await buscar('Deusa-modelo', opcoes))).toEqual([
      ['TESTEN Gl. 12', 'entrada', rotaDaEntrada('TESTEN', 'G12'), ['3. A glíptica-modelo', 'C. Catálogo-modelo', 'A. I. 1. O primeiro grupo-modelo']],
    ])
    expect(linhas(await buscar('colina', opcoes))).toEqual([['TESTEN, Anhang · Tell Musterhügel', 'apendice', rotaDoTrecho('TESTEN', 'PA-TESTEN-ANH.musterhugel-txt-1'), []]])
  })
})
