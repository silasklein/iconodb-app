import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { armazemMemoria, type Armazem } from '../pacote/armazem'
import { sincronizarPacote, type AoProgredir } from '../pacote/baixar'
import { cacheMemoria } from '../pacote/imagens'
import { gravarJson } from '../pacote/local'
import {
  ErroDeIntegridade,
  ErroDeLogin,
  ErroDeManifesto,
  ErroDePacote,
  ErroDeRede,
  ErroDeSchema,
  ErroDeSincronizacaoEmAndamento,
  MSG_SCHEMA,
  type Fonte,
} from '../pacote/manifesto'
import { reabrirBanco } from '../banco/cliente'
import { ErroDePacoteAusente, ErroDePermissao } from '../dropbox/fonte'
import { sair } from '../dropbox/auth'
import { esperarEntrega } from '../pacote/esperarEntrega'
import { atualizandoOsLivros, esquecerNovidade, novidadeAtual } from '../pacote/novidade'
import { MSG_SEM_PACOTE_NO_DROPBOX, MSG_SEM_PERMISSAO, Preparando } from './Preparando'

vi.mock('../dropbox/auth', async (original) => ({
  ...(await original<typeof import('../dropbox/auth')>()),
  sair: vi.fn(async () => undefined),
}))

vi.mock('../banco/cliente', async (original) => ({
  ...(await original<typeof import('../banco/cliente')>()),
  reabrirBanco: vi.fn(),
}))

vi.mock('../pacote/baixar', async (original) => ({
  ...(await original<typeof import('../pacote/baixar')>()),
  sincronizarPacote: vi.fn(),
}))

vi.mock('../pacote/esperarEntrega', () => ({ esperarEntrega: vi.fn() }))

const FONTE: Fonte = { listar: async () => [], baixar: async () => new ArrayBuffer(0) }
const MSG_SEM_CONEXAO = 'Sem conexão: o app abre com o que já está no aparelho'

let armazem: Armazem

/** Uma sincronização que o teste conduz: chama `progredir` e depois `terminar` ou `falhar`. */
function sincronizacaoManual() {
  let progredir!: AoProgredir
  let terminar!: (r: 'atualizado' | 'igual') => void
  let falhar!: (e: unknown) => void
  vi.mocked(sincronizarPacote).mockImplementation((_f, aoProgredir) => {
    progredir = aoProgredir
    return new Promise((ok, erro) => {
      terminar = ok
      falhar = erro
    })
  })
  return {
    progredir: (...a: Parameters<AoProgredir>) => act(() => progredir(...a)),
    terminar: (r: 'atualizado' | 'igual' = 'atualizado') => act(async () => terminar(r)),
    falhar: (e: unknown) => act(async () => falhar(e)),
  }
}

/** A camada do usuário que o teste conduz (por padrão: não é a primeira vez, nada a puxar). */
let camada: { primeiraVez: () => Promise<boolean>; puxar: () => Promise<boolean> }

function montar(obterFonte: () => Promise<Fonte | null> = async () => FONTE, estrito = false, estadoDaNavegacao?: unknown) {
  const arvore = (
    <MemoryRouter initialEntries={[{ pathname: '/preparando', state: estadoDaNavegacao }]}>
      <Routes>
        <Route path="/preparando" element={<Preparando armazem={armazem} cache={cacheMemoria()} obterFonte={obterFonte} camadaDoUsuario={camada} />} />
        <Route path="/" element={<p>Início do app</p>} />
        <Route path="/entrar" element={<p>Tela de entrada</p>} />
      </Routes>
    </MemoryRouter>
  )
  return render(estrito ? <StrictMode>{arvore}</StrictMode> : arvore)
}

async function comEstado() {
  await gravarJson(armazem, 'estado.json', { schema: 5, gerado_em: 'x', publicacoes: [], arquivos: {} })
}

beforeEach(() => {
  armazem = armazemMemoria()
  camada = { primeiraVez: async () => false, puxar: vi.fn(async () => true) }
})

afterEach(() => {
  vi.resetAllMocks()
})

describe('Preparando: a camada do usuário na primeira vez', () => {
  function camadaManual() {
    let terminar!: (ok: boolean) => void
    const puxar = vi.fn(() => new Promise<boolean>((ok) => (terminar = ok)))
    camada = { primeiraVez: async () => true, puxar }
    return { puxar, terminar: (ok: boolean) => act(async () => terminar(ok)) }
  }

  it('a etapa "Suas notas e coleções (SKC)" aparece e é baixada DEPOIS do pacote', async () => {
    const c = camadaManual()
    const s = sincronizacaoManual()
    montar()
    const etapa = (await screen.findByText('Suas notas e coleções (SKC)')).closest('li')!
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(etapa).toHaveTextContent('aguardando')
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    expect(c.puxar).not.toHaveBeenCalled()
    await s.terminar('igual')
    await waitFor(() => expect(c.puxar).toHaveBeenCalledTimes(1))
    expect(etapa).toHaveTextContent('baixando')
    // O pacote está pronto: abrir já é possível, mesmo com a camada do usuário ainda sincronizando.
    expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
    expect(screen.getByText(/continuam sendo baixadas em segundo plano/)).toBeInTheDocument()
    await c.terminar(true)
    expect(etapa).toHaveTextContent('pronto')
    expect(screen.getByRole('progressbar', { name: 'Suas notas e coleções (SKC)' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
    expect(screen.queryByText(/continuam sendo baixadas/)).not.toBeInTheDocument()
  })

  it('"Abrir o app" não espera a camada do usuário, que segue em segundo plano depois de abrir', async () => {
    const c = camadaManual()
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('igual')
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir o app' }))
    expect(await screen.findByText('Início do app')).toBeInTheDocument()
    expect(c.puxar).toHaveBeenCalledTimes(1)
    // A camada do usuário termina com a tela já desmontada: nada quebra.
    await c.terminar(true)
    expect(screen.getByText('Início do app')).toBeInTheDocument()
  })

  it('se a camada do usuário falha, o app abre do mesmo jeito (sincroniza depois)', async () => {
    const c = camadaManual()
    const s = sincronizacaoManual()
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir assim que terminar' }))
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('igual')
    // Abre assim que o pacote termina, sem esperar a camada do usuário (que ainda nem respondeu).
    expect(await screen.findByText('Início do app')).toBeInTheDocument()
    await waitFor(() => expect(c.puxar).toHaveBeenCalled())
    await c.terminar(false)
    expect(screen.getByText('Início do app')).toBeInTheDocument()
  })

  it('a etapa diz "sincroniza depois" quando falhou, sem alerta de erro', async () => {
    const c = camadaManual()
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('igual')
    await waitFor(() => expect(c.puxar).toHaveBeenCalled())
    await c.terminar(false)
    expect(screen.getByText('Suas notas e coleções (SKC)').closest('li')).toHaveTextContent('sincroniza depois')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
  })

  it('fora da primeira vez, a etapa não aparece e nada é puxado aqui', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('igual')
    expect(await screen.findByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(camada.puxar).not.toHaveBeenCalled()
  })
})

describe('Preparando: atualizar os livros (já há pacote no aparelho)', () => {
  beforeEach(() => esquecerNovidade())

  it('diz que atualiza (não «primeira vez»), não trata a camada do usuário como nova e volta ao Início ao terminar', async () => {
    await comEstado()
    // Mesmo que a camada do usuário esteja vazia neste aparelho, a atualização dos livros não a puxa aqui.
    const puxar = vi.fn(async () => true)
    camada = { primeiraVez: async () => true, puxar }
    const s = sincronizacaoManual()
    montar()
    expect(await screen.findByRole('heading', { level: 1, name: 'Atualizando os livros' })).toBeInTheDocument()
    expect(screen.queryByText(/primeira vez/i)).toBeNull()
    expect(screen.getByText(/Só o que mudou é baixado/)).toBeInTheDocument()
    expect(screen.getByText(/suas notas, coleções e objetos não mudam/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir assim que terminar' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(1))
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    await s.terminar('atualizado')
    expect(await screen.findByText('Início do app')).toBeInTheDocument()
    expect(reabrirBanco).toHaveBeenCalledTimes(1)
    expect(puxar).not.toHaveBeenCalled()
  })

  it('o aviso do Início some: depois do download, a novidade é «em dia» (também quando nada mudou)', async () => {
    await comEstado()
    for (const resultado of ['atualizado', 'igual'] as const) {
      const s = sincronizacaoManual()
      const { unmount } = montar(undefined, false, { atualizar: true })
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
      expect(novidadeAtual()).toBeNull()
      await s.terminar(resultado)
      expect(await screen.findByText('Início do app')).toBeInTheDocument()
      expect(novidadeAtual()).toEqual({ tipo: 'em-dia' })
      unmount()
      esquecerNovidade()
      vi.mocked(sincronizarPacote).mockReset()
    }
  })

  it('vindo da faixa («Atualizar os livros»), o título já é o da atualização no primeiro quadro', () => {
    sincronizacaoManual()
    montar(undefined, false, { atualizar: true })
    expect(screen.getByRole('heading', { level: 1, name: 'Atualizando os livros' })).toBeInTheDocument()
  })

  it('uma falha na atualização não apaga nada: avisa e deixa abrir o app com o que já está lá', async () => {
    await comEstado()
    const s = sincronizacaoManual()
    montar(undefined, false, { atualizar: true })
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDeRede())
    expect(screen.getByRole('alert')).toHaveTextContent(MSG_SEM_CONEXAO)
    expect(novidadeAtual()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o app' }))
    expect(screen.getByText('Início do app')).toBeInTheDocument()
  })

  it('durante o download a faixa fica escondida (atualizandoOsLivros), e volta a valer ao terminar ou falhar', async () => {
    await comEstado()
    const s = sincronizacaoManual()
    const { unmount } = montar(undefined, false, { atualizar: true })
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    expect(atualizandoOsLivros()).toBe(true)
    await s.terminar('atualizado')
    await screen.findByText('Início do app')
    expect(atualizandoOsLivros()).toBe(false)
    unmount()

    const s2 = sincronizacaoManual()
    montar(undefined, false, { atualizar: true })
    await waitFor(() => expect(atualizandoOsLivros()).toBe(true))
    await s2.falhar(new ErroDeRede())
    expect(atualizandoOsLivros()).toBe(false)
  })

  it('"Abrir assim que terminar" desligado nos primeiros quadros não é religado pela leitura do estado', async () => {
    await comEstado()
    // A leitura do estado demora: a pessoa toca no botão antes de ela chegar.
    let soltar!: () => void
    const espera = new Promise<void>((ok) => (soltar = ok))
    const real = armazem
    armazem = { ...real, ler: async (c) => (await espera, real.ler(c)) }
    const s = sincronizacaoManual()
    montar(undefined, false, { atualizar: true })
    const botao = screen.getByRole('button', { name: 'Abrir assim que terminar' })
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'false')
    await act(async () => soltar())
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    expect(screen.getByRole('heading', { level: 1, name: 'Atualizando os livros' })).toBeInTheDocument()
    expect(botao).toHaveAttribute('aria-pressed', 'false')
    await s.terminar('atualizado')
    expect(await screen.findByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
    expect(screen.queryByText('Início do app')).toBeNull()
  })

  it('sem pacote no aparelho, é a primeira vez (mesmo que a navegação diga «atualizar»)', async () => {
    sincronizacaoManual()
    montar(undefined, false, { atualizar: true })
    expect(await screen.findByRole('heading', { level: 1, name: 'Preparando este aparelho' })).toBeInTheDocument()
    expect(screen.getByText(/Só na primeira vez/)).toBeInTheDocument()
  })
})

describe('Preparando', () => {
  it('mostra o título, as etapas aguardando, a preferência e o botão, sem recados', async () => {
    sincronizacaoManual()
    montar()
    expect(screen.getByRole('heading', { level: 1, name: 'Preparando este aparelho' })).toBeInTheDocument()
    const itens = screen.getAllByRole('listitem')
    expect(itens).toHaveLength(2)
    expect(itens[0]).toHaveTextContent('Banco de dados')
    expect(itens[0]).toHaveTextContent('aguardando')
    expect(itens[1]).toHaveTextContent('Miniaturas')
    // o usuário é um só, e já sabe que o download pausa com a tela bloqueada (pedido de 24/12/2026)
    expect(screen.queryByText(/Mantenha o app aberto|manter a tela acesa/)).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Imagens em alta resolução offline' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Abrir assim que terminar' })).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(1))
  })

  it('mostra o andamento de cada etapa em MB, com a barra', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.progredir('Banco de dados', 38_000_000, 90_000_000)
    const banco = screen.getAllByRole('listitem')[0]!
    expect(banco).toHaveTextContent('38 de 90 MB')
    expect(screen.getByRole('progressbar', { name: 'Banco de dados' })).toHaveAttribute('aria-valuenow', '42')
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('aguardando')

    await s.progredir('Banco de dados', 90_000_000, 90_000_000)
    await s.progredir('Miniaturas', 0, 2_500_000)
    expect(banco).toHaveTextContent('pronto')
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('0 de 2,5 MB')
  })

  it('enquanto baixa, pede para manter a tela acesa e solta ao terminar', async () => {
    const release = vi.fn(async () => undefined)
    const request = vi.fn(async () => ({ release }))
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { wakeLock: { request } }))
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
    await s.terminar()
    await waitFor(() => expect(release).toHaveBeenCalled())
    vi.unstubAllGlobals()
  })

  it('parou sem conexão (tela bloqueada no meio): ao voltar ao app, continua sozinho', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(1))
    await s.falhar(new ErroDeRede())
    await screen.findByRole('alert')
    sincronizacaoManual()
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
  })

  it('ao terminar sem ter pedido, mostra "Abrir o app" e não sai da tela', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.progredir('Banco de dados', 10, 10)
    await s.progredir('Miniaturas', 5, 5)
    await s.terminar()
    expect(screen.queryByRole('button', { name: 'Abrir assim que terminar' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o app' }))
    expect(screen.getByText('Início do app')).toBeInTheDocument()
  })

  it('pacote atualizado: o banco é reaberto ANTES de "pronto" (as telas veem o pacote novo sem recarregar)', async () => {
    let reabriu!: () => void
    vi.mocked(reabrirBanco).mockImplementation(() => new Promise((ok) => (reabriu = () => ok({ estado: 'sem-pacote' }))))
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('atualizado')
    expect(reabrirBanco).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Abrir o app' })).not.toBeInTheDocument()
    await act(async () => reabriu())
    expect(await screen.findByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
  })

  it('pacote igual: o banco não é reaberto; uma reabertura que falha não impede abrir o app', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.terminar('igual')
    expect(reabrirBanco).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()

    vi.mocked(reabrirBanco).mockRejectedValue(new Error('worker morto'))
    const s2 = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
    await s2.terminar('atualizado')
    expect(reabrirBanco).toHaveBeenCalledTimes(1)
    expect(await screen.findAllByRole('button', { name: 'Abrir o app' })).toHaveLength(2)
  })

  it('"Abrir assim que terminar" leva ao Início quando a sincronização termina', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    const botao = screen.getByRole('button', { name: 'Abrir assim que terminar' })
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Início do app')).not.toBeInTheDocument()
    await s.terminar()
    expect(await screen.findByText('Início do app')).toBeInTheDocument()
  })

  it('"Abrir assim que terminar" pode ser desfeito', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    const botao = screen.getByRole('button', { name: 'Abrir assim que terminar' })
    await userEvent.click(botao)
    await userEvent.click(botao)
    expect(botao).toHaveAttribute('aria-pressed', 'false')
    await s.terminar()
    expect(screen.queryByText('Início do app')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()
  })

  it('sem login, vai para a entrada sem baixar nada', async () => {
    sincronizacaoManual()
    montar(async () => null)
    expect(await screen.findByText('Tela de entrada')).toBeInTheDocument()
    expect(sincronizarPacote).not.toHaveBeenCalled()
  })

  it('o login que expira no meio do download leva à entrada', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDeLogin())
    expect(await screen.findByText('Tela de entrada')).toBeInTheDocument()
  })

  it('sem internet e sem pacote no aparelho: avisa e deixa tentar de novo', async () => {
    sincronizacaoManual()
    montar(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão: o primeiro download precisa de internet')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abrir o app' })).not.toBeInTheDocument()
    expect(sincronizarPacote).not.toHaveBeenCalled()
  })

  it('sem internet com pacote no aparelho: abre com o que já está lá', async () => {
    await comEstado()
    sincronizacaoManual()
    montar(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(MSG_SEM_CONEXAO)
    await userEvent.click(screen.getByRole('button', { name: 'Abrir o app' }))
    expect(screen.getByText('Início do app')).toBeInTheDocument()
  })

  it('a rede que cai no meio do download mantém o andamento e oferece tentar de novo', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.progredir('Banco de dados', 38_000_000, 90_000_000)
    await s.falhar(new ErroDeRede())
    expect(screen.getByRole('alert')).toHaveTextContent(/^Sem conexão/)
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('38 de 90 MB')

    const nova = sincronizacaoManual()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await nova.terminar()
  })

  it('schema diferente de 5: mostra a mensagem combinada, com app-export em código', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDeSchema())
    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent(MSG_SCHEMA.replaceAll('`', ''))
    expect(alerta.querySelector('code')).toHaveTextContent('app-export')
  })

  describe('arquivo que não confere (os livros estão chegando ao Dropbox agora: o app apanhou a entrega no meio)', () => {
    /** A espera que o teste conduz: o app espera a entrega; `mudou` diz que chegou algo, `cansou` que não chegou nada. */
    function esperaManual() {
      const respostas: ((r: 'mudou' | 'cansou') => void)[] = []
      vi.mocked(esperarEntrega).mockImplementation(() => new Promise((ok) => respostas.push(ok)))
      return { responder: (r: 'mudou' | 'cansou') => act(async () => respostas.at(-1)!(r)) }
    }

    it('espera, diz por quê, e tenta de novo sozinho; ao dar certo, segue como sempre', async () => {
      await comEstado()
      const espera = esperaManual()
      const s = sincronizacaoManual()
      montar()
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
      await s.falhar(new ErroDeIntegridade('nucleo/comum.sqlite'))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByText(/Os livros novos ainda estão chegando ao Dropbox/)).toHaveTextContent('tenta de novo sozinho')
      expect(esperarEntrega).toHaveBeenCalledWith(FONTE, 'nucleo/comum.sqlite', expect.objectContaining({ primeira: true }))
      expect(screen.getByRole('button', { name: 'Abrir o app' })).toBeInTheDocument()

      const nova = sincronizacaoManual()
      await espera.responder('mudou')
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
      expect(screen.queryByText(/ainda estão chegando/)).toBeNull()
      // na segunda vez, só volta a baixar quando algo mudar
      await nova.falhar(new ErroDeIntegridade('nucleo/busca.sqlite'))
      expect(esperarEntrega).toHaveBeenLastCalledWith(FONTE, 'nucleo/busca.sqlite', expect.objectContaining({ primeira: false }))
      const ultima = sincronizacaoManual()
      await espera.responder('mudou')
      await ultima.terminar()
      expect(await screen.findByText('Início do app')).toBeInTheDocument()
    })

    it('«Tentar agora» não espera', async () => {
      esperaManual()
      const s = sincronizacaoManual()
      montar()
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
      await s.falhar(new ErroDeIntegridade('nucleo/comum.sqlite'))
      expect(screen.queryByRole('button', { name: 'Abrir o app' })).toBeNull() // sem pacote no aparelho, não há o que abrir
      await userEvent.click(screen.getByRole('button', { name: 'Tentar agora' }))
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
    })

    it('nada chega no tempo da espera: uma última vez, com os arquivos inteiros; depois, a mensagem de sempre', async () => {
      const espera = esperaManual()
      const s = sincronizacaoManual()
      montar()
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
      await s.falhar(new ErroDeIntegridade('nucleo/comum.sqlite'))
      expect(vi.mocked(sincronizarPacote).mock.lastCall![2]).toMatchObject({ semReserva: true })
      const ultima = sincronizacaoManual()
      await espera.responder('cansou')
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalledTimes(2))
      expect(vi.mocked(sincronizarPacote).mock.lastCall![2]).toMatchObject({ semReserva: false })
      await ultima.falhar(new ErroDeIntegridade('nucleo/comum.sqlite'))
      expect(esperarEntrega).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('alert')).toHaveTextContent('não passou na conferência')
      expect(screen.getByRole('alert')).toHaveTextContent('o que já estava no aparelho foi mantido')
      expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    })

    it('a tela fechada no meio da espera não baixa mais nada', async () => {
      const espera = esperaManual()
      const s = sincronizacaoManual()
      const { unmount } = montar()
      await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
      await s.falhar(new ErroDeIntegridade('nucleo/comum.sqlite'))
      unmount()
      await espera.responder('mudou')
      expect(sincronizarPacote).toHaveBeenCalledTimes(1)
    })
  })

  it.each([
    ['ErroDePacote', new ErroDePacote('falta nucleo/busca.sqlite')],
    ['ErroDeManifesto', new ErroDeManifesto()],
  ])('pacote com defeito (%s): avisa que foi recusado, que o anterior ficou e como gerar de novo', async (_n, e) => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(e)
    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent('O pacote no Dropbox está com defeito e foi recusado')
    expect(alerta).toHaveTextContent('o que já estava no aparelho foi mantido')
    expect(alerta.querySelector('code')).toHaveTextContent('app-export')
  })

  it('outra janela sincronizando: avisa e deixa tentar de novo', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDeSincronizacaoEmAndamento())
    expect(screen.getByRole('alert')).toHaveTextContent('Já há uma sincronização em andamento em outra janela do app')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('outro erro: mensagem geral e tentar de novo', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new Error('quota'))
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível baixar o pacote; tente de novo')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('pacote ausente na pasta do app: diz onde pôr as pastas e deixa tentar de novo', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDePacoteAusente('nucleo/manifest.json'))
    expect(screen.getByRole('alert')).toHaveTextContent(MSG_SEM_PACOTE_NO_DROPBOX)
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('sem uma permissão (leitura ou escrita): explica as três e oferece entrar de novo (sai e vai à entrada)', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar(new ErroDePermissao('files.content.read'))
    expect(screen.getByRole('alert')).toHaveTextContent(MSG_SEM_PERMISSAO)
    for (const escopo of ['files.content.read', 'files.content.write', 'files.metadata.read']) expect(MSG_SEM_PERMISSAO).toContain(escopo)
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar de novo' }))
    expect(sair).toHaveBeenCalled()
    expect(await screen.findByText('Tela de entrada')).toBeInTheDocument()
  })

  it('erro geral com resumo do Dropbox: mostra o detalhe para diagnóstico', async () => {
    const s = sincronizacaoManual()
    montar()
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await s.falhar({ status: 400, error: { error_summary: 'algo/estranho/..' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Detalhe: algo/estranho/..')
  })

  it('mostra o logo SKC no topo', () => {
    sincronizacaoManual()
    montar()
    const logo = screen.getByRole('img', { name: 'Logo SKC' })
    expect(logo).toHaveAttribute('width', '38')
  })

  it('guarda a preferência de alta resolução e a lê de volta', async () => {
    sincronizacaoManual()
    const { unmount } = montar()
    const caixa = await screen.findByRole('checkbox', { name: 'Imagens em alta resolução offline' })
    await userEvent.click(caixa)
    expect(caixa).toBeChecked()
    await waitFor(async () => expect(await armazem.existe('preferencias.json')).toBe(true))
    unmount()

    sincronizacaoManual()
    montar()
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Imagens em alta resolução offline' })).toBeChecked())
  })

  it('no StrictMode (efeitos em dobro), começa uma só sincronização', async () => {
    sincronizacaoManual()
    montar(async () => FONTE, true)
    await waitFor(() => expect(sincronizarPacote).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(sincronizarPacote).toHaveBeenCalledTimes(1)
  })
})
