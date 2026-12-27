// Faz o papel do OpenCode 2 no roteiro: não fala com IA nenhuma. A cada pergunta, lê ordens.json (uma
// lista de { tool, args }) ao lado dele, pede cada uma pela porta que o app deu à conversa e guarda as
// respostas em respostas.json. A chave que recebe nunca é escrita, só se ela veio.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { CHAVE_FALSA, MODELO } from './combinados.mjs'

const pasta = process.env.POE2_ROTEIRO_IA ?? join(import.meta.dirname, 'ias')
if (process.argv.includes('--version')) {
  console.log('2.6.7')
  process.exit(0)
}
const guardar = (nome, dados) => {
  writeFileSync(join(pasta, `${nome}.parte`), JSON.stringify(dados))
  renameSync(join(pasta, `${nome}.parte`), join(pasta, nome))
}

const dizer = (quadro) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...quadro })}\n`)
const sessionId = `ses_roteiro_${process.pid}`
const configOptions = [
  {
    id: 'model',
    name: 'Model',
    category: 'model',
    type: 'select',
    currentValue: MODELO,
    options: [{ value: MODELO, name: 'DeepSeek/DeepSeek V4 Pro' }]
  }
]
let porta
let vez = 0

async function pedir(tool, args) {
  const resposta = await fetch(porta.url, {
    method: 'POST',
    headers: Object.fromEntries(porta.headers.map(({ name, value }) => [name, value])),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: tool, arguments: args }
    })
  })
  const { result, error } = await resposta.json()
  return error
    ? { texto: error.message, recusou: true }
    : { texto: result.content[0].text, recusou: result.isError === true }
}

const contar = (update) => dizer({ method: 'session/update', params: { sessionId, update } })

/** O app só mostra o cartão do que mudou quando a IA conta que usou a ferramenta. */
async function usar(tool, args) {
  const toolCallId = `call_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const name = `game_files_${tool}`
  contar({
    sessionUpdate: 'tool_call',
    toolCallId,
    name,
    title: name,
    kind: 'other',
    status: 'pending',
    rawInput: args
  })
  let resposta = await pedir(tool, args)
  // Com um cartão na tela, a porta devolve um número e a IA volta a perguntar por ele.
  for (;;) {
    const espera = /Call pc_wait with id "(\w+)"/.exec(resposta.texto)?.[1]
    if (!espera) {
      break
    }
    resposta = await pedir('pc_wait', { id: espera })
  }
  contar({
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: resposta.recusou ? 'failed' : 'completed',
    content: [{ type: 'content', content: { type: 'text', text: resposta.texto } }],
    rawOutput: { output: resposta.texto }
  })
  return resposta
}

async function responder(id) {
  vez += 1
  const ordens = join(pasta, 'ordens.json')
  const lista = existsSync(ordens) ? JSON.parse(readFileSync(ordens, 'utf8')) : []
  const respostas = []
  for (const { tool, args } of lista) {
    respostas.push({
      tool,
      ...(await usar(tool, args).catch((erro) => ({ texto: String(erro), recusou: true })))
    })
  }
  guardar('respostas.json', {
    chaveNoAmbiente: Object.keys(process.env).filter((nome) => process.env[nome] === CHAVE_FALSA),
    chaveNosArgumentos: process.argv.some((parte) => parte.includes(CHAVE_FALSA)),
    respostas
  })
  contar({
    sessionUpdate: 'agent_message_chunk',
    messageId: `msg_${vez}`,
    content: { type: 'text', text: `Resposta de mentira número ${vez}.` }
  })
  dizer({ id, result: { stopReason: 'end_turn' } })
}

const entradas = {
  initialize: () => ({
    protocolVersion: 1,
    agentCapabilities: {
      loadSession: true,
      mcpCapabilities: { http: true },
      sessionCapabilities: { delete: {} }
    },
    agentInfo: { name: 'OpenCode', version: '2.6.7' }
  }),
  'session/new': ({ mcpServers }) => {
    porta = mcpServers.find(({ type }) => type === 'http')
    return { sessionId, configOptions }
  },
  'session/load': ({ mcpServers }) => {
    porta = mcpServers.find(({ type }) => type === 'http')
    return { configOptions }
  },
  'session/set_config_option': () => ({ configOptions })
}
createInterface({ input: process.stdin }).on('line', (linha) => {
  const { id, method, params } = JSON.parse(linha)
  if (method === 'session/prompt') {
    void responder(id)
  } else if (id !== undefined && method) {
    dizer({ id, result: entradas[method]?.(params) ?? {} })
  }
})
