import { Link, useParams } from 'react-router'
import { capitulosCitados, lugaresDoCapitulo, NOMES, PARTES } from '../banco/passagensBiblicas'
import { Miniatura } from '../ui/Miniatura'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useCarregar } from '../ui/useCarregar'
import './Biblia.css'

/** PROTÓTIPO: «Passagens bíblicas»: os livros da Bíblia, os capítulos de cada um e, em cada capítulo, as figuras e os lugares dos livros que o citam. */
export function Biblia() {
  const { livro, capitulo } = useParams()
  const carga = useCarregar(capitulosCitados, 'biblia')
  const citados = carga.fase === 'ok' ? carga.dados : new Map<string, Map<number, number>>()
  const caps = livro ? (citados.get(livro) ?? new Map<number, number>()) : new Map<number, number>()
  return (
    <div className="biblia">
      <TopoDoCelular voltar={{ href: livro ? (capitulo ? `#/biblia/${livro}` : '#/biblia') : '#/', rotulo: 'Voltar' }} />
      <main className="biblia-corpo">
        {!livro && (
          <>
            <h1>Passagens bíblicas</h1>
            {PARTES.map((p) => {
              const com = p.livros.filter((l) => citados.has(l))
              return com.length === 0 ? null : (
                <section key={p.nome} aria-label={p.nome}>
                  <h2>{p.nome}</h2>
                  <div className="biblia-livros">
                    {com.map((l) => (
                      <Link key={l} to={`/biblia/${l}`} aria-label={NOMES[l] ?? l}>
                        <span>{l}</span>
                        <small>{[...citados.get(l)!.values()].reduce((a, b) => a + b, 0)}</small>
                      </Link>
                    ))}
                  </div>
                </section>
              )
            })}
          </>
        )}
        {livro && !capitulo && (
          <>
            <h1>{NOMES[livro] ?? livro}</h1>
            <Capitulos livro={livro} caps={caps} />
          </>
        )}
        {livro && capitulo && <Capitulo livro={livro} capitulo={Number(capitulo)} caps={caps} />}
      </main>
    </div>
  )
}

function Capitulos({ livro, caps, atual }: { livro: string; caps: Map<number, number>; atual?: number }) {
  const maior = Math.max(1, ...caps.values())
  return (
    <div className="biblia-capitulos">
      {[...caps].map(([c, q]) => (
        <Link key={c} to={`/biblia/${livro}/${c}`} data-peso={q >= maior * 0.5 ? 3 : q >= maior * 0.2 ? 2 : 1} aria-current={c === atual ? 'page' : undefined}>
          {c}
        </Link>
      ))}
    </div>
  )
}

function Capitulo({ livro, capitulo, caps }: { livro: string; capitulo: number; caps: Map<number, number> }) {
  const carga = useCarregar(() => lugaresDoCapitulo(livro, capitulo), `${livro}|${capitulo}`)
  const lista = [...caps.keys()]
  const i = lista.indexOf(capitulo)
  const d = carga.fase === 'ok' ? carga.dados : null
  return (
    <>
      <div className="biblia-titulo">
        <h1>
          {livro === 'Sl' ? 'Salmo' : (NOMES[livro] ?? livro)} {capitulo}
        </h1>
        <span className="biblia-vizinhos">
          {i > 0 && <Link to={`/biblia/${livro}/${lista[i - 1]}`}>← {lista[i - 1]}</Link>}
          {i >= 0 && i < lista.length - 1 && <Link to={`/biblia/${livro}/${lista[i + 1]}`}>{lista[i + 1]} →</Link>}
        </span>
      </div>
      {d && d.figuras.length > 0 && (
        <section aria-label="Figuras">
          <h2>
            Figuras <span className="codigo">{d.figuras.length}</span>
          </h2>
          <div className="biblia-figuras">
            {d.figuras.map((f) => (
              <Link key={f.objeto.itemId + f.versos} to={`/item/${encodeURIComponent(f.objeto.numero)}`}>
                <span className="biblia-figura">{f.objeto.miniatura && <Miniatura caminho={f.objeto.miniatura} alt="" />}</span>
                <strong>{f.versos ? `${capitulo},${f.versos}` : capitulo}</strong>
                <span>{f.objeto.tipo}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {d && (
        <section aria-label="Textos">
          <h2>Textos</h2>
          <dl className="biblia-versos">
            {d.versos.map((v) => (
              <div key={v.versos}>
                <dt>{v.versos ? `${capitulo},${v.versos}` : `${capitulo}`}</dt>
                <dd>
                  {[...new Set(v.lugares.map((l) => l.livro))].map((livro) => (
                    <span key={livro} className="biblia-lugar">
                      <b>{livro}</b>
                      <span>
                      {v.lugares
                        .filter((l) => l.livro === livro)
                        .map((l, k) => (
                          <Link key={l.rota + l.rotulo} to={l.rota}>
                            {k > 0 ? l.rotulo.replace(/^(?:p\.|§) /, '') : l.rotulo}
                          </Link>
                        ))}
                      </span>
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  )
}
