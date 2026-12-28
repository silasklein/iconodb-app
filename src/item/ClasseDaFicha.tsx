import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CLASSES, rotuloDaClasse, type Classe } from '../banco/classes'
import { caminhoPorExtenso, classeDaForma } from '../banco/formas'
import { formasDosObjetos } from '../banco/consultas/formas'
import { classeDoObjetoNoPacote, type ClasseComFonte } from '../banco/consultas'
import { MarcaDaFonte } from '../cssl/NaPagina'
import { useMarcaDoLivro } from './MarcasDosLivros'
import { useBreakpoint } from '../ui/useBreakpoint'
import { Camada } from '../ui/Camada'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { escolherClasse, useClasseEscolhida, voltarAClasseDoPacote } from './classe'
import '../colecoes/FolhaDeColecao.css'
import '../imagens-usuario/MarcaSkc.css'
import '../sitios/Sitios.css'

const MSG_FALHOU = 'Não foi possível guardar a mudança; tente de novo.'

/** A classe do pacote de um objeto (undefined enquanto lê; null: «Sem classe» no pacote). */
function useClasseDoPacote(numero: string): ClasseComFonte | null | undefined {
  const [lida, setLida] = useState<{ numero: string; c: ClasseComFonte | null } | null>(null)
  useEffect(() => {
    let vivo = true
    classeDoObjetoNoPacote(numero).then(
      (c) => vivo && setLida({ numero, c }),
      () => vivo && setLida({ numero, c: null }),
    )
    return () => {
      vivo = false
    }
  }, [numero])
  return lida?.numero === numero ? lida.c : undefined
}

/** O caminho dos subtipos do objeto, de cima para baixo (28/12/2026): [«Escaraboide», «Tipo II»], e o livro que os dá. */
function useSubtipos(numero: string): { classe: Classe | null; caminho: string[]; fonte: string } | null {
  const [lido, setLido] = useState<{ numero: string; r: { classe: Classe | null; caminho: string[]; fonte: string } | null } | null>(null)
  useEffect(() => {
    let vivo = true
    formasDosObjetos().then(
      (f) => {
        const forma = f.doObjeto.get(numero)
        if (vivo) setLido({ numero, r: forma ? { classe: classeDaForma(f.arvore, forma.forma), caminho: caminhoPorExtenso(f.arvore, forma.forma), fonte: forma.fonte } : null })
      },
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [numero])
  return lido?.numero === numero ? lido.r : null
}

const nomeDaClasse = (c: Classe) => (c === 'sem' ? 'sem classe' : rotuloDaClasse(c, true))
const ondeDiz = (fonte: string) => (fonte === 'CSSL' ? 'na CSSL' : 'no livro')

/**
 * A linha «Classe» da ficha (pedido do usuário de 04/12/2026): a classe do artefato que vale nos filtros do mapa e da busca,
 * com a fonte que a deu (a marca do livro, «CSSL»), e o lápis que a troca. A troca é um registro `classe` na camada do
 * usuário (src/item/classe.ts): o dado do pacote continua visível como «no livro: …».
 */
export function ClasseDaFicha({ numero }: { numero: string }) {
  const marcaDoLivro = useMarcaDoLivro()
  const computador = useBreakpoint() === 'computador'
  const doPacote = useClasseDoPacote(numero)
  const escolhida = useClasseEscolhida(numero)
  const subtipos = useSubtipos(numero)
  const [trocando, setTrocando] = useState(false)
  const gatilho = useRef<HTMLElement | null>(null)
  if (doPacote === undefined && escolhida === null) return <span className="item-ficha-sitio-nome">…</span>
  const doLivro: Classe = doPacote?.classe ?? 'sem'
  const atual = escolhida ?? doLivro
  const trocada = escolhida !== null && escolhida !== doLivro
  // os subtipos são da classe do livro: na que a pessoa trocou por outra, não se dizem
  const caminho = subtipos?.classe === atual ? subtipos.caminho : []
  const fontes = doPacote ? [...new Set([doPacote.fonte, ...(caminho.length > 0 ? [subtipos!.fonte] : [])])] : []
  return (
    <span className="item-ficha-sitio" data-testid="classe-da-ficha">
      <span className="item-ficha-sitio-nome">
        <span>
          {atual === 'sem' ? 'Sem classe' : rotuloDaClasse(atual, true)}
          {caminho.map((c) => (
            <Fragment key={c}>
              {' '}
              <span className="item-classe-nivel">› {c}</span>
            </Fragment>
          ))}
        </span>
        {trocada && (
          <small className="item-ficha-no-livro">
            {doPacote ? ondeDiz(doPacote.fonte) : 'no livro'}: {nomeDaClasse(doLivro)}
          </small>
        )}
        {!trocada && fontes.map((f) => <MarcaDaFonte key={f} texto={marcaDoLivro(f)} />)}
      </span>
      <IconButton
        icon="editarFicha"
        label="Trocar a classe do artefato"
        abre="dialog"
        expandido={trocando}
        tipPosition="start"
        onClick={(e) => {
          gatilho.current = e.currentTarget
          setTrocando(true)
        }}
      />
      {trocando && (
        <TrocarClasse
          numero={numero}
          atual={atual}
          doLivro={doLivro}
          fonte={doPacote?.fonte ?? null}
          trocada={trocada}
          variante={computador ? 'dialogo' : 'folha'}
          aoFechar={() => setTrocando(false)}
          devolverFoco={() => (gatilho.current?.isConnected ? gatilho.current : null)}
        />
      )}
    </span>
  )
}

interface PropsDaTroca {
  numero: string
  atual: Classe
  doLivro: Classe
  fonte: string | null
  trocada: boolean
  variante: 'folha' | 'dialogo'
  aoFechar: () => void
  devolverFoco: () => HTMLElement | null
}

/** «Classe deste objeto · SKC»: a lista das classes (rádio, as subclasses recuadas), Cancelar / Trocar e «Voltar à do livro». */
function TrocarClasse({ numero, atual, doLivro, fonte, trocada, variante, aoFechar, devolverFoco }: PropsDaTroca) {
  const marcaDoLivro = useMarcaDoLivro()
  const [escolhida, setEscolhida] = useState<Classe>(atual)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const grupo = useRef<HTMLDivElement>(null)

  const tentar = async (acao: () => Promise<unknown>) => {
    if (ocupado) return
    setErro(null)
    setOcupado(true)
    try {
      await acao()
      aoFechar()
    } catch {
      setOcupado(false)
      setErro(MSG_FALHOU)
    }
  }
  const trocar = () => {
    if (escolhida === atual) return aoFechar()
    // escolher de novo a do livro é voltar a ela (não grava uma escolha igual ao livro)
    void tentar(() => (escolhida === doLivro ? voltarAClasseDoPacote(numero) : escolherClasse(numero, escolhida)))
  }
  const teclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const i = CLASSES.findIndex((c) => c.codigo === escolhida)
    const j = e.key === 'ArrowDown' ? Math.min(CLASSES.length - 1, i + 1) : Math.max(0, i - 1)
    setEscolhida(CLASSES[j]!.codigo)
    requestAnimationFrame(() => grupo.current?.querySelectorAll<HTMLElement>('[role="radio"]')[j]?.focus())
  }
  const deOnde = trocada ? `trocada por você · ${fonte ? ondeDiz(fonte) : 'no livro'}: ${nomeDaClasse(doLivro)}` : fonte ? `${ondeDiz(fonte)} · ${marcaDoLivro(fonte)}` : 'nenhuma fonte dá a classe'

  return (
    <Camada variante={variante} rotulo="Classe deste objeto" aoFechar={aoFechar} devolverFoco={devolverFoco} prefixo="trocar-sitio">
      <div className="trocar-sitio-topo">
        <h2 className="trocar-sitio-etiqueta">Classe deste objeto · SKC</h2>
        <IconButton icon="fechar" label="Fechar sem trocar" shortcut="Escape" shortcutLabel="Esc" tipPosition="start" onClick={aoFechar} />
      </div>
      <div className="trocar-sitio-rolagem">
        <div className="trocar-sitio-atual">
          <span className="trocar-sitio-atual-rotulo">Atual</span>
          <span className="trocar-sitio-atual-texto">
            <span className="trocar-sitio-nome">{atual === 'sem' ? 'Sem classe' : rotuloDaClasse(atual, true)}</span>
            <span className="trocar-sitio-apoio">{deOnde}</span>
          </span>
        </div>
        <div ref={grupo} role="radiogroup" aria-label="Escolher a classe" className="trocar-sitio-lista" onKeyDown={teclar}>
          {CLASSES.map((c) => (
            <button
              key={c.codigo}
              type="button"
              role="radio"
              aria-checked={escolhida === c.codigo}
              tabIndex={escolhida === c.codigo ? 0 : -1}
              className="trocar-sitio-opcao"
              data-nivel={c.pai ? 1 : 0}
              onClick={() => {
                setEscolhida(c.codigo)
                setErro(null)
              }}
            >
              <span className="trocar-sitio-radio" aria-hidden="true" />
              <span className="trocar-sitio-opcao-textos">
                <span className="trocar-sitio-opcao-nome">{c.pai ? rotuloDaClasse(c.codigo, true) : c.rotulo}</span>
                {c.codigo === doLivro && <span className="trocar-sitio-opcao-apoio">{fonte ? `${ondeDiz(fonte)} · ${marcaDoLivro(fonte)}` : 'a do pacote'}</span>}
              </span>
            </button>
          ))}
        </div>
        <p className="trocar-sitio-nota">
          A troca fica registrada como <span className="marca-skc">SKC</span> e vale nos filtros do mapa e da busca. A classe {fonte ? ondeDiz(fonte) : 'do pacote'} fica guardada e continua visível na ficha.
        </p>
        {erro && (
          <p className="form-erro" role="alert">
            <Icon name="aviso" size={16} />
            {erro}
          </p>
        )}
      </div>
      <div className="trocar-sitio-pe">
        {trocada && (
          <button type="button" className="trocar-sitio-botao trocar-sitio-voltar" onClick={() => void tentar(() => voltarAClasseDoPacote(numero))} disabled={ocupado}>
            Voltar à classe {fonte === 'CSSL' ? 'da CSSL' : 'do livro'}
          </button>
        )}
        <button type="button" className="trocar-sitio-botao" onClick={aoFechar}>
          Cancelar
        </button>
        <button type="button" className="trocar-sitio-botao trocar-sitio-botao-forte" onClick={trocar} disabled={ocupado}>
          Trocar
        </button>
      </div>
    </Camada>
  )
}
