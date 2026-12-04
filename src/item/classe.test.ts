/** A classe do artefato escolhida pela pessoa (04/12/2026), com o IndexedDB de teste. Só números de teste. */
import type { Classe } from '../banco/classes'
import { estadoAtual } from '../usuario/estado'
import { classeEscolhida, comAsClassesDaCamada, escolherClasse, voltarAClasseDoPacote } from './classe'

const registros = () => estadoAtual().registros.get('classe')

describe('escolher e voltar à do pacote', () => {
  it('escolher cria, escolher de novo altera, voltar exclui, escolher de novo restaura', async () => {
    const numero = 'BT90537'
    expect(classeEscolhida(registros(), numero)).toBeNull()
    await escolherClasse(numero, 'selo-estampar')
    expect(classeEscolhida(registros(), numero)).toBe('selo-estampar')
    await escolherClasse(numero, 'pingente')
    expect(classeEscolhida(registros(), numero)).toBe('pingente')
    expect(await voltarAClasseDoPacote(numero)).toBe(true)
    expect(classeEscolhida(registros(), numero)).toBeNull()
    expect(await voltarAClasseDoPacote(numero)).toBe(false)
    await escolherClasse(numero, 'estatueta')
    expect(classeEscolhida(registros(), numero)).toBe('estatueta')
  })

  it('recusa uma classe desconhecida', async () => {
    await expect(escolherClasse('BT90538', 'nada' as Classe)).rejects.toThrow()
  })
})

describe('comAsClassesDaCamada', () => {
  it('põe as escolhas por cima do pacote; «sem» tira o objeto; sem escolha, o mesmo mapa', async () => {
    const pacote = new Map<string, Classe>([
      ['BT90601', 'outros'],
      ['BT90602', 'estatueta'],
    ])
    expect(comAsClassesDaCamada(pacote, undefined)).toBe(pacote)
    await escolherClasse('BT90601', 'selo-estampar')
    await escolherClasse('BT90602', 'sem')
    await escolherClasse('BT90603', 'pingente')
    const m = comAsClassesDaCamada(pacote, registros())
    expect(m.get('BT90601')).toBe('selo-estampar')
    expect(m.has('BT90602')).toBe(false)
    expect(m.get('BT90603')).toBe('pingente')
    expect(pacote.get('BT90601')).toBe('outros')
  })
})
