import { Link } from 'react-router'
import { numeroPtBr } from '../ui/numero'
import { Miniatura } from '../ui/Miniatura'
import { PERIODOS, type CodigoDePeriodo } from '../objetos-skc/numeracao'
import { caminhoDaObra, type ObraNaTela } from './obrasNaTela'
import './Periodos.css'

/** As colunas: do Neolítico ao Persa (os períodos das peças do sul do Levante), com a abreviatura do celular. */
const COLUNAS: readonly { codigo: CodigoDePeriodo; nome: string; curto: string }[] = [
  { codigo: 'NE', nome: 'Neolítico', curto: 'Neo' },
  { codigo: 'CA', nome: 'Calcolítico', curto: 'Cal' },
  { codigo: 'BA', nome: 'Bronze Antigo', curto: 'BA' },
  { codigo: 'BI', nome: 'Bronze Inter.', curto: 'BI' },
  { codigo: 'BM', nome: 'Bronze Médio', curto: 'BM' },
  { codigo: 'BT', nome: 'Bronze Tardio', curto: 'BT' },
  { codigo: 'F1', nome: 'Ferro I', curto: 'F I' },
  { codigo: 'F2', nome: 'Ferro II', curto: 'F II' },
  { codigo: 'F3', nome: 'Ferro III', curto: 'F III' },
  { codigo: 'PE', nome: 'Persa', curto: 'Per' },
]
const NOME: ReadonlyMap<string, string> = new Map(PERIODOS.map((p) => [p.codigo, p.nome]))

/** A altura do bloco (0 a 1): a raiz da parte do período na obra, para o pouco também se ver. */
export const alturaDoBloco = (n: number, maior: number): number => (n <= 0 || maior <= 0 ? 0 : Math.sqrt(n / maior))

const pecas = (n: number) => `${numeroPtBr(n)} ${n === 1 ? 'peça' : 'peças'}`

/** O nome da linha para o leitor de tela: «IPIAO I, 270 peças: Neolítico 42, Calcolítico 45». */
function descricao(o: ObraNaTela): string {
  const partes = COLUNAS.flatMap((c) => (o.periodos.get(c.codigo) ? [`${NOME.get(c.codigo)} ${numeroPtBr(o.periodos.get(c.codigo)!)}`] : []))
  return `${o.rotulo}, ${pecas(o.pecas)}${partes.length > 0 ? `: ${partes.join(', ')}` : ''}`
}

/**
 * Os Períodos das Coleções (desenho B, atrás do ícone; aprovado em 23/12/2026, 17:44): uma linha por obra e uma coluna por
 * período; o bloco diz que parte da obra é daquele período. A linha inteira é o link da obra.
 */
export function Periodos({ obras }: { obras: readonly ObraNaTela[] }) {
  return (
    <div className="periodos-das-obras">
      <div className="periodos-cabeca" aria-hidden="true">
        <span />
        <span className="periodos-colunas">
          {COLUNAS.map((c) => (
            <span key={c.codigo}>
              <span className="periodos-nome">{c.nome}</span>
              <span className="periodos-curto">{c.curto}</span>
            </span>
          ))}
        </span>
        <span className="periodos-total">peças</span>
      </div>
      <nav aria-label="Obras por período">
        {obras.map((o) => {
          const maior = Math.max(0, ...COLUNAS.map((c) => o.periodos.get(c.codigo) ?? 0))
          return (
            <Link key={o.chave} className="periodos-linha" to={caminhoDaObra(o.chave)} aria-label={descricao(o)}>
              <span className="periodos-obra">
                <span className="periodos-capa">{o.capa && <Miniatura caminho={o.capa} alt="" />}</span>
                <span className="periodos-sigla">{o.rotulo}</span>
              </span>
              <span className="periodos-colunas">
                {COLUNAS.map((c) => {
                  const n = o.periodos.get(c.codigo) ?? 0
                  return (
                    <span key={c.codigo} className="periodos-celula" title={n > 0 ? `${NOME.get(c.codigo)}: ${pecas(n)}` : undefined}>
                      {n > 0 && <span className="periodos-bloco" style={{ height: `max(2px, ${(alturaDoBloco(n, maior) * 78).toFixed(1)}%)` }} />}
                    </span>
                  )
                })}
              </span>
              <span className="periodos-total codigo">{numeroPtBr(o.pecas)}</span>
            </Link>
          )
        })}
      </nav>
      <p className="periodos-nota">A altura mostra a parte de cada período dentro da obra.</p>
    </div>
  )
}
