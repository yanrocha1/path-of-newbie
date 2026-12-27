import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cutAiChildEnv } from '@orca/process-host/ai-child-env'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createAcpModelCatalogProbe } from '../../acp/discovery/acp-model-catalog-probe'
import { acpLaunchSpecFor } from '../../acp/launch/acp-launch-registry'

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'poe2-opencode-lista-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

/** The environment the program is opened with only to list its models. */
async function listingEnv(version: string): Promise<Record<string, string>> {
  const conversation = join(root, 'conversa')
  const executable = join(root, process.platform === 'win32' ? 'opencode.cmd' : 'opencode')
  await mkdir(conversation)
  await writeFile(executable, '', { mode: 0o755 })
  const registered = acpLaunchSpecFor('opencode')!
  let seen: Record<string, string> | undefined
  const stop = (launch: { env?: Record<string, string> }): never => {
    seen = launch.env
    throw new Error('seen')
  }
  const probe = createAcpModelCatalogProbe(
    {
      ...registered,
      account: { ...registered.account, environment: (_home, env) => ({ ...env }) }
    },
    {
      dataDirectory: join(root, 'dados'),
      homePath: root,
      resolveEnvironment: async () => ({ PATH: root }),
      resolveCommand: () => executable,
      probeVersion: async () => ({ version }),
      runListing: async (launch) => stop(launch),
      connectSession: (launch) => stop(launch)
    }
  )
  const resolved = await probe.resolve?.(
    { kind: 'opencode', locator: { kind: 'unmanaged' } },
    conversation
  )
  await expect(resolved?.run()).rejects.toThrow('seen')
  return cutAiChildEnv('opencode', seen ?? {})
}

// The 2.x program ran the person's `.opencode/plugin` files while it only listed its models.
it.each(['1.19.6', '2.6.7'])('lists the models of OpenCode %s with its doors shut', async (v) => {
  expect(await listingEnv(v)).toMatchObject({
    OPENCODE_PURE: '1',
    OPENCODE_DISABLE_PROJECT_CONFIG: '1',
    OPENCODE_DISABLE_CLAUDE_CODE: '1',
    OPENCODE_DISABLE_EXTERNAL_SKILLS: '1'
  })
})
