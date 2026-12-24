import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAtalhos } from '../app/useAtalhos'
import { amostraDoVerbete, verbetes } from '../banco/consultas'
import { useEdicoesDosVerbetes, useFormasEmUso } from '../glossario/doUsuario'
import { situacaoDoVerbete } from '../glossario/modelo'
import { aprovarVerbete, reabrirVerbete } from '../glossario/operacoes'
import { CitacaoEmPortugues } from '../item/PainelHipotese'
import { formatarLocalizador } from '../banco/referencias'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { MarcadorDeNivel } from '../ui/MarcadorDeNivel'
import { Miniatura } from '../ui/Miniatura'
import { numeroPtBr } from '../ui/numero'
import { SinalDeCerteza } from '../ui/SinalDeCerteza'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import './Estado.css'
import './Conferencia.css'

/** O que se deixou para depois e o que se aprovou, enquanto o app está aberto: abrir um verbete e voltar não recomeça a fila. */
const desta = { depois: [] as readonly string[], feitos: [] as readonly string[] }

/** Só para os testes. */
export function esquecerAConferencia(): void {
  desta.depois = []
  desta.feitos = []
}

/**
 * Conferir por peso (plano 6, 24/12/2026): um verbete por vez, do mais usado ao menos usado, com o que é preciso para decidir
 * (três desenhos, a frase da fonte, o alemão e o inglês). ✓ aprova a forma (a mesma aprovação da página do verbete), o lápis
 * leva a ela, → deixa para depois.
 */
export function Conferencia() {
  const computador = useBreakpoint() === 'computador'
  const carga = useCarregar(() => verbetes())
  const formas = useFormasEmUso()
  const edicoes = useEdicoesDosVerbetes()
  const [depois, setDepois] = useState(desta.depois)
  const [feitos, setFeitos] = useState(desta.feitos)
  desta.depois = depois
  desta.feitos = feitos
  const lista = useMemo(() => {
    if (carga.fase !== 'ok') return null
    const l = carga.dados.map((v) => {
      const original = v.pt ?? v.de ?? v.id
      return { id: v.id, nome: formas.get(v.id) ?? original, usos: v.objetos, aprovado: situacaoDoVerbete(edicoes.get(v.id) ?? null, original, v.status).status === 'approved' }
    })
    l.sort((a, b) => b.usos - a.usos)
    const total = l.reduce((n, v) => n + v.usos, 0)
    const conferidos = l.reduce((n, v) => n + (v.aprovado ? v.usos : 0), 0)
    // quantos faltam para a metade dos usos, na ordem do peso
    let soma = conferidos
    let faltam = 0
    for (const v of l) {
      if (soma >= total / 2) break
      if (!v.aprovado) {
        soma += v.usos
        faltam++
      }
    }
    return { l, parte: total ? conferidos / total : 0, faltam }
  }, [carga, formas, edicoes])
  const fila = lista ? lista.l.filter((v) => !v.aprovado && v.usos > 0) : []
  const atual = fila.find((v) => !depois.includes(v.id)) ?? null
  const amostra = useCarregar(() => (atual ? amostraDoVerbete(atual.id) : Promise.resolve(null)), atual?.id ?? '')
  const ultimo = feitos[feitos.length - 1]

  // Uma tecla presa não aprova a fila inteira: vale um toque por vez, e só o verbete que já mostrou os desenhos e a frase.
  const presa = useRef(false)
  useEffect(() => {
    const aoDescer = (e: KeyboardEvent) => {
      presa.current = e.repeat
    }
    const aoSubir = () => {
      presa.current = false
    }
    window.addEventListener('keydown', aoDescer, true)
    window.addEventListener('keyup', aoSubir, true)
    return () => {
      window.removeEventListener('keydown', aoDescer, true)
      window.removeEventListener('keyup', aoSubir, true)
    }
  }, [])
  const aprovar = () => {
    if (!atual || presa.current || amostra.fase !== 'ok' || amostra.dados?.id !== atual.id) return
    setFeitos((f) => [...f, atual.id])
    void aprovarVerbete(atual.id, atual.nome)
  }
  const pular = () => {
    if (atual) setDepois((d) => [...d, atual.id])
  }
  const desfazer = () => {
    if (!ultimo) return
    setFeitos((f) => f.slice(0, -1))
    void reabrirVerbete(ultimo)
  }
  // com o foco num link ou num botão, Enter é dele
  const comEnter = () => (document.activeElement?.closest('a, button') ? false : aprovar())
  useAtalhos({ Enter: comEnter, ArrowRight: pular, u: desfazer }, 'conferencia')
  const dados = amostra.fase === 'ok' ? amostra.dados : null
  const h = dados?.hipotese ?? null
  const pct = (x: number) => `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`

  const botaoDeDesfazer = ultimo ? <IconButton icon="desfazer" label="Desfazer a última aprovação" shortcut="U" onClick={desfazer} /> : undefined

  return (
    <div className="pagina-consulta">
      <TopoDoCelular voltar={{ href: '#/revisao' }} busca={false} acoes={botaoDeDesfazer} />
      <main className="conferencia">
        <header className="conferencia-topo">
          <div className="conferencia-titulo">
            <h1>Conferir por peso</h1>
            {computador && botaoDeDesfazer}
          </div>
          {lista && (
            <>
              <div className="conferencia-barra" role="img" aria-label={`${pct(lista.parte)} dos usos conferidos`}>
                <span style={{ width: `${lista.parte * 100}%` }} />
                <i aria-hidden="true" />
              </div>
              <p className="conferencia-apoio">
                <b>{pct(lista.parte)}</b> dos usos conferidos{lista.faltam > 0 && ` · ${lista.faltam === 1 ? 'falta 1 verbete' : `faltam ${numeroPtBr(lista.faltam)} verbetes`} para a metade`}
              </p>
            </>
          )}
        </header>
        {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
        {lista && !atual && <p className="conferencia-vazia">Nada mais a conferir por agora.</p>}
        {atual && (
          <article className="conferencia-carta" aria-label={atual.nome}>
            <div className="conferencia-desenhos">
              {(dados?.objetos ?? []).map((o) => (
                <Link key={o.numero} to={`/item/${encodeURIComponent(o.numero)}`} aria-label={o.origem}>
                  <Miniatura caminho={o.miniatura} alt="" />
                  <span className="codigo">{o.origem}</span>
                </Link>
              ))}
            </div>
            <h2>{atual.nome}</h2>
            <p className="conferencia-linguas">
              {dados?.de && <i lang="de">{dados.de}</i>}
              {dados?.en && <span lang="en">{dados.en}</span>}
            </p>
            {h?.citacaoPt && (
              <blockquote className="conferencia-frase">
                <CitacaoEmPortugues texto={h.citacaoPt} className="conferencia-citacao" />
                <footer>
                  <MarcadorDeNivel nivel={h.nivel} />
                  {h.modalidade !== 'asserted' && <SinalDeCerteza certeza={h.modalidade} />}
                  {h.locator && formatarLocalizador(h.locator)}
                </footer>
              </blockquote>
            )}
            <p className="conferencia-usos">{`${numeroPtBr(atual.usos)} ${atual.usos === 1 ? 'objeto' : 'objetos'}`}</p>
          </article>
        )}
      </main>
      {atual && (
        <div className="conferencia-acoes" role="toolbar" aria-label="Decidir">
          <Link className="conferencia-acao" to={`/verbete/${encodeURIComponent(atual.id)}`} aria-label={`Abrir e corrigir: ${atual.nome}`} data-tip="Corrigir">
            <Icon name="editarFicha" size={24} />
          </Link>
          <button type="button" className="conferencia-acao conferencia-certo" aria-label={`Está certo: ${atual.nome}`} data-tip="Está certo (Enter)" onClick={aprovar}>
            <Icon name="confirmar" size={24} />
          </button>
          <button type="button" className="conferencia-acao" aria-label="Deixar para depois" data-tip="Depois (→)" onClick={pular}>
            <Icon name="proximo" size={24} />
          </button>
        </div>
      )}
    </div>
  )
}
