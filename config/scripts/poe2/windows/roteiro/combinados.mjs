// O que mais de um pedaço do roteiro precisa saber.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const RAIZ = join(import.meta.dirname, '../../../../..')
const ler = (arquivo) => JSON.parse(readFileSync(join(RAIZ, arquivo), 'utf8'))
export const VERSAO = ler('src/shared/poe2/app-identity.json').version

/** Tem a cara de uma chave e não abre nada: a prova a procura no disco inteiro do app. */
export const CHAVE_FALSA = 'sk-mentira-7Q2xZ9roteiroNaoAbreNada4417'
export const SENHA_DO_CERTIFICADO = 'mentira'

/** Os nomes que o arquivo hosts da máquina manda para o sites-de-mentira.mjs. */
export const SITES = {
  trocas: 'www.pathofexile.com',
  relatos: new URL(ler('src/shared/poe2/report/send-address.json').address).hostname,
  empresa: 'api.deepseek.com'
}
export const MODELO = 'deepseek/deepseek-v4-pro'
