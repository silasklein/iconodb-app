/** «Faltam no PDF: …» na página do livro: as páginas do volume, com o lugar do texto ou a peça. Tudo TESTE. */
import { rmSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { paginasQueFaltam } from '../banco/consultas'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let raiz: string
beforeAll(async () => {
  raiz = await pacoteComSql({
    comum: `CREATE TABLE pagina_que_falta (sigla TEXT, volume TEXT, ordem INTEGER, paginas TEXT, o_que TEXT, trecho TEXT, peca TEXT);
      INSERT INTO pagina_que_falta VALUES ('TESTE', 'I', 2, '404–405', 'análise do nº 7', NULL, 'TESTE-7'), ('TESTE', 'I', 1, '29', 'notas 2 e 3', NULL, NULL);`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

it('as do volume, na ordem do livro; as dos outros, nenhuma', async () => {
  expect((await paginasQueFaltam('TESTE', 'I')).map((p) => p.paginas)).toEqual(['29', '404–405'])
  expect(await paginasQueFaltam('TESTE', 'II')).toEqual([])
})

it('uma linha no cabeçalho do livro, com o link para a peça', async () => {
  renderizarRota('/colecoes?obra=TESTE-I')
  const linha = await waitFor(
    () => {
      const p = document.querySelector<HTMLElement>('.obra-faltas')
      expect(p).not.toBeNull()
      return p!
    },
    { timeout: 8000 },
  )
  expect(linha.textContent!.replace(/\u00a0/g, ' ')).toBe('Faltam no PDF: p. 29 · pp. 404–405')
  expect(within(linha).getByRole('link', { name: /404–405: análise do nº 7/ })).toHaveAttribute('href', '/item/TESTE-7')
  expect(screen.queryByRole('link', { name: /29: notas/ })).toBeNull()
})
