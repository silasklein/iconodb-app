import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { verbetes } from '../banco/consultas'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { estadoAtual } from '../usuario/estado'
import { esquecerAConferencia } from './Conferencia'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  usarFoldDoPacoteSintetico()
})
afterAll(() => usarMotor(null))
beforeEach(() => esquecerAConferencia())
afterEach(() => instalarMatchMedia(375))

const carta = () => screen.getByRole('article')
const nome = () => within(carta()).getByRole('heading', { level: 2 }).textContent
const situacao = (id: string) => estadoAtual().registro('verbete', id)?.campos.status
/** A fila esperada: os que têm objetos e não estão aprovados no pacote, do mais usado ao menos. */
const fila = async () => (await verbetes()).filter((v) => v.objetos > 0 && v.status !== 'approved').sort((a, b) => b.objetos - a.objetos)
const pronta = () => waitFor(() => expect(within(carta()).getAllByRole('link').length).toBeGreaterThan(0))

describe('Conferir por peso (plano 6)', () => {
  it('um verbete por vez, do mais usado ao menos; ✓ aprova e passa ao seguinte; Desfazer traz de volta', async () => {
    const [primeiro, segundo] = await fila()
    renderizarRota('/conferir')
    await screen.findByRole('heading', { level: 1, name: 'Conferir por peso' })
    await pronta()
    const antes = nome()
    expect(situacao(primeiro!.id)).toBeUndefined()
    expect(screen.queryByRole('button', { name: 'Desfazer a última aprovação' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: `Está certo: ${antes}` }))
    await waitFor(() => expect(nome()).not.toBe(antes))
    expect(situacao(primeiro!.id)).toBe('approved')
    expect(situacao(segundo!.id)).toBeUndefined()
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer a última aprovação' }))
    await waitFor(() => expect(nome()).toBe(antes))
    expect(situacao(primeiro!.id)).toBe('proposed')
  })

  it('→ deixa para depois sem gravar nada, e a fila continua dali quando se volta à tela', async () => {
    const { unmount } = renderizarRota('/conferir') as unknown as ReturnType<typeof render>
    await screen.findByRole('article')
    await pronta()
    const antes = nome()
    await userEvent.click(screen.getByRole('button', { name: 'Deixar para depois' }))
    await waitFor(() => expect(nome()).not.toBe(antes))
    const agora = nome()
    unmount()
    renderizarRota('/conferir')
    await screen.findByRole('article')
    expect(nome()).toBe(agora)
  })

  it('no computador, Enter aprova um só: a tecla presa não continua, e com o foco num link Enter é do link', async () => {
    instalarMatchMedia(1280)
    renderizarRota('/conferir')
    await screen.findByRole('article')
    await pronta()
    const aprovados = () => [...(estadoAtual().registros.get('verbete')?.values() ?? [])].filter((r) => r.campos.status === 'approved').length
    const n = aprovados()
    const antes = nome()
    act(() => screen.getByRole('link', { name: `Abrir e corrigir: ${antes}` }).focus())
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
    expect(aprovados()).toBe(n)
    act(() => (document.activeElement as HTMLElement).blur())
    fireEvent.keyDown(document.body, { key: 'Enter' })
    await waitFor(() => expect(nome()).not.toBe(antes))
    await pronta()
    for (let i = 0; i < 5; i++) fireEvent.keyDown(document.body, { key: 'Enter', repeat: true })
    expect(aprovados()).toBe(n + 1)
    fireEvent.keyUp(document.body, { key: 'Enter' })
    // o botão de desfazer está à vista também no computador
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer a última aprovação' }))
    await waitFor(() => expect(aprovados()).toBe(n))
  })
})
