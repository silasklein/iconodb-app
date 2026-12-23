import { useId, type ReactNode } from 'react'
import { Icon } from './Icon'
import { useSanfona } from './sanfonas'
import './Sanfona.css'

interface Props {
  /** A chave da escolha guardada neste aparelho («verbete:dados», «filtro:periodo»…). */
  id: string
  titulo: ReactNode
  /** Aberta quando a pessoa ainda não escolheu (pode depender da largura). */
  padrao: boolean
  /** Força aberta (por exemplo, durante a edição); a seta some. */
  forcarAberta?: boolean
  children: ReactNode
}

/** Uma seção que abre e fecha (o verbete): título em caixa alta com a contagem e a seta à direita, como «OBJETOS 158». */
export function SecaoSanfona({ id, titulo, padrao, contagem, rotulo, acao, forcarAberta = false, children }: Props & { contagem?: ReactNode; rotulo: string; acao?: ReactNode }) {
  const [escolha, alternar] = useSanfona(id, padrao)
  const aberta = forcarAberta || escolha
  const corpo = useId()
  return (
    <section className={acao ? 'detalhe-secao sanfona-com-acao' : 'detalhe-secao'} aria-label={rotulo}>
      <h2 className="sanfona-secao-topo">
        <button type="button" className="sanfona-botao" aria-expanded={aberta} aria-controls={corpo} disabled={forcarAberta} onClick={alternar}>
          <span className="sanfona-titulo">{titulo}</span>
          {contagem !== undefined && <span className="sanfona-contagem">{contagem}</span>}
          {!forcarAberta && <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />}
        </button>
      </h2>
      {acao && <span className="sanfona-secao-acao">{acao}</span>}
      <div id={corpo} className="sanfona-secao-corpo" hidden={!aberta}>
        {children}
      </div>
    </section>
  )
}

/** Uma linha que abre e fecha (a busca): a seta à esquerda, o título e, fechada, o começo da lista em cinza. */
export function LinhaSanfona({ id, titulo, padrao, resumo, children }: Props & { resumo?: string }) {
  const [aberta, alternar] = useSanfona(id, padrao)
  const corpo = useId()
  return (
    <div className="sanfona-linha">
      <button type="button" className="sanfona-botao" aria-expanded={aberta} aria-controls={corpo} onClick={alternar}>
        <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />
        <span>{titulo}</span>
        {!aberta && resumo && (
          <span className="sanfona-linha-resumo" aria-hidden="true">
            {resumo}
          </span>
        )}
      </button>
      <div id={corpo} className="sanfona-linha-corpo" hidden={!aberta}>
        {children}
      </div>
    </div>
  )
}
