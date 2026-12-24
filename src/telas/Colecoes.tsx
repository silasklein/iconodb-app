import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { grupos } from '../banco/consultas'
import { Estante } from '../colecoes/Estante'
import { livrosDasObras, OBRA_SKC, obrasDosGrupos, useObrasNaTela } from '../colecoes/obrasNaTela'
import { CapitulosDaObra, PaginaDaObra } from '../colecoes/PaginaDaObra'
import { PainelSkc } from '../colecoes/PainelSkc'
import { Periodos } from '../colecoes/Periodos'
import { livroDaPublicacao, PUBLICACOES_SKC } from '../leitura/rotulos'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Espera } from '../ui/Espera'
import { IconButton } from '../ui/IconButton'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useCarregar } from '../ui/useCarregar'
import './Colecoes.css'

const NADA = { obras: null, publicacoes: [] }

/**
 * Coleções (aprovado pelo usuário em 23/12/2026, 17:44): a Estante, um desenho a traço por livro; atrás do ícone, os Períodos
 * (`?vista=periodos`). O clique numa obra (`?obra=…`) abre a página dela, com os capítulos; a da SKC, com os objetos, as publicações e
 * as coleções do usuário. Antes eram abas numa linha só: no celular apareciam quatro das quatorze.
 */
export function Colecoes() {
  const [params] = useSearchParams()
  const pedida = params.get('obra')
  const periodos = params.get('vista') === 'periodos'
  const carga = useCarregar(() => grupos())
  const { obras, publicacoes } = useMemo(() => (carga.fase === 'ok' ? obrasDosGrupos(carga.dados) : NADA), [carga])
  // Enquanto os grupos não chegam, as obras saem das fichas; enquanto nada chega, só o título
  const { skc, doPacote } = useObrasNaTela(obras, publicacoes)
  // «?obra=KLEIN» (as publicações do usuário, vindas de um capítulo) é a SKC; «?obra=IPIAO», sem o volume, o primeiro volume dela
  const chave = pedida === PUBLICACOES_SKC ? OBRA_SKC : pedida
  const obra = chave === null ? null : chave === OBRA_SKC ? skc : (doPacote?.find((o) => o.chave === chave) ?? doPacote?.find((o) => o.sigla === chave) ?? null)
  const erro = carga.fase === 'erro' ? <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} /> : carga.fase === 'carregando' && <Espera />

  if (obra) {
    const volumes = obra.chave === OBRA_SKC ? [] : doPacote!.filter((o) => livroDaPublicacao(o.sigla) === livroDaPublicacao(obra.sigla))
    return (
      <div className="colecoes">
        <TopoDoCelular voltar={{ href: '#/colecoes', rotulo: 'Voltar às coleções' }} />
        <main>
          <PaginaDaObra obra={obra} volumes={volumes}>
            {erro}
            {obra.chave === OBRA_SKC ? <PainelSkc publicacoes={publicacoes} /> : obra.grupos.length > 0 && <CapitulosDaObra obra={obra} />}
          </PaginaDaObra>
        </main>
      </div>
    )
  }

  // um quadro por livro; o volume escolhe-se na página dele (pedido do usuário, 23/12/2026, 22:03)
  const naTela = doPacote && [skc, ...livrosDasObras(doPacote)]
  return (
    <div className="colecoes">
      <TopoDoCelular voltar={{ href: '#/' }} />
      <main>
        <div className="colecoes-cabecalho">
          <h1>Coleções</h1>
          <div className="colecoes-vistas" role="group" aria-label="Como mostrar as obras">
            <IconButton icon="colecoes" label="Estante" href="#/colecoes" atual={!periodos} />
            <IconButton icon="periodos" label="Períodos" href="#/colecoes?vista=periodos" atual={periodos} />
          </div>
        </div>
        {erro}
        {naTela && (periodos ? <Periodos obras={naTela} /> : <Estante obras={naTela} />)}
      </main>
    </div>
  )
}
