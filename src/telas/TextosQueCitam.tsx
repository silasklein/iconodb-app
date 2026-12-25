import { Link } from 'react-router'
import type { ObjetoResumo } from '../banco/tipos'
import { type TextoQueCita, textosDaObra } from '../banco/textosDaObra'
import { Contagem } from '../ui/Contagem'
import { Espera } from '../ui/Espera'
import { useCarregar } from '../ui/useCarregar'
import { SecaoDeObjetos } from './detalhe'
import './TextosQueCitam.css'

/**
 * Quem cita a obra: «Textos que a citam» (aprovado em 25/12/2026), por livro e capítulo, cada lugar com o link para o trecho, e «Objetos que a citam». Sem textos, a
 * primeira seção não aparece; a obra que só os textos citam não mostra a dos objetos vazia.
 */
export function QuemCitaAObra({ obraId, objetos, computador }: { obraId: string; objetos: ObjetoResumo[]; computador: boolean }) {
  const carga = useCarregar(() => textosDaObra(obraId), `textos:${obraId}`)
  const textos = carga.fase === 'ok' ? carga.dados : []
  return (
    <>
      {carga.fase === 'carregando' && <Espera />}
      {textos.length > 0 && <TextosQueCitam textos={textos} />}
      {(objetos.length > 0 || (carga.fase !== 'carregando' && textos.length === 0)) && (
        <SecaoDeObjetos rotulo="Objetos que citam esta obra" titulo="Objetos que a citam" objetos={objetos} computador={computador} />
      )}
    </>
  )
}

function TextosQueCitam({ textos }: { textos: TextoQueCita[] }) {
  const lugares = textos.reduce((soma, t) => soma + t.lugares.length, 0)
  return (
    <section className="detalhe-secao" aria-label="Textos que citam esta obra">
      <div className="detalhe-secao-topo">
        <h2>Textos que a citam</h2>
        <Contagem n={lugares} um="lugar" varios="lugares" className="codigo" />
      </div>
      <ul className="textos-que-citam">
        {textos.map((t) => (
          <li key={t.chave}>
            <p className="texto-que-cita">
              <span className="codigo">{t.livro}</span>
              {t.titulo && <span className="texto-que-cita-titulo">{t.titulo}</span>}
            </p>
            <ul className="texto-que-cita-lugares" aria-label={`Lugares em ${t.livro}${t.titulo ? `, ${t.titulo}` : ''}`}>
              {t.lugares.map((l) => (
                <li key={l.rota + l.rotulo}>
                  <Link to={l.rota}>{l.rotulo}</Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
