import { Fragment } from 'react'
import { CONTEXTOS, ROTULO_DO_CONTEXTO, declaracoesDoContexto, rotuloDaTecla, type Declaracao } from '../app/atalhos'
import { useAtalhos } from '../app/useAtalhos'
import { Icon, type IconName } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { SinalDeCerteza } from '../ui/SinalDeCerteza'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint } from '../ui/useBreakpoint'
import { useIrParaTras } from '../ui/useVoltar'
import './Estado.css'
import './Atalhos.css'

/** Uma tecla (ou "g" e depois a letra) em `<kbd>`: letras em maiúscula, setas e Esc como símbolos. */
function Tecla({ tecla }: { tecla: string }) {
  const partes = tecla.split(' ')
  return (
    <span className="atalho-tecla">
      {partes.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="atalho-depois"> depois </span>}
          <kbd>{rotuloDaTecla(p)}</kbd>
        </Fragment>
      ))}
    </span>
  )
}

function Teclas({ d }: { d: Declaracao }) {
  const mostradas = d.mostrar ?? d.teclas
  return (
    <span className="atalho-teclas">
      {mostradas.map((t, i) => (
        <Fragment key={t}>
          {i > 0 && !d.juntas && <span className="atalho-ou"> ou </span>}
          <Tecla tecla={t} />
        </Fragment>
      ))}
    </span>
  )
}

/** A legenda dos ícones (plano 3): os que aparecem sozinhos, sem o nome ao lado, na ordem em que se encontram. */
const ICONES: { titulo: string; itens: [IconName, string][] }[] = [
  {
    titulo: 'Seções',
    itens: [
      ['colecoes', 'Coleções: os livros'],
      ['glossario', 'Glossário'],
      ['sitios', 'Sítios'],
      ['bibliografia', 'Bibliografia'],
      ['biblia', 'Bíblia: as passagens que os livros citam'],
      ['revisao', 'Revisão'],
      ['notas', 'Minhas notas'],
      ['sincronizar', 'Sincronizar'],
      ['menu', 'Menu'],
    ],
  },
  {
    titulo: 'Na peça',
    itens: [
      ['livro', 'Ler no livro'],
      ['niveis', 'Hipóteses por nível'],
      ['traducao', 'Ver o original'],
      ['guardar', 'Pôr numa coleção'],
      ['comparar', 'Comparar'],
      ['ampliar', 'Ampliar a imagem'],
      ['adicionarImagem', 'Pôr uma imagem sua'],
      ['divergem', 'Os livros divergem'],
    ],
  },
  {
    titulo: 'Escrever e corrigir',
    itens: [
      ['escrever', 'Escrever uma nota'],
      ['editarFicha', 'Corrigir um dado'],
      ['registrarHipotese', 'Registrar uma hipótese'],
      ['conferir', 'Conferir na fonte'],
      ['confirmar', 'Está certo, concluir'],
      ['mesclar', 'Mesclar dois verbetes'],
      ['desfazer', 'Desfazer'],
      ['excluir', 'Excluir'],
    ],
  },
  {
    titulo: 'Andar e procurar',
    itens: [
      ['buscar', 'Buscar'],
      ['filtro', 'Filtrar'],
      ['adicionar', 'Com este motivo'],
      ['reduzir', 'Sem este motivo'],
      ['buscaGuardada', 'Guardar a busca com um nome'],
      ['ordenar', 'Ordenar'],
      ['proximo', 'Seguinte'],
      ['detalhe', 'Ir a outra tela'],
      ['expandir', 'Abrir aqui mesmo'],
      ['periodos', 'Os períodos'],
      ['copiar', 'Copiar a referência'],
    ],
  },
]

function LegendaDosIcones() {
  return (
    <section className="atalhos-secao" aria-labelledby="atalhos-icones">
      <h2 id="atalhos-icones">Ícones</h2>
      {ICONES.map((g) => (
        <div key={g.titulo} className="legenda-grupo">
          <h3>{g.titulo}</h3>
          <ul>
            {g.itens.map(([icone, nome]) => (
              <li key={icone}>
                <Icon name={icone} size={22} />
                <span>{nome}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

/** O que cada marca da tela quer dizer (sublinhados, imagem invertida, siglas). */
function Convencoes() {
  return (
    <section className="atalhos-secao" aria-labelledby="atalhos-convencoes">
      <h2 id="atalhos-convencoes">Convenções</h2>
      <dl className="convencoes">
        <div>
          <dt>
            <span className="amostra amostra-termo">Sublinhado fino e contínuo</span>
          </dt>
          <dd>Um termo do texto que tem verbete no Glossário; toque ou clique para abrir o verbete.</dd>
        </div>
        <div>
          <dt>
            <span className="amostra amostra-ancora">Sublinhado pontilhado</span>
          </dt>
          <dd>Uma hipótese ancorada naquele trecho do texto; toque ou clique para abrir a hipótese.</dd>
        </div>
        <div>
          <dt>
            <span className="amostra amostra-termo">Citações e números</span>
          </dt>
          <dd>As citações de obras e os números de outros objetos, quando levam à Bibliografia ou ao objeto, têm o mesmo sublinhado fino e contínuo dos termos.</dd>
        </div>
        <div>
          <dt className="convencoes-sinais">
            <SinalDeCerteza certeza="probable" /> <SinalDeCerteza certeza="possible" /> <SinalDeCerteza certeza="questioned" />
          </dt>
          <dd>
            A dúvida da fonte sobre uma hipótese: ≈ provável, ? possível, ≠ questionada pela fonte (fica à parte e fora das contagens). Sem sinal, a fonte afirma.
          </dd>
        </div>
        <div>
          <dt>Imagem invertida</dt>
          <dd>Os desenhos de traço aparecem invertidos, claros sobre o fundo preto. Toque ou clique na imagem para ver o original; toque de novo para voltar.</dd>
        </div>
        <div>
          <dt>Número do objeto</dt>
          <dd>
            O número principal é o do banco (por exemplo <span className="codigo">CA00001</span>). A referência do livro, como <span className="codigo">IPIAO I: 60</span>, aparece só como origem.
          </dd>
        </div>
        <div>
          <dt>Rótulos das leituras</dt>
          <dd>
            O rótulo de cada leitura diz de onde ela vem. <span className="codigo">IPIAO</span>: Schroer e Keel, <i lang="de">Die Ikonographie Palästinas/Israels und der Alte Orient</i>. <span className="codigo">GGG</span>: Keel e Uehlinger,{' '}
            <i lang="de">Göttinnen, Götter und Gottessymbole</i>. <span className="codigo">SKC</span>: as suas próprias notas e leituras (as iniciais de quem usa o app).
          </dd>
        </div>
        <div>
          <dt>Pontos muito juntos no mapa</dt>
          <dd>No mapa dos sítios, pontos quase no mesmo lugar só se separam com mais zoom ou pelo teclado (Tab e as setas). O minimapa se atualiza quando você solta o mapa.</dd>
        </div>
      </dl>
    </section>
  )
}

/**
 * Atalhos e convenções (`?`, ou "Atalhos e convenções" no Menu): a lista dos atalhos de teclado por
 * contexto, gerada do catálogo declarado em atalhos.ts (a mesma fonte do registro), e o que significam
 * as marcas da tela. No celular é uma página inteira com Voltar; no computador, uma página centrada
 * com Fechar. Esc volta à tela de antes.
 */
export function Atalhos() {
  const computador = useBreakpoint() === 'computador'
  const voltar = useIrParaTras('#/')
  useAtalhos({ Escape: voltar }, 'global')
  return (
    <div className="pagina-consulta">
      <TopoDoCelular voltar={{ href: '#/' }} busca={false} />
      <main className="pagina-consulta-corpo atalhos-corpo">
        <header className="atalhos-cabeca">
          <h1>{computador ? 'Atalhos e convenções' : 'Legenda'}</h1>
          {computador && <IconButton icon="fechar" label="Fechar a lista de atalhos" shortcut="Escape" shortcutLabel="Esc" tipPosition="start" onClick={voltar} />}
        </header>
        <LegendaDosIcones />
        {!computador && <Convencoes />}
        {computador && (
          <>
            <p className="pagina-consulta-apoio">
              As teclas não valem dentro de campos de texto, nem com Ctrl, ⌘ ou Alt (essas ficam com o navegador). A exceção é Ctrl+S (⌘S no Mac): salva e sincroniza em qualquer lugar.
            </p>
            {CONTEXTOS.map((c) => (
              <section key={c} className="atalhos-secao" aria-labelledby={`atalhos-${c}`}>
                <h2 id={`atalhos-${c}`}>{ROTULO_DO_CONTEXTO[c]}</h2>
                <ul className="atalhos-lista">
                  {declaracoesDoContexto(c).map((d) => (
                    <li key={d.teclas.join('|')}>
                      <Teclas d={d} />
                      <span className="atalho-acao">{d.descricao}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <Convencoes />
          </>
        )}
      </main>
    </div>
  )
}
