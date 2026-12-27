// poe2: a plain license notice at the top of our own built files. It is added here, never in the sources.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin, Rollup } from 'vite'

export const LICENSE_NOTICE = `/*!
 * Path of Newbie. Copyright (c) 2026 yanrocha1 e gabrielaguiar96. Licença MIT.
 * O texto da licença, os créditos e as licenças de terceiros estão em resources/licenses.
 *
 * Path of Newbie. Copyright (c) 2026 yanrocha1 and gabrielaguiar96. MIT License.
 * The license text, the credits and the third-party licenses are in resources/licenses.
 */
`

/** Programs only: the game's and Path of Building's data also live in our folders. */
const OUR_PROGRAM =
  /\/src\/(?:main|preload|shared|renderer\/src)\/(?:[^?]*\/)?poe2(?:[-/][^?]*)?\.tsx?$/
/** It only drives Path of Building's engine. */
const ENGINE_ENTRY = 'pob-engine-worker-entry.js'
/** Copied as they are from src/renderer/public, so no chunk carries them. */
export const OUR_PUBLIC_SCRIPTS = ['poe2-start-failure.js', 'poe2-start-report.js']

/** Empty where nothing is ours. Main and preload use it as `postBanner`, which lands after minification. */
export function createLicenseNotice(
  chunk: Pick<Rollup.RenderedChunk, 'fileName' | 'moduleIds'>
): string {
  const isOurs =
    chunk.fileName !== ENGINE_ENTRY &&
    chunk.moduleIds.some((id) => OUR_PROGRAM.test(id.replaceAll('\\', '/')))
  return isOurs ? LICENSE_NOTICE : ''
}

/** The screens' files: after Vite's own `generateBundle`, which writes its first line over a banner. */
export function createScreenNoticePlugin(): Plugin {
  return {
    name: 'poe2-screen-notice',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const file of Object.values(bundle)) {
          if (file.type === 'chunk') {
            file.code = createLicenseNotice(file) + file.code
          }
        }
      }
    },
    writeBundle({ dir }) {
      for (const name of OUR_PUBLIC_SCRIPTS) {
        const file = join(dir ?? '', name)
        const code = readFileSync(file, 'utf8')
        if (!code.startsWith(LICENSE_NOTICE)) {
          writeFileSync(file, LICENSE_NOTICE + code)
        }
      }
    }
  }
}
