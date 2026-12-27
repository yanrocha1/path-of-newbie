import { resolve } from 'node:path'
import type { Rollup } from 'vite'
import { createBootstrapFatalExitBanner } from './bootstrap-fatal-exit-banner'
import { createLicenseNotice } from './license-notice'
import {
  createInheritedOrcaIdentityDropBanner,
  HOST_ENTRY_FILE_NAMES
} from './inherited-orca-identity-banner'
import { createOwnHouseBanner } from './own-house-banner'
import { createLayoutOwnerBanner } from './layout-owner-banner'
import { MAIN_BUILD_ENTRY_POINTS } from './main-build-entry-points'

// postBanner lands after minification and Rolldown shifts index.js.map past it, keeping crash traces on the right line.
export function createMainEntryPostBanner(
  chunk: Pick<Rollup.RenderedChunk, 'fileName' | 'moduleIds'>,
  startupDiagnosticsBanner: (chunkName: string) => string
): string {
  // poe2: a comment, so the identity drop is still the first thing that runs.
  const notice = createLicenseNotice(chunk)
  const identityDrop = HOST_ENTRY_FILE_NAMES.has(chunk.fileName)
    ? createInheritedOrcaIdentityDropBanner()
    : ''
  // poe2: right after the identity drop, which has to stay the first statement.
  const isEntry = Object.hasOwn(MAIN_BUILD_ENTRY_POINTS, chunk.fileName.replace(/\.js$/, ''))
  const ownHouse = isEntry ? createOwnHouseBanner(chunk.fileName === 'index.js') : ''
  if (chunk.fileName !== 'index.js') {
    return notice + identityDrop + ownHouse
  }
  if (!chunk.moduleIds.some((id) => resolve(id) === MAIN_BUILD_ENTRY_POINTS.index)) {
    throw new Error('Main startup must stay in index.js so __dirname resolves app assets')
  }
  // Source guards run after Rollup’s require prelude, too late to handle missing bootstrap dependencies.
  return (
    notice +
    identityDrop +
    ownHouse +
    createLayoutOwnerBanner() +
    createBootstrapFatalExitBanner() +
    startupDiagnosticsBanner(chunk.fileName)
  )
}
