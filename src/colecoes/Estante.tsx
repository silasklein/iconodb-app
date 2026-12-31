import { Link } from 'react-router'
import { excertoDoLivro } from '../leitura/rotulos'
import { Miniatura } from '../ui/Miniatura'
import { caminhoDaObra, type ObraNaTela } from './obrasNaTela'
import './Estante.css'

/**
 * A Estante das Coleções (desenho A, aprovado em 23/12/2026, 17:44; na versão branca): um quadro por obra, com um desenho a traço
 * dela, a sigla, os autores e o ano. O quadro inteiro é o link.
 */
export function Estante({ obras }: { obras: readonly ObraNaTela[] }) {
  return (
    <nav aria-label="Obras" className="estante">
      {obras.map((o) => (
        <Link key={o.chave} className="estante-obra" to={caminhoDaObra(o.chave)}>
          <span className="estante-capa" aria-hidden="true">
            {o.capa && <Miniatura caminho={o.capa} alt="" />}
          </span>
          <span className="estante-sigla">
            {o.rotulo}
            {excertoDoLivro(o.sigla) && <span className="estante-excerto"> excerto</span>}
          </span>
          <span className="estante-apoio">
            <span>{o.apoio}</span>
            {o.ano !== null && <span className="codigo">{o.ano}</span>}
          </span>
        </Link>
      ))}
    </nav>
  )
}
