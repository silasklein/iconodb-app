export const rotaDoTrecho = (sigla: string, id: string) => `/ler/${encodeURIComponent(sigla)}/trecho/${encodeURIComponent(id)}`
export const rotaDaEntrada = (sigla: string, chave: string) => `/ler/${encodeURIComponent(sigla)}/entrada/${encodeURIComponent(chave)}`
