/**
 * Os livros novos e a versão nova do app, sem ter de fechar o app (01/01/2027: no iPhone, o app fica aberto por trás e nenhum dos dois
 * avisos vinha). Ao voltar à tela, procura os dois; e quando os livros do Dropbox pedem um app mais novo, procura a versão do app.
 */
import { assinarNovidade, novidadeAtual, procurarAoVoltar } from '../pacote/novidade'
import { procurarVersaoNova } from './atualizacao'

export function vigiarVersoes(): () => void {
  let antes: string | undefined
  const parar = assinarNovidade(() => {
    const agora = novidadeAtual()?.tipo
    if (agora === 'incompativel' && antes !== agora) void procurarVersaoNova()
    antes = agora
  })
  const aoVoltar = () => {
    if (document.visibilityState !== 'visible') return
    void procurarVersaoNova()
    void procurarAoVoltar()
  }
  document.addEventListener('visibilitychange', aoVoltar)
  return () => {
    parar()
    document.removeEventListener('visibilitychange', aoVoltar)
  }
}
