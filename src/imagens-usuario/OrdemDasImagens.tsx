/**
 * «Ordenar as imagens» (pedido do usuário de 27/11/2026): a lista das imagens do objeto, com miniatura, para pôr na ordem
 * que a pessoa quiser. Os jeitos de mover são os da coleção (src/colecoes/ordenacao.ts): arrastar pelo puxador, Alt+↑/↓,
 * ou «pegar» e usar Subir/Descer; mais «Pôr em primeiro» em cada linha. Cada movimento grava na hora (a camada do usuário,
 * sincronizada); «Ordem padrão» apaga a escolha. A primeira imagem é a que o item abre e a capa do objeto nas grades.
 * «Remover» (05/12/2026) tira a imagem do objeto — do livro, da CSSL ou do usuário — sem apagar nada: ela vai para
 * «Removidas», de onde «Restaurar» a devolve (para escolher depois entre dois desenhos da mesma peça).
 */
import { useCallback, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useOrdenacaoDe } from '../colecoes/ordenacao'
import { Camada } from '../ui/Camada'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { Miniatura } from '../ui/Miniatura'
import { comAFonte, creditoDaImagem, type ImagemExibida } from './exibicao'
import { MiniaturaDoUsuario } from './MiniaturaDoObjeto'
import { moverImagemPara, ocultarImagem, restaurarImagem, useImagensNaOrdem, voltarAOrdemPadrao } from './ordem'
import './OrdemDasImagens.css'

interface Props {
  /** O alvo das imagens (o número do objeto, ou o id do objeto SKC). */
  alvo: string
  /** O número à vista (o título). */
  numero: string
  /** As imagens na ordem de agora (`useImagensNaOrdem`). */
  imagens: readonly ImagemExibida[]
  /** Há uma ordem escolhida (mostra «Ordem padrão»). */
  escolhida: boolean
  /** As imagens removidas do objeto (a seção «Removidas», com «Restaurar»). */
  ocultas?: readonly ImagemExibida[]
  variante: 'folha' | 'dialogo'
  aoFechar: () => void
  devolverFoco?: () => HTMLElement | null
  /** A fonte de uma imagem do livro na peça de mais de um livro («TESTE I: 4»), como na legenda. */
  fonteDaImagem?: (itemId: string, imagemId?: string) => string | null
}

/** O que a imagem é, para a lista e os avisos: «Desenho do livro», «Foto da CSSL», «Sua imagem». */
export function tipoDaImagem(img: ImagemExibida): { nome: string; feminino: boolean } {
  if (img.skc) return { nome: 'Sua imagem', feminino: true }
  const de = img.id.startsWith('CSSL-') ? 'da CSSL' : 'do livro'
  return img.display_mode === 'traco' ? { nome: `Desenho ${de}`, feminino: false } : { nome: `Foto ${de}`, feminino: true }
}

/** Os nomes da lista: o tipo, numerado quando há mais de um do mesmo tipo («Desenho do livro 2»), pela ordem padrão. */
export function nomesDasImagens(imagens: readonly ImagemExibida[]): Map<string, { nome: string; feminino: boolean }> {
  const tipos = imagens.map(tipoDaImagem)
  const total = new Map<string, number>()
  for (const t of tipos) total.set(t.nome, (total.get(t.nome) ?? 0) + 1)
  const visto = new Map<string, number>()
  const nomes = new Map<string, { nome: string; feminino: boolean }>()
  // numera pela ordem padrão (o ordinal de antes da escolha não existe mais; a ordem do id é estável): livro, CSSL, usuário
  const padrao = imagens.map((img, i) => ({ img, t: tipos[i]! })).sort((a, b) => peso(a.img) - peso(b.img) || a.img.id.localeCompare(b.img.id))
  for (const { img, t } of padrao) {
    const n = (visto.get(t.nome) ?? 0) + 1
    visto.set(t.nome, n)
    nomes.set(img.id, { nome: (total.get(t.nome) ?? 0) > 1 ? `${t.nome} ${n}` : t.nome, feminino: t.feminino })
  }
  return nomes
}
/** Por que o pacote deixa a imagem fora da peça (27/12/2026). */
const POR_QUE_FICA_FORA = { composta: 'Mostra várias peças; está no capítulo.', legendas: 'Tem legendas por cima; está no capítulo.', repetida: 'Repetida.' } as const

const peso = (img: ImagemExibida) => (img.skc ? 2 : img.id.startsWith('CSSL-') ? 1 : 0)

export function OrdemDasImagens({ alvo, numero, imagens, escolhida, ocultas = [], variante, aoFechar, devolverFoco, fonteDaImagem }: Props) {
  const ids = useMemo(() => imagens.map((i) => i.id), [imagens])
  const porId = useMemo(() => new Map(imagens.map((i) => [i.id, i])), [imagens])
  const nomes = useMemo(() => nomesDasImagens([...imagens, ...ocultas]), [imagens, ocultas])
  const idsAtuais = useRef(ids)
  idsAtuais.current = ids
  const mover = useCallback((ref: string, para: number) => moverImagemPara(alvo, idsAtuais.current, ref, para), [alvo])
  const nome = useCallback((ref: string) => nomes.get(ref)?.nome ?? ref, [nomes])
  const feminino = useCallback((ref: string) => nomes.get(ref)?.feminino ?? false, [nomes])
  const ord = useOrdenacaoDe(ids, mover, nome, feminino)
  const [erro, setErro] = useState<string | null>(null)

  const porEmPrimeiro = async (ref: string) => {
    setErro(null)
    try {
      const r = await mover(ref, 0)
      const f = feminino(ref)
      ord.anunciar(`${nome(ref)} ${f ? 'posta' : 'posto'} em primeiro, de ${r.total}`)
    } catch {
      setErro('Não foi possível guardar a nova ordem; tente de novo.')
    }
  }
  const remover = async (ref: string) => {
    setErro(null)
    try {
      await ocultarImagem(alvo, ref)
      ord.anunciar(`${nome(ref)} ${feminino(ref) ? 'removida' : 'removido'}; está em Removidas, de onde pode voltar.`)
    } catch {
      setErro('Não foi possível remover a imagem; tente de novo.')
    }
  }
  const restaurar = async (ref: string) => {
    setErro(null)
    try {
      await restaurarImagem(alvo, ref, ocultas.some((i) => i.id === ref && i.fora))
      ord.anunciar(`${nome(ref)} ${feminino(ref) ? 'restaurada' : 'restaurado'}.`)
    } catch {
      setErro('Não foi possível restaurar a imagem; tente de novo.')
    }
  }
  const creditoDe = (img: ImagemExibida) =>
    img.skc ? creditoDaImagem(img.skc) : comAFonte(fonteDaImagem?.(img.itemId, img.id), img.creditoPt ?? img.credito)
  const padrao = async () => {
    setErro(null)
    try {
      await voltarAOrdemPadrao(alvo)
      ord.anunciar('De volta à ordem padrão: os desenhos primeiro, depois as fotos da CSSL e as suas imagens.')
    } catch {
      setErro('Não foi possível voltar à ordem padrão; tente de novo.')
    }
  }

  return (
    <Camada variante={variante} rotulo={`Ordenar as imagens de ${numero}`} aoFechar={aoFechar} devolverFoco={devolverFoco} prefixo="ordem-imagens">
      <div className="ordem-imagens-topo">
        <h2 className="ordem-imagens-etiqueta">Ordenar as imagens · {numero}</h2>
        <IconButton icon="fechar" label="Fechar" shortcut="Escape" shortcutLabel="Esc" tipPosition="start" onClick={aoFechar} />
      </div>
      <div className="ordem-imagens-rolagem">
        <p className="ordem-imagens-ajuda">
          A primeira é a que o objeto abre e a capa dele nas grades.{' '}
          {variante === 'dialogo' ? 'Arraste pelo puxador, ou use Alt+↑ e Alt+↓.' : 'Arraste pelo puxador, ou toque nele e use Subir e Descer.'}
        </p>
        <div className="so-leitor" data-testid="anuncio-ordem">
          <div role="status" aria-live="polite">
            {ord.anuncio.no === 0 ? ord.anuncio.texto : ''}
          </div>
          <div role="status" aria-live="polite">
            {ord.anuncio.no === 1 ? ord.anuncio.texto : ''}
          </div>
        </div>
        <ul ref={ord.lista} role="list" aria-label="Imagens do objeto, na ordem" className="ordem-imagens-lista" data-arrastando={ord.arrastando ? '' : undefined}>
          {ord.ordem.map((ref, i) => {
            const img = porId.get(ref)
            if (!img) return null
            const n = nome(ref)
            const pegado = ord.pegado === ref
            const classe = ['ordem-imagens-linha', pegado ? 'ordem-imagens-pegada' : '', ord.arrastando === ref ? 'ordem-imagens-arrastando' : ''].filter(Boolean).join(' ')
            const credito = creditoDe(img)
            return (
              <li key={ref} className={classe} data-ref={ref} data-posicao={`${i + 1}/${ord.ordem.length}`} onKeyDown={ord.aoTeclarNaLinha(ref)}>
                <button
                  type="button"
                  className={`icon-button ordem-imagens-puxador${pegado ? ' icon-button-pressionado' : ''}`}
                  data-puxador=""
                  aria-label={`Mover ${n}`}
                  aria-pressed={pegado}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  data-tip="Arrastar, ou Alt+↑ e Alt+↓ para mover"
                  style={{ touchAction: 'none' }}
                  {...ord.propsDoPuxador(ref)}
                >
                  <Icon name="arrastar" size={20} />
                </button>
                <span className={`ordem-imagens-miniatura${img.display_mode === 'traco' ? ' ordem-imagens-traco' : ''}`}>
                  {img.skc ? <MiniaturaDoUsuario id={img.id} alt="" /> : <Miniatura caminho={img.miniatura ?? img.tela} alt="" />}
                </span>
                <span className="ordem-imagens-texto">
                  <span className="ordem-imagens-nome">
                    <span className="ordem-imagens-posicao">{i + 1}</span> {n}
                  </span>
                  {credito && <span className="ordem-imagens-credito">{credito}</span>}
                </span>
                <span className="ordem-imagens-acoes">
                  {pegado ? (
                    <>
                      <IconButton icon="subir" label={`Subir ${n}`} onClick={() => void ord.deslocar(ref, -1)} tipPosition="start" />
                      <IconButton icon="descer" label={`Descer ${n}`} onClick={() => void ord.deslocar(ref, 1)} tipPosition="start" />
                    </>
                  ) : (
                    <>
                      {i > 0 && (
                        <button type="button" className="ordem-imagens-primeiro" onClick={() => void porEmPrimeiro(ref)}>
                          Pôr em primeiro
                        </button>
                      )}
                      {/* a última à vista fica: sem imagem, o painel (e o Ordenar, de onde se restaura) some */}
                      {ord.ordem.length > 1 && (
                        <button type="button" className="ordem-imagens-primeiro ordem-imagens-remover" aria-label={`Remover ${n}`} onClick={() => void remover(ref)}>
                          Remover
                        </button>
                      )}
                    </>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
        {ocultas.length > 0 && (
          <section className="ordem-imagens-removidas" aria-labelledby="ordem-imagens-removidas-titulo">
            <h3 id="ordem-imagens-removidas-titulo" className="ordem-imagens-etiqueta">
              Removidas · {ocultas.length}
            </h3>
            <ul role="list" aria-label="Imagens removidas" className="ordem-imagens-lista">
              {ocultas.map((img) => {
                const n = nome(img.id)
                const credito = creditoDe(img)
                return (
                  <li key={img.id} className="ordem-imagens-linha ordem-imagens-removida" data-ref={img.id}>
                    <span className={`ordem-imagens-miniatura${img.display_mode === 'traco' ? ' ordem-imagens-traco' : ''}`}>
                      {img.skc ? <MiniaturaDoUsuario id={img.id} alt="" /> : <Miniatura caminho={img.miniatura ?? img.tela} alt="" />}
                    </span>
                    <span className="ordem-imagens-texto">
                      <span className="ordem-imagens-nome">{n}</span>
                      {credito && <span className="ordem-imagens-credito">{credito}</span>}
                      {img.fora && <span className="ordem-imagens-credito">{POR_QUE_FICA_FORA[img.fora.motivo]}</span>}
                    </span>
                    <span className="ordem-imagens-acoes">
                      <button type="button" className="ordem-imagens-primeiro" aria-label={`Restaurar ${n}`} onClick={() => void restaurar(img.id)}>
                        Restaurar
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {erro && (
          <p className="form-erro" role="alert">
            <Icon name="aviso" size={16} />
            {erro}
          </p>
        )}
      </div>
      <div className="ordem-imagens-pe">
        {escolhida && (
          <button type="button" className="ordem-imagens-botao ordem-imagens-padrao" onClick={() => void padrao()}>
            Ordem padrão
          </button>
        )}
        <button type="button" className="ordem-imagens-botao ordem-imagens-botao-forte" onClick={aoFechar}>
          Concluir
        </button>
      </div>
    </Camada>
  )
}

/**
 * O que as telas com imagem (o item, o objeto SKC, a coluna de Comparar) usam: as imagens na ordem escolhida, se há uma
 * escolha (o item então abre na primeira, não na principal), o «Ordenar as imagens» do painel e o diálogo aberto por ele.
 */
export function useOrdenarAsImagens({ alvo, numero, imagens, computador, fonteDaImagem }: {
  alvo: string
  numero: string
  imagens: readonly ImagemExibida[]
  computador: boolean
  fonteDaImagem?: (itemId: string, imagemId?: string) => string | null
}): { imagens: ImagemExibida[]; escolhida: boolean; aoOrdenar: (e: MouseEvent<HTMLButtonElement>) => void; dialogo: ReactNode } {
  const { imagens: naOrdem, ocultas, escolhida } = useImagensNaOrdem(alvo, imagens, fonteDaImagem)
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLElement | null>(null)
  const aoOrdenar = useCallback((e: MouseEvent<HTMLButtonElement>) => {
    gatilho.current = e.currentTarget
    setAberto(true)
  }, [])
  const devolverFoco = useCallback((): HTMLElement | null => {
    if (gatilho.current?.isConnected) return gatilho.current
    return document.querySelector<HTMLElement>('[aria-label="Ordenar as imagens"]')
  }, [])
  const fechar = useCallback(() => setAberto(false), [])
  const dialogo = aberto && naOrdem.length + ocultas.length > 0 && (
    <OrdemDasImagens alvo={alvo} numero={numero} imagens={naOrdem} escolhida={escolhida} ocultas={ocultas} variante={computador ? 'dialogo' : 'folha'} aoFechar={fechar} devolverFoco={devolverFoco} fonteDaImagem={fonteDaImagem} />
  )
  return { imagens: naOrdem, escolhida, aoOrdenar, dialogo }
}
