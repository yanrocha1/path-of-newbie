import type { McpServerConfig } from '@anthropic-ai/claude-agent-sdk'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import { APP_TOOL_DEFINITIONS } from '../app-tool-list'
import { pcTool } from '../../../shared/poe2/pc-tools'
import { runAppTool } from '../app-tools'
import { PC_TOOL_DEFINITIONS } from '../pc-tools/pc-tool-list'
import { hasPcTools, runPcTool } from '../pc-tools/pc-tools'

type JsonRpcReply = { jsonrpc: '2.0'; id: string | number } & (
  | { result: unknown }
  | { error: { code: number; message: string } }
)

/** The whole MCP server: it names itself, lists the app's tools and runs them. Null: nothing to say. */
export async function answerMcpMessage(
  message: unknown,
  sessionId: string
): Promise<JsonRpcReply | null> {
  const { id, method, params } = (message ?? {}) as {
    id?: unknown
    method?: unknown
    params?: { name?: unknown; arguments?: unknown; protocolVersion?: unknown }
  }
  if ((typeof id !== 'string' && typeof id !== 'number') || typeof method !== 'string') {
    return null
  }
  const reply = (result: unknown): JsonRpcReply => ({ jsonrpc: '2.0', id, result })
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion:
          typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: GAME_FILES_SERVER, version: '1.0.0' }
      })
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({
        tools: [
          ...APP_TOOL_DEFINITIONS.map((tool) => ({
            ...tool,
            annotations: { readOnlyHint: true, openWorldHint: false }
          })),
          ...(hasPcTools(sessionId) ? PC_TOOL_DEFINITIONS : [])
        ]
      })
    case 'tools/call': {
      const name = String(params?.name)
      const run = pcTool(name) === null ? runAppTool : runPcTool
      const answer = await run(name, params?.arguments, sessionId)
      return reply({ content: [{ type: 'text', text: answer.text }], isError: !answer.ok })
    }
    default:
      return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } }
  }
}

type SdkServer = Extract<McpServerConfig, { type: 'sdk' }>
type Transport = Parameters<SdkServer['instance']['connect']>[0]

/** Claude's own SDK carries the messages inside this process: no address, no port. */
export function claudeGameFilesServer(sessionId: string): SdkServer {
  const instance = {
    connect: async (transport: Transport): Promise<void> => {
      transport.onmessage = (message) => {
        void answerMcpMessage(message, sessionId).then(async (reply) => {
          if (reply) {
            await transport.send(reply as Parameters<Transport['send']>[0])
          }
        })
      }
      await transport.start()
    },
    close: async (): Promise<void> => {}
  }
  return {
    type: 'sdk',
    name: GAME_FILES_SERVER,
    // The SDK only connects and closes it.
    instance: instance as unknown as SdkServer['instance']
  }
}
