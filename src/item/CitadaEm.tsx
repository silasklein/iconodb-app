/**
 * «Citada em N lugares» (passo 2 do plano geral, tela 4 aprovada em 23/12/2026): as descrições das outras peças e as introduções
 * que citam a peça, no livro dela e nos outros, contando os intervalos («437–441» cita a 439). Cada lugar com o título, a frase
 * com a citação destacada e o que ele é. O que as seções dos livros dizem continua em «Discutida em».
 */
import { LinkComOrigem, OrigemDosLinks } from '../app/OrigemDosLinks'
import { lugaresQueCitam, type LugarQueCita } from '../banco/citacoesDePecas'
import { linguaDaObra } from '../banco/linguas'
import { useCarregar } from '../ui/useCarregar'
import { Discutida } from './Figura'

const quantosLugares = (n: number) => `${n} ${n === 1 ? 'lugar' : 'lugares'}`

function Frase({ lugar: { frase, destaque, lingua, sigla } }: { lugar: LugarQueCita }) {
  return (
    <span className="discutida-frase" lang={lingua === 'pt' ? 'pt-BR' : linguaDaObra(sigla)}>
      {destaque ? (
        <>
          {frase.slice(0, destaque.inicio)}
          <span className="discutida-fig">{frase.slice(destaque.inicio, destaque.fim)}</span>
          {frase.slice(destaque.fim)}
        </>
      ) : (
        frase
      )}
    </span>
  )
}

/** `junto`: embaixo da leitura da peça; senão, uma voz própria (a peça sem texto nenhum). */
export function CitadaEm({ objeto, itens, rotulo, fechada = false, junto = true }: { objeto: string; itens: readonly string[]; /** A origem que os links levam («‹ IPIAO II: 439»). */ rotulo: string; fechada?: boolean; junto?: boolean }) {
  const carga = useCarregar(() => lugaresQueCitam(objeto, itens), `${objeto}|${itens.join('|')}`)
  if (carga.fase !== 'ok' || carga.dados.length === 0) return null
  const lista = (
    <Discutida titulo={`Citada em ${quantosLugares(carga.dados.length)}`} fechada={fechada} classe="discutida discutida-secoes">
      {carga.dados.map((l) => (
        <li key={`${l.sigla}|${l.titulo}`}>
          <LinkComOrigem to={l.rota}>
            <span className="discutida-paragrafo">{l.titulo}</span>
            <span className="discutida-texto">
              <Frase lugar={l} />
              <span className="discutida-onde">{l.tipo}</span>
            </span>
          </LinkComOrigem>
        </li>
      ))}
    </Discutida>
  )
  return (
    <OrigemDosLinks rotulo={rotulo}>
      {junto ? (
        <div className="discutida-junto citada-em" role="group" aria-label="Onde a peça é citada">
          {lista}
        </div>
      ) : (
        <div className="leitura figura-voz citada-em" role="group" aria-label="Onde a peça é citada">
          <div className="leitura-fonte" />
          <div className="leitura-corpo">{lista}</div>
        </div>
      )}
    </OrigemDosLinks>
  )
}
