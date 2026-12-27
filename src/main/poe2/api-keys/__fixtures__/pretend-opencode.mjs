// A stand-in for `opencode acp` 2.x on a paid key. The frames are as in src/main/acp/fixtures/
// opencode-v2-*.jsonl. Like 2.6.7 on Windows, it leaves a service running, noted in its state folder,
// and whoever opens with the same folder goes on with that service's key and settings.
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'

if (process.argv.includes('--version')) {
  process.stdout.write('2.6.7\n')
  process.exit(0)
}

const here = path.dirname(process.argv[1])
const noted = path.join(
  process.env.XDG_STATE_HOME ?? path.join(homedir(), '.local', 'state'),
  'opencode',
  'service.json'
)
if (process.argv.includes('--service')) {
  const service = createServer((_request, response) => response.end(JSON.stringify(process.env)))
  await new Promise((resolve) => service.listen(0, '127.0.0.1', resolve))
  mkdirSync(path.dirname(noted), { recursive: true })
  writeFileSync(noted, JSON.stringify({ pid: process.pid, port: service.address().port }))
  await new Promise(() => {})
}
const fromService = async () => {
  const { port } = JSON.parse(readFileSync(noted, 'utf8'))
  return (await fetch(`http://127.0.0.1:${port}`)).json()
}
const serviceEnv = async () => {
  const running = await fromService().catch(() => null)
  if (running) {
    return running
  }
  spawn(process.execPath, [process.argv[1], '--service'], {
    detached: true,
    stdio: 'ignore',
    env: process.env
  }).unref()
  for (;;) {
    await wait(20)
    const started = await fromService().catch(() => null)
    if (started) {
      return started
    }
  }
}

/** The company's address and where its stand-in listens; only this file knows of it. */
const { official, local } = JSON.parse(readFileSync(path.join(here, 'provider.json'), 'utf8'))
appendFileSync(
  path.join(here, 'seen.jsonl'),
  `${JSON.stringify({ argv: process.argv, env: process.env })}\n`
)

const env = await serviceEnv()
const config = JSON.parse(env.OPENCODE_CONFIG_CONTENT)
const [provider] = config.enabled_providers
const { apiKey, baseURL } = config.providers[provider].settings
const key = apiKey.replace(/^\{env:(\w+)\}$/, (_all, name) => env[name] ?? '')
if (baseURL !== official[provider]) {
  throw new Error('not the official address')
}

const send = (frame) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...frame })}\n`)
const sessionId = 'ses_pretend'
const update = (fields) => send({ method: 'session/update', params: { sessionId, update: fields } })
let door
let turn = 0

const callTool = async (name, args) => {
  const response = await fetch(door.url, {
    method: 'POST',
    headers: Object.fromEntries(door.headers.map((header) => [header.name, header.value])),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args }
    })
  })
  return (await response.json()).result.content[0].text
}

async function prompt(id, words) {
  turn += 1
  const messages = [{ role: 'user', content: words }]
  for (;;) {
    const response = await fetch(`${local}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: config.model.slice(provider.length + 1), messages })
    })
    const body = await response.json()
    if (!response.ok) {
      const errorName =
        response.status === 429
          ? 'provider.rate-limit'
          : response.status === 402
            ? 'provider.quota'
            : 'provider.error'
      send({
        id,
        error: {
          code: -32603,
          message: body.error.message,
          data: { service: 'session', errorName, status: response.status }
        }
      })
      return
    }
    const { message } = body.choices[0]
    const call = message.tool_calls?.[0]
    if (!call) {
      update({
        sessionUpdate: 'agent_message_chunk',
        messageId: `msg_${turn}`,
        content: { type: 'text', text: message.content }
      })
      update({
        sessionUpdate: 'usage_update',
        used: body.usage.total_tokens,
        size: 128_000,
        cost: { amount: 0.0021, currency: 'USD' }
      })
      send({ id, result: { stopReason: 'end_turn' } })
      return
    }
    const { name, arguments: args } = call.function
    messages.push(message, {
      role: 'tool',
      tool_call_id: call.id,
      content: await callTool(name, JSON.parse(args))
    })
  }
}

createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line)
  if (method === 'initialize') {
    send({
      id,
      result: {
        protocolVersion: 1,
        agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } },
        agentInfo: { name: 'OpenCode', version: '2.6.7' }
      }
    })
  } else if (method === 'session/new') {
    door = params.mcpServers.find((server) => server.type === 'http')
    send({ id, result: { sessionId } })
  } else if (method === 'session/prompt') {
    void prompt(id, params.prompt.map((part) => part.text ?? '').join('\n'))
  } else if (id !== undefined && method) {
    send({ id, result: {} })
  }
})
