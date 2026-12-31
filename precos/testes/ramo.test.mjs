import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gravarNoRamo, lerDoRamo } from '../ramo.mjs'

const TOKEN = 'token-inventado'
const API = 'https://api.github.com/repos/alguem/projeto/'
/** Um GitHub de mentira: `responde` diz o que fazer com cada pedido, ou nada para o normal. */
function github(responde = () => undefined) {
  const pedidos = []
  const buscar = async (endereco, opcoes) => {
    const caminho = endereco.replace(API, '')
    const corpo = opcoes.body && JSON.parse(opcoes.body)
    pedidos.push({ endereco, caminho, metodo: opcoes.method, corpo, opcoes })
    const resposta = await responde(caminho, opcoes.method, pedidos.length)
    if (resposta) {
      return resposta
    }
    const sha = caminho === 'git/trees' ? 'arvore' : 'commit'
    return Response.json({ sha, object: { sha: 'commit' } })
  }
  return { pedidos, acesso: { repositorio: 'alguem/projeto', token: TOKEN, buscar, pausa: 0 } }
}
const nada = () => new Response('', { status: 404 })

test('o ramo vira um commit só, sem pai e sem autor, com o arquivo e o LEIA-ME', async () => {
  const { pedidos, acesso } = github()
  await gravarNoRamo({ ...acesso, texto: '{"a":"é"}' })
  const [arvore, commit, , ramo] = pedidos
  assert.deepEqual(
    arvore.corpo.tree.map(({ path }) => path),
    ['unicos.json', 'LEIA-ME.md']
  )
  assert.equal(arvore.corpo.tree[0].content, '{"a":"é"}')
  assert.ok(!('base_tree' in arvore.corpo))
  // Autor ou assinatura aqui tirariam a do robô.
  assert.deepEqual(commit.corpo, { message: 'Preços', tree: 'arvore', parents: [] })
  assert.equal(ramo.metodo, 'PATCH')
  assert.equal(ramo.caminho, 'git/refs/heads/precos-no-ar')
  assert.deepEqual(ramo.corpo, { sha: 'commit', force: true })
  assert.ok(pedidos.every(({ endereco }) => endereco.startsWith(API)))
  assert.ok(pedidos.every(({ opcoes }) => opcoes.redirect === 'error'))
})

test('na primeira vez, cria o ramo', async () => {
  const { pedidos, acesso } = github((caminho) =>
    caminho.startsWith('git/ref/') ? nada() : undefined
  )
  await gravarNoRamo({ ...acesso, texto: '{}' })
  assert.equal(pedidos.at(-1).metodo, 'POST')
  assert.deepEqual(pedidos.at(-1).corpo, { ref: 'refs/heads/precos-no-ar', sha: 'commit' })
})

test('sem ramo não há arquivo, e tropeço do GitHub não passa por isso', async () => {
  assert.equal(await lerDoRamo(github(nada).acesso), null)
  assert.equal(await lerDoRamo(github(() => new Response('texto')).acesso), 'texto')
  const cai = (vezes) =>
    github((_c, _m, vez) => (vez <= vezes ? new Response('', { status: 502 }) : new Response('t')))
  assert.equal(await lerDoRamo(cai(2).acesso), 't')
  const caido = cai(9)
  await assert.rejects(lerDoRamo(caido.acesso), /502/)
  assert.equal(caido.pedidos.length, 3)
})

test('recusa para na hora, sem o token nem a resposta no motivo', async () => {
  const { pedidos, acesso } = github(() => new Response(`não: ${TOKEN}`, { status: 403 }))
  await assert.rejects(gravarNoRamo({ ...acesso, texto: '{}' }), (erro) => {
    assert.match(erro.message, /403/)
    assert.ok(!erro.message.includes(TOKEN))
    return true
  })
  assert.equal(pedidos.length, 1)
  for (const muda of [{ token: '' }, { repositorio: '../user' }]) {
    await assert.rejects(lerDoRamo({ ...acesso, ...muda }))
  }
  assert.equal(pedidos.length, 1)
})

test('a rotina: só aqui, na agenda ou à mão, sem segredo, e o token longe da fonte', () => {
  const ler = (nome) => readFileSync(join(import.meta.dirname, '..', nome), 'utf8')
  const rotina = ler('../.github/workflows/precos.yml').replace(/^\s*#.*$/gm, '')
  const [coleta, proxima] = rotina.split('\n  proxima:')
  assert.match(coleta, /^ {4}if: github\.repository == 'yanrocha1\/path-of-newbie'$/m)
  assert.match(
    proxima,
    /^ {4}if: \$\{\{ !cancelled\(\) && github\.repository == 'yanrocha1\/path-of-newbie' && /m
  )
  const gatilhos = rotina.split('\non:')[1].split('\npermissions:')[0]
  assert.deepEqual(gatilhos.match(/^ {2}\w+/gm), ['  schedule', '  workflow_dispatch'])
  assert.doesNotMatch(rotina, /secrets\.|PRECOS_GIST/)
  assert.match(rotina, /^permissions: \{\}$/m)
  assert.equal(rotina.match(/contents: write/g).length, 1)
  const usados = rotina.match(/uses: .*/g)
  assert.equal(usados.length, 2)
  assert.ok(usados.every((uso) => /actions\/checkout@[0-9a-f]{40}/.test(uso)))
  assert.deepEqual(rotina.match(/run: node .*/g), [
    'run: node ramo.mjs ler',
    'run: node coletar.mjs',
    'run: node ramo.mjs gravar',
    'run: node corrente.mjs'
  ])
  const coletar = rotina.split('- name: Coletar')[1].split('- name:')[0]
  assert.doesNotMatch(coletar, /token/i)
  // Senão a corrente furaria a parada por proibição.
  assert.match(coletar, /PRECOS_A_MAO: .*'workflow_dispatch' && !inputs\.corrente/)
  assert.doesNotMatch(coleta, /actions: write/)
  assert.match(proxima, /name: espera-dos-precos\n {6}deployment: false\n/)
  // Um grupo da rotina inteira prenderia quem roda à mão durante a espera.
  assert.doesNotMatch(rotina, /^concurrency:/m)
  assert.match(coleta, /group: precos\n {6}cancel-in-progress: false/)
  assert.match(proxima, /group: precos-proxima\n {6}cancel-in-progress: true/)
  const minutos = rotina
    .match(/cron: '(\d+),(\d+) \* \* \* \*'/)
    .slice(1)
    .map(Number)
  const { horasEntreColetas } = JSON.parse(ler('config.json'))
  assert.equal(minutos[1] - minutos[0], horasEntreColetas * 60, 'a agenda e o config dizem o mesmo')
  assert.ok(minutos.every((minuto) => minuto >= 10 && minuto <= 50))
})
