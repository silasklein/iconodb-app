import { useEffect, useRef, useState } from 'react'
import { plural } from '../usuario/textosDaSync'
import { sincronizarAgora } from '../usuario/useSincronizacao'
import { oQueSoEstaAqui, pedirParaApagar, podeApagar, resultadoDeApagar, type OQueSoEstaAqui } from './apagar'

type Fase = { nome: 'fechada' } | { nome: 'conferindo' } | { nome: 'conferida'; aqui: OQueSoEstaAqui } | { nome: 'sem-saber' } | { nome: 'apagando' }

/** O que falta subir, em palavras: «3 alterações e 1 imagem». */
export function oQueFalta({ alteracoes, imagens }: OQueSoEstaAqui): string {
  return [alteracoes > 0 ? plural(alteracoes, 'alteração', 'alterações') : '', imagens > 0 ? plural(imagens, 'imagem', 'imagens') : ''].filter(Boolean).join(' e ')
}

/**
 * «Este aparelho», no fim da Sincronização: apagar daqui tudo o que o app guardou (antes de vender ou emprestar o aparelho). Primeiro
 * salva e sincroniza e confere o que ainda só existe aqui; com alguma alteração ou imagem por enviar, não apaga.
 */
export function ApagarEsteAparelho({ apagar = pedirParaApagar }: { apagar?: () => void }) {
  const [fase, setFase] = useState<Fase>({ nome: 'fechada' })
  const resultado = resultadoDeApagar()
  const naoDeu =
    resultado === 'nao-deu'
      ? 'Nem tudo foi apagado: o app deve estar aberto em outra janela. Feche-a e tente de novo.'
      : resultado === 'ha-por-enviar'
        ? 'Nada foi apagado: apareceu algo por enviar. Salve e sincronize, e tente de novo.'
        : null
  const montada = useRef(true)
  const botao = useRef<HTMLButtonElement>(null)
  const pergunta = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
    }
  }, [])
  useEffect(() => {
    if (fase.nome === 'conferida' || fase.nome === 'sem-saber') pergunta.current?.focus()
  }, [fase])

  async function conferir() {
    setFase({ nome: 'conferindo' })
    try {
      await sincronizarAgora('manual').catch(() => null)
      const aqui = await oQueSoEstaAqui()
      if (montada.current) setFase({ nome: 'conferida', aqui })
    } catch {
      if (montada.current) setFase({ nome: 'sem-saber' })
    }
  }
  const fechar = () => {
    setFase({ nome: 'fechada' })
    requestAnimationFrame(() => botao.current?.focus())
  }

  return (
    <section className="sync-secao sync-secao-tela sync-aparelho" aria-labelledby="sync-aparelho">
      <h2 id="sync-aparelho">Este aparelho</h2>
      <p className="sync-nota">O app guarda aqui uma cópia dos livros, das imagens e do que é seu, para funcionar sem internet. Apagar tira essa cópia e o login; o Dropbox não muda.</p>
      {fase.nome === 'fechada' && naoDeu && (
        <p role="alert" className="sync-aparelho-naodeu">
          {naoDeu}
        </p>
      )}
      {(fase.nome === 'fechada' || fase.nome === 'conferindo') && (
        <button ref={botao} type="button" className="sync-acao-erro" aria-disabled={fase.nome === 'conferindo' || undefined} onClick={() => fase.nome === 'fechada' && void conferir()}>
          {fase.nome === 'conferindo' ? 'Conferindo se tudo está no Dropbox…' : 'Apagar os dados deste aparelho…'}
        </button>
      )}
      {fase.nome === 'sem-saber' && (
        <div className="sync-aparelho-pergunta">
          <p ref={pergunta} tabIndex={-1}>
            Não foi possível conferir se tudo está no Dropbox. Nada foi apagado; tente de novo mais tarde.
          </p>
          <button type="button" className="sync-acao-erro" onClick={fechar}>
            Fechar
          </button>
        </div>
      )}
      {fase.nome === 'conferida' && !podeApagar(fase.aqui) && (
        <div className="sync-aparelho-pergunta">
          <p ref={pergunta} tabIndex={-1}>
            Ainda não dá para apagar: {oQueFalta(fase.aqui)} só {fase.aqui.alteracoes + fase.aqui.imagens === 1 ? 'existe' : 'existem'} neste aparelho. Conecte-se à internet, toque em «Salvar e
            sincronizar» e tente de novo.
          </p>
          <button type="button" className="sync-acao-erro" onClick={fechar}>
            Fechar
          </button>
        </div>
      )}
      {fase.nome === 'conferida' && podeApagar(fase.aqui) && (
        <div className="sync-aparelho-pergunta">
          <p ref={pergunta} tabIndex={-1}>
            Tudo o que é seu já está no Dropbox. Para usar o app aqui outra vez, será preciso entrar e baixar os livros de novo.
            {fase.aqui.rascunhos > 0 && ` ${plural(fase.aqui.rascunhos, 'formulário começado e não salvo se perde', 'formulários começados e não salvos se perdem')}.`}
          </p>
          <div className="sync-aparelho-acoes">
            <button
              type="button"
              className="sync-aparelho-apagar"
              onClick={() => {
                setFase({ nome: 'apagando' })
                apagar()
              }}
            >
              Apagar deste aparelho
            </button>
            <button type="button" className="sync-acao-erro" onClick={fechar}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {fase.nome === 'apagando' && <p role="status">Apagando…</p>}
    </section>
  )
}
