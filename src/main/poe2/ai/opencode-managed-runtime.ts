// poe2: official OpenCode managed runtime fetched directly from github.com/anomalyco/opencode
// with SHA256SUMS + GitHub asset digest verification (never via third-party ACP registry).

import { copyFile, link } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  compareAppVersions,
  parseCliVersion
} from '../../../shared/app-lifecycle/identity/app-version'
import {
  agentCliMinimumVersion,
  type AgentCliMinimumVersionPolicy
} from '../../agent-launch/preflight/agent-cli-minimum-version'
import { githubLatestReleaseAsset } from '../../node-runtime/github-latest-release'
import { isMuslHost } from '../../node-runtime/linux-libc-probe'
import { followLatestRelease } from '../../node-runtime/managed-runtime-latest-release'
import type { ManagedAgentCli, ManagedRuntimePin } from '../../node-runtime/managed-runtime-release'
import { requireRuntimeAnswersVersion } from '../../node-runtime/managed-runtime-version-check'
import { parseOpenCodeMajorVersion } from './opencode'

export const OPENCODE_GITHUB_REPO = 'anomalyco/opencode'
export const OPENCODE_CHECKSUMS_ASSET = 'SHA256SUMS'

export type OpenCodeAssetTarget = {
  readonly asset: string
  readonly format: 'zip' | 'tar.gz'
}

/** Maps this host to the official asset name published in github.com/anomalyco/opencode releases. */
export function openCodeManagedAsset(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
  musl: boolean = isMuslHost()
): OpenCodeAssetTarget | null {
  if (arch !== 'x64' && arch !== 'arm64') {
    return null
  }
  if (platform === 'win32') {
    return { asset: `opencode-windows-${arch}.zip`, format: 'zip' }
  }
  if (platform === 'darwin') {
    return { asset: `opencode-darwin-${arch}.zip`, format: 'zip' }
  }
  if (platform === 'linux') {
    return { asset: `opencode-linux-${arch}${musl ? '-musl' : ''}.tar.gz`, format: 'tar.gz' }
  }
  return null
}

function openCodeBinaryName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? 'opencode.exe' : 'opencode'
}

function answersVersion(answered: string, version: string): boolean {
  const parsed = parseCliVersion(answered)
  return parsed === version || parsed?.startsWith(`${version}-`) === true
}

export function openCodeGitHubManagedRuntime(options: {
  readonly label: string
  readonly agent: 'opencode' | 'opencode2'
  readonly minimumVersions: AgentCliMinimumVersionPolicy
  readonly alias?: (platform: NodeJS.Platform) => string
}): ManagedAgentCli {
  const executable = (folder: string): string => join(folder, openCodeBinaryName())

  const fetchLatestPin = async (signal?: AbortSignal): Promise<ManagedRuntimePin | null> => {
    const target = openCodeManagedAsset()
    if (!target) {
      return null
    }
    const release = await githubLatestReleaseAsset({
      label: options.label,
      repo: OPENCODE_GITHUB_REPO,
      version: (tag) => tag.match(/^v(\d+\.\d+\.\d+)$/)?.[1] ?? null,
      asset: target.asset,
      checksums: OPENCODE_CHECKSUMS_ASSET,
      signal
    })
    if (!release) {
      return null
    }
    // Fail closed if OpenCode ships a future major version whose safety config format is unknown.
    if (parseOpenCodeMajorVersion(release.version) === null) {
      return null
    }
    const minimum = agentCliMinimumVersion(release.version, options.minimumVersions)
    if (minimum !== null && compareAppVersions(release.version, minimum) < 0) {
      return null
    }
    return {
      version: release.version,
      url: release.url,
      archiveSha256: release.sha256,
      archiveBytes: release.bytes,
      format: target.format,
      executables: [openCodeBinaryName()]
    }
  }

  return {
    runtime: {
      label: options.label,
      // Both names are one program, so whoever has it for the free AI does not download it again.
      root: (dataDirectory) => join(dataDirectory, 'agent-runtimes', 'opencode'),
      ...followLatestRelease(fetchLatestPin),
      validate: (folder, pin, signal) =>
        requireRuntimeAnswersVersion(
          executable(folder),
          options.label,
          pin.version,
          (answered) => answersVersion(answered, pin.version),
          signal
        ),
      ...(options.alias && {
        prepare: async (folder: string) => {
          const command = executable(folder)
          const named = join(dirname(command), options.alias!(process.platform))
          await link(command, named).catch(() => copyFile(command, named))
        }
      })
    },
    available: () => openCodeManagedAsset() !== null,
    executable
  }
}
