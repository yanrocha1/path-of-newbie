import assert from 'node:assert/strict'
import test from 'node:test'
import { continuar } from '../corrente.mjs'

const AGORA = Date.parse('2030-01-01T12:00:00Z')
const MINUTO = 60_000

/** Um GitHub de mentira, com a coleta que terminou há `descanso` minutos e as `rodadas` da rotina. */
function github({ descanso = 30, rodadas = [], status = 204 } = {}) {
  const chamadas = []
  const acabou = descanso === null ? null : new Date(AGORA - descanso * MINUTO).toISOString()
  const buscar = async (endereco, { method, body }) => {
    if (method === 'POST') {
      chamadas.push({ endereco, corpo: JSON.parse(body) })
      return new Response(null, { status })
    }
    return endereco.includes('/jobs')
      ? Response.json({
          jobs: [
            { name: 'proxima', completed_at: null },
            { name: 'precos', completed_at: acabou }
          ]
        })
      : Response.json({ workflow_runs: rodadas })
  }
  const vai = (numero = 7) =>
    continuar({
      repositorio: 'alguem/projeto',
      token: 'token-inventado',
      rodada: '99',
      tentativa: '1',
      numero,
      buscar,
      pausa: 0,
      agora: () => AGORA
    })
  return { chamadas, vai }
}
const rodada = (run_number, status) => ({ run_number, status })

test('depois da espera, chama a próxima, dizendo que não é uma pessoa', async () => {
  const { chamadas, vai } = github({
    rodadas: [rodada(8, 'completed'), rodada(7, 'in_progress'), rodada(6, 'waiting')]
  })
  assert.equal(await vai(), 'chamou')
  assert.deepEqual(chamadas, [
    {
      endereco:
        'https://api.github.com/repos/alguem/projeto/actions/workflows/precos.yml/dispatches',
      corpo: { ref: 'main', inputs: { corrente: 'true' } }
    }
  ])
})

test('sem a espera, não chama: um environment sem ajuste giraria sem parar', async () => {
  for (const descanso of [0, 24, null]) {
    const { chamadas, vai } = github({ descanso })
    await assert.rejects(vai(), /espera de 30 minutos/)
    assert.equal(chamadas.length, 0)
  }
})

test('de várias rodadas ao mesmo tempo, só a mais nova continua', async () => {
  for (const status of ['queued', 'pending', 'waiting', 'in_progress']) {
    const { chamadas, vai } = github({ rodadas: [rodada(9, status), rodada(8, status)] })
    assert.equal(await vai(7), 'mais nova')
    assert.equal(await vai(8), 'mais nova')
    assert.equal(chamadas.length, 0)
    assert.equal(await vai(9), 'chamou')
    assert.equal(chamadas.length, 1)
  }
})

test('se o GitHub recusa, a rodada fica vermelha', async () => {
  await assert.rejects(github({ status: 403 }).vai(), /403/)
})
