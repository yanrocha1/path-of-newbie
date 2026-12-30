// The only way to the storage: Cloudflare's own program, with the account of whoever signed in to it.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { SENT_REPORT_LIMITS } from '../src/shared/poe2/report/sent-report.ts'

const HERE = import.meta.dirname

function wranglerProgram(): string {
  if (process.env.RELATOS_WRANGLER) {
    return process.env.RELATOS_WRANGLER
  }
  try {
    const manifest = createRequire(import.meta.url).resolve('wrangler/package.json')
    return path.join(path.dirname(manifest), 'bin', 'wrangler.js')
  } catch {
    throw new Error('Falta o programa da Cloudflare. Rode "npm install" dentro da pasta relatos.')
  }
}

export type Listed = { name: string; metadata: unknown }
export type ToWrite = { key: string; value: string; expiration: number; metadata: unknown }

export function createCloud(isLocal: boolean) {
  function ask(...question: string[]): Buffer {
    const { status, stdout, error } = spawnSync(
      process.execPath,
      [
        wranglerProgram(),
        'kv',
        ...question,
        '--binding',
        'RELATOS',
        isLocal ? '--local' : '--remote'
      ],
      {
        cwd: HERE,
        maxBuffer: 2 * SENT_REPORT_LIMITS.bytes,
        stdio: ['inherit', 'pipe', 'inherit'],
        windowsHide: true
      }
    )
    if (error || status !== 0) {
      throw new Error(
        'O programa da Cloudflare não respondeu. Rode "npx wrangler login" e tente de novo.'
      )
    }
    return stdout
  }
  function byFile(content: unknown, ...what: [string, ...string[]]): void {
    const folder = mkdtempSync(path.join(tmpdir(), 'relatos-'))
    try {
      const file = path.join(folder, 'pedido.json')
      writeFileSync(file, JSON.stringify(content))
      const [verb, ...options] = what
      ask('bulk', verb, file, ...options)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }
  return {
    list(prefix: string): Listed[] {
      const listed: unknown = JSON.parse(ask('key', 'list', '--prefix', prefix).toString('utf8'))
      return (Array.isArray(listed) ? listed : []).flatMap((entry: unknown): Listed[] => {
        const { name, metadata } = Object(entry)
        return typeof name === 'string' && name.startsWith(prefix)
          ? [{ name: name.slice(prefix.length), metadata }]
          : []
      })
    },
    get: (key: string): Buffer => ask('key', 'get', key),
    /** By a file: an answer is the owner's own words, and no word of it may turn into an option. */
    write: (entries: readonly ToWrite[]): void => byFile(entries, 'put'),
    erase: (keys: readonly string[]): void => byFile(keys, 'delete', '--force')
  }
}
