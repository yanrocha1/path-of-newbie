// O fim de cada rodada: depois da espera do environment, chama a próxima. Antes confere as duas coisas que o
// GitHub não garante: que a espera aconteceu mesmo, e que nenhuma rodada mais nova já continua a corrente.
import { pathToFileURL } from 'node:url'
import { abrir } from './ramo.mjs'

const ROTINA = 'actions/workflows/precos.yml'
const COLETA = 'precos'
/** Um environment que não existe é criado pelo GitHub sem espera nenhuma, e a corrente giraria sem parar. */
export const MENOR_DESCANSO = 25 * 60_000

/** `chamou`, ou `mais nova` se outra rodada já segue. Sem a espera é erro, e a corrente para. */
export async function continuar({ rodada, tentativa, numero, agora = Date.now, ...acesso }) {
  const pedir = abrir(acesso)
  const ler = async (caminho) => (await pedir('GET', caminho)).json()
  const { jobs } = await ler(`actions/runs/${rodada}/attempts/${tentativa}/jobs?per_page=100`)
  const fim = Date.parse(jobs.find(({ name }) => name === COLETA)?.completed_at)
  if (!(agora() - fim >= MENOR_DESCANSO)) {
    throw new Error(
      'a espera de 30 minutos não aconteceu: confira o environment "espera-dos-precos" no LEIA-ME'
    )
  }
  const { workflow_runs: rodadas } = await ler(`${ROTINA}/runs?branch=main&per_page=30`)
  if (rodadas.some((uma) => uma.run_number > numero && uma.status !== 'completed')) {
    return 'mais nova'
  }
  await pedir('POST', `${ROTINA}/dispatches`, {
    corpo: { ref: 'main', inputs: { corrente: 'true' } }
  })
  return 'chamou'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const fez = await continuar({
      repositorio: process.env.GITHUB_REPOSITORY,
      token: process.env.GITHUB_TOKEN,
      rodada: process.env.GITHUB_RUN_ID,
      tentativa: process.env.GITHUB_RUN_ATTEMPT,
      numero: Number(process.env.GITHUB_RUN_NUMBER)
    })
    console.log(
      fez === 'chamou' ? 'Próxima rodada chamada.' : 'Uma rodada mais nova já continua a corrente.'
    )
  } catch (erro) {
    console.error(`A corrente parou aqui: ${erro.message}`)
    process.exitCode = 1
  }
}
