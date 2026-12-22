import type { Motivo } from '../banco/certeza'
import { SinalDeCerteza } from './SinalDeCerteza'

/**
 * Os motivos da peça, cada um com o sinal da certeza dele antes (nenhum quando a fonte afirma). `separador`: o que fica entre
 * dois deles na linha corrida do cartão; no subtítulo da peça o espaço basta (só o leitor de tela ouve a vírgula).
 */
export function Motivos({ motivos, tamanho = 18, separador }: { motivos: readonly Motivo[]; tamanho?: number; separador?: string }) {
  return (
    <>
      {motivos.map((m, i) => (
        <span key={m.texto} className="motivo">
          {i > 0 && (separador ? separador : <span className="so-leitor">, </span>)}
          {m.certeza !== 'asserted' && (
            <>
              <SinalDeCerteza certeza={m.certeza} tamanho={tamanho} />{' '}
            </>
          )}
          {m.texto}
        </span>
      ))}
    </>
  )
}
