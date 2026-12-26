/** As buscas guardadas com nome (26/12/2026), com o IndexedDB de teste. */
import { estadoAtual } from '../usuario/estado'
import { buscasGuardadas, enderecoDaBusca, erroDoNome, excluirBusca, guardadaIgual, guardarBusca, renomearBusca, restaurarBusca, TAMANHO_MAXIMO_DO_NOME } from './guardadas'
import type { ParametrosDaBusca } from './url'

const busca = (filtros: ParametrosDaBusca['filtros'], q = ''): ParametrosDaBusca => ({ q, escopo: 'tudo', filtros })
const agora = () => buscasGuardadas(estadoAtual())

it('guarda, muda o nome, exclui e restaura; a lista vai por nome', async () => {
  const b = await guardarBusca(' Teste B ', busca({ motivo: ['GL-1'], periodo: ['F1'] }), 'um · Ferro I')
  await guardarBusca('Teste A', busca({}, 'prova'), '“prova”')
  expect(b).toMatch(/^BU-[a-z0-9]{8}-1$/)
  expect(agora().map((x) => [x.nome, x.busca, x.resumo])).toEqual([
    ['Teste A', 'q=prova', '“prova”'],
    ['Teste B', 'q=&motivo=GL-1&periodo=F1', 'um · Ferro I'],
  ])
  await renomearBusca(b, 'Teste 0')
  expect(agora().map((x) => x.nome)).toEqual(['Teste 0', 'Teste A'])
  await excluirBusca(b)
  expect(agora().map((x) => x.nome)).toEqual(['Teste A'])
  await restaurarBusca(b)
  expect(agora().map((x) => x.nome)).toEqual(['Teste 0', 'Teste A'])
})

it('reconhece a busca da tela entre as guardadas, em qualquer ordem dos filtros', () => {
  const lista = [{ id: 'BU-x-1', nome: 'n', busca: enderecoDaBusca(busca({ periodo: ['F2', 'F1'], motivo: ['B', 'A'] })), resumo: '' }]
  expect(guardadaIgual(lista, busca({ motivo: ['A', 'B'], periodo: ['F1', 'F2'] }))?.id).toBe('BU-x-1')
  expect(guardadaIgual(lista, busca({ motivo: ['A', 'B'], periodo: ['F1'] }))).toBeNull()
  expect(guardadaIgual(lista, busca({ motivo: ['A', 'B'], periodo: ['F1', 'F2'], qualquerMotivo: true }))).toBeNull()
})

it('pede um nome, e curto', async () => {
  expect(erroDoNome('  ')).toMatch(/Escreva um nome/)
  expect(erroDoNome('x'.repeat(TAMANHO_MAXIMO_DO_NOME + 1))).toMatch(/até 120/)
  expect(erroDoNome('x')).toBeNull()
  await expect(guardarBusca('', busca({}), '')).rejects.toThrow()
})
