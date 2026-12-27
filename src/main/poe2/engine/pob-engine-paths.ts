import { existsSync } from 'node:fs'
import path from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { Poe2TreeVersion } from '../../../shared/poe2/build'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../worker-threads/worker-thread-entry-path'

export type PobEngineResourcePaths = {
  readonly workerEntryPath: string
  readonly pobRoot: string
  readonly harnessPath: string
  readonly treesDir: string
}

function resolveResourcesBaseDir(): string {
  const packaged = hasAppEnvironment() && getAppEnvironment().isPackaged()
  const resourcesPath =
    'resourcesPath' in process && typeof process.resourcesPath === 'string'
      ? process.resourcesPath
      : undefined
  if (packaged && resourcesPath) {
    return resourcesPath
  }
  const candidates = [
    path.resolve(import.meta.dirname, '..', '..', '..', '..', 'resources'),
    path.resolve(import.meta.dirname, '..', '..', 'resources'),
    path.resolve(process.cwd(), 'resources')
  ]
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'pob-engine')) || existsSync(path.join(dir, 'poe2-trees'))) {
      return dir
    }
  }
  return candidates[0]!
}

/** Resolves worker entry, trimmed PoB runtime, harness, and compact tree data for dev and packaged runs. */
export function getPobEngineResourcePaths(): PobEngineResourcePaths {
  const baseDir = resolveResourcesBaseDir()
  const workerEntryPath = resolveWorkerThreadEntryPath(
    currentWorkerEntryLayout(import.meta.dirname),
    'pob-engine-worker-entry.js'
  )
  return {
    workerEntryPath,
    pobRoot: path.join(baseDir, 'pob-engine', 'pob'),
    harnessPath: path.join(baseDir, 'pob-engine', 'pob-engine-harness.lua'),
    treesDir: path.join(baseDir, 'poe2-trees')
  }
}

export function getCompactTreeJsonPath(version: Poe2TreeVersion, treesDir?: string): string {
  const dir = treesDir ?? getPobEngineResourcePaths().treesDir
  return path.join(dir, `${version}.json`)
}

export function isPobEngineBundled(
  paths: PobEngineResourcePaths = getPobEngineResourcePaths(),
  platform: NodeJS.Platform = process.platform
): boolean {
  return (
    // The bundled Lua runtime is Windows DLLs; elsewhere the engine is off instead of failing to open.
    platform === 'win32' &&
    existsSync(path.join(paths.pobRoot, 'runtime', 'lua51.dll')) &&
    existsSync(path.join(paths.pobRoot, 'src', 'Launch.lua')) &&
    existsSync(paths.harnessPath)
  )
}
