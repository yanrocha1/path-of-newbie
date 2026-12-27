// The terms of use reach the person: in the installed folder, in the installer's page and in our own files.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { afterAll, describe, expect, it } from 'vitest'
import { electronViteConfig } from '../../../electron.vite.config'
import {
  LICENSE_NOTICE,
  createLicenseNotice,
  OUR_PUBLIC_SCRIPTS
} from '../../build-plugins/license-notice'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '../../..')
const config = require('../../electron-builder.config.cjs')
const terms = readFileSync(join(root, 'resources/poe2/TERMOS-DE-USO.txt'))
const scratch = mkdtempSync(join(tmpdir(), 'poe2-terms-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

describe('the file', () => {
  it('goes beside the executable and into resources/licenses, byte for byte', async () => {
    const { copyFiles, getFileMatchers } = require('app-builder-lib/out/fileMatcher')
    const put = (name, folder) =>
      copyFiles(
        getFileMatchers(config, name, folder, {
          defaultSrc: root,
          macroExpander: (text) => text,
          customBuildOptions: {
            [name]: config.win[name].filter(({ to }) => to?.endsWith('TERMOS-DE-USO.txt'))
          },
          globalOutDir: join(root, 'dist')
        })
      )
    await put('extraFiles', scratch)
    await put('extraResources', join(scratch, 'resources'))
    for (const place of ['TERMOS-DE-USO.txt', 'resources/licenses/TERMOS-DE-USO.txt']) {
      expect(readFileSync(join(scratch, place)).equals(terms), place).toBe(true)
    }
  })

  it('is one NSIS reads with its accents: UTF-8 with BOM, and Windows line ends', () => {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(terms)
    expect(text.startsWith('\uFEFFTERMOS DE USO')).toBe(true)
    expect(text).toContain('licença MIT')
    expect(text).not.toMatch(/engenharia reversa|reverse engineer|código fechado|closed source/i)
    expect(text).toContain('Você')
    expect(text).toContain('TERMS OF USE')
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  })
})

describe("the installer's page", () => {
  it('shows our file, and the template leaves the page out of an update', async () => {
    const { computeLicensePage } = require('app-builder-lib/out/targets/nsis/nsisLicense')
    const { NsisScriptGenerator } = require('app-builder-lib/out/targets/nsis/nsisScriptGenerator')
    const { PlatformPackager } = require('app-builder-lib/out/platformPackager')
    const script = new NsisScriptGenerator()
    const packager = {
      info: { buildResourcesDir: join(root, config.directories.buildResources) },
      projectDir: root,
      resourceList: Promise.resolve([]),
      getResource: PlatformPackager.prototype.getResource
    }
    await computeLicensePage(packager, config.nsis, script, ['en_US', 'pt_BR'])
    const file = join(root, 'resources/poe2/TERMOS-DE-USO.txt')
    expect(script.build()).toContain(`!insertmacro MUI_PAGE_LICENSE "${file}"`)

    // One click is the default, and this is its whole list of pages.
    expect(config.nsis.oneClick).toBeUndefined()
    const templates = join(require.resolve('app-builder-lib/package.json'), '../templates/nsis')
    const pages = readFileSync(join(templates, 'oneClick.nsh'), 'utf8')
    expect(pages).toMatch(/!insertmacro skipPageIfUpdated\s+!insertmacro licensePage\s/)
    const common = readFileSync(join(templates, 'common.nsh'), 'utf8')
    expect(common).toMatch(/\$\{if\} \$\{isUpdated\}\s+Abort\s+\$\{endif\}/)
    const opener = readFileSync(join(root, 'src/main/poe2/app-version/installer-opener.ts'), 'utf8')
    expect(opener).toMatch(/INSTALLER_ARGS.*'--updated'/)
  })
})

describe('the notice in our files', () => {
  async function built(entry, output, plugins = [], publicDir = false) {
    const outDir = join(scratch, `built-${Math.random()}`)
    await build({
      configFile: false,
      root,
      logLevel: 'silent',
      publicDir,
      plugins,
      build: {
        outDir,
        minify: 'oxc',
        lib: { entry: join(root, entry), formats: ['cjs'], fileName: () => 'file.js' },
        rollupOptions: { external: ['electron'], output }
      }
    })
    return (name) => readFileSync(join(outDir, name), 'utf8')
  }
  const { main, preload, renderer } = electronViteConfig
  const screens = renderer.plugins.filter((plugin) => plugin?.name === 'poe2-screen-notice')
  const parts = {
    main: [{ postBanner: main.build.rollupOptions.output.postBanner }],
    preload: [preload.build.rollupOptions.output],
    screens: [{}, screens, join(root, 'src/renderer/public')]
  }

  it.each(Object.keys(parts))('opens a minified file of %s', async (part) => {
    const read = await built('src/shared/poe2/hidden-characters.ts', ...parts[part])
    const code = read('file.js')
    expect(code.startsWith(LICENSE_NOTICE)).toBe(true)
    expect(code.length).toBeGreaterThan(LICENSE_NOTICE.length + 50)
  })

  it('opens the plain scripts of the screens, once', async () => {
    const read = await built('src/shared/poe2/hidden-characters.ts', ...parts.screens)
    for (const name of OUR_PUBLIC_SCRIPTS) {
      expect(read(name).split(LICENSE_NOTICE)).toEqual([
        '',
        readFileSync(join(root, 'src/renderer/public', name), 'utf8')
      ])
    }
  })

  it('stays off what is not ours', () => {
    const notice = (fileName, ...moduleIds) => createLicenseNotice({ fileName, moduleIds })
    expect(notice('a.js', 'D:\\app\\src\\main\\poe2\\forget-me.ts')).toBe(LICENSE_NOTICE)
    for (const id of [
      '/app/node_modules/koffi/index.js',
      '/app/node_modules/x/src/main/index.ts',
      '/app/src/main/index.ts',
      '/app/resources/pob-engine/pob/LICENSE.md?raw',
      '/app/src/renderer/src/poe2/game-tip/data/bases.json'
    ]) {
      expect(notice('a.js', id), id).toBe('')
    }
    expect(notice('pob-engine-worker-entry.js', '/app/src/main/poe2/engine/a.ts')).toBe('')
  })
})
