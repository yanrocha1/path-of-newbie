import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import type { McpServer } from '../../acp/generated/acp-protocol.generated'
import { answerMcpMessage } from './mcp-answers'

/** A whole page of `documents` fits, also with every letter escaped. */
const MAX_BODY = 1024 * 1024

export type OpenCodeDoor = {
  server: {
    type: 'http'
    name: string
    url: string
    headers: { name: string; value: string }[]
  }
  close: () => void
}

/** OpenCode only takes tools from an address, so it gets one of its own while it runs: this PC
 *  only, a random port, and a password made for that run and never written to disk. */
export async function openOpenCodeDoor(sessionId: string): Promise<OpenCodeDoor> {
  const password = Buffer.from(`Bearer ${randomBytes(32).toString('hex')}`)
  let host = ''

  const mayEnter = (request: IncomingMessage): boolean => {
    const given = Buffer.from(request.headers.authorization ?? '')
    return (
      given.length === password.length &&
      timingSafeEqual(given, password) &&
      request.headers.host === host &&
      // A web page always says where it comes from; OpenCode never does.
      request.headers.origin === undefined
    )
  }

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    if (!mayEnter(request)) {
      response.writeHead(403).end()
      return
    }
    if (request.method !== 'POST' || request.url !== '/') {
      response.writeHead(405).end()
      return
    }
    const parts: Buffer[] = []
    let size = 0
    for await (const part of request as AsyncIterable<Buffer>) {
      size += part.length
      if (size <= MAX_BODY) {
        parts.push(part)
      }
    }
    // Only now: closed in the middle, whoever sends it would wait for an answer forever.
    if (size > MAX_BODY) {
      response.writeHead(413).end()
      return
    }
    const reply = await answerMcpMessage(JSON.parse(Buffer.concat(parts).toString()), sessionId)
    if (reply) {
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply))
    } else {
      response.writeHead(202).end()
    }
  }

  const http = createServer((request, response) => {
    answer(request, response).catch(() => {
      if (!response.headersSent) {
        response.writeHead(400)
      }
      response.end()
    })
  })
  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(0, '127.0.0.1', resolve)
  })
  http.unref()
  host = `127.0.0.1:${(http.address() as AddressInfo).port}`
  return {
    server: {
      type: 'http',
      name: GAME_FILES_SERVER,
      url: `http://${host}/`,
      headers: [{ name: 'Authorization', value: password.toString() }]
    },
    close: () => {
      http.close()
      http.closeAllConnections()
    }
  }
}

/** One launch's fields with the door open, closed when the program ends. Every launch that gets here
 *  is a game helper (`assertPoe2GameHelperMode`). */
export async function withOpenCodeDoor<T extends { release?: () => Promise<void> | void }>(
  sessionId: string,
  fields: T,
  mcpServers: readonly McpServer[]
): Promise<T & { release: () => Promise<void>; mcpServers: McpServer[] }> {
  const door = await openOpenCodeDoor(sessionId)
  return {
    ...fields,
    release: async () => {
      door.close()
      await fields.release?.()
    },
    mcpServers: [...mcpServers, door.server]
  }
}
