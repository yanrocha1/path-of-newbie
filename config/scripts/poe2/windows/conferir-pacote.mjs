#!/usr/bin/env node
// Confere a identidade do instalador do Path of Newbie. Não monta nem instala nada.
//   node conferir-pacote.mjs            só a configuração (leve, antes de montar)
//   node conferir-pacote.mjs dist       também o que ficou dentro do pacote montado
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '../../../..')
const identity = JSON.parse(readFileSync(join(root, 'src/shared/poe2/app-identity.json'), 'utf8'))
const problems = []
const check = (ok, text) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${text}`)
  if (!ok) {
    problems.push(text)
  }
}
const read = (path) => readFileSync(join(root, path), 'utf8')
const TERMS = 'resources/poe2/TERMOS-DE-USO.txt'
const NOTICE = '/*!\n * Path of Newbie. Copyright (c) 2026'

async function checkConfig() {
  // As ferramentas de assinatura e publicação do Orca não podem estar ligadas aqui.
  const config = require(join(root, 'config/electron-builder.config.cjs'))
  const { AppInfo } = require('app-builder-lib/out/appInfo')
  const { getWindowsInstallationDirName } = require('app-builder-lib/out/targets/targetUtil')
  const metadata = { ...JSON.parse(read('package.json')), ...config.extraMetadata }
  const info = new AppInfo({ config, metadata }, null)
  const folder = getWindowsInstallationDirName(info, false)

  check(config.appId === identity.appId, `identificador: ${config.appId}`)
  check(info.productName === identity.displayName, `nome: ${info.productName}`)
  check(metadata.productName === identity.displayName, 'nome que decide a pasta de dados')
  check(info.version === identity.version, `versão que a pessoa vê: ${info.version}`)
  check(
    info.shortVersionWindows === `${identity.version.split('.', 2).join('.')}.0.0`,
    `versão nas propriedades do programa: ${info.shortVersionWindows}`
  )
  const orca = JSON.parse(read('package.json')).version
  check(
    orca !== identity.version && metadata.orcaVersion === orca,
    `versão do Orca registrada: ${metadata.orcaVersion}`
  )
  check(folder === identity.slug, `pasta de instalação: %LOCALAPPDATA%\\Programs\\${folder}`)
  check(!/orca/i.test(folder + info.updaterCacheDirName), 'nenhuma pasta com o nome do Orca')
  check(
    config.win.executableName === identity.executableName,
    `programa: ${identity.executableName}.exe`
  )
  check(existsSync(join(root, config.win.icon)), `ícone: ${config.win.icon}`)
  check(config.publish === null, 'sem publicação e sem endereço de atualização')
  const schemes = config.protocols.flatMap((protocol) => protocol.schemes)
  check(schemes.join() === identity.protocolScheme, `links: só ${schemes.join()}://`)
  check(!config.win.fileAssociations && !config.fileAssociations, 'não registra tipos de arquivo')

  const hooks =
    read('config/nsis/orca-installer-hooks.nsh') + read('config/nsis/orca-process-check.nsh')
  const code = hooks.replace(/^\s*;.*$/gm, '')
  check(code.includes(`!define POE2_LOCAL_DIR "${identity.localDataDirName}"`), 'pasta local nossa')
  check(
    !/LOCALAPPDATA\\Orca|orca-terminal-daemon|Orca\.(Markdown|Tabular)|agent-hooks/i.test(code),
    'os passos do instalador não citam nada do Orca instalado'
  )

  check(
    config.nsis.license === join(root, TERMS) && existsSync(config.nsis.license),
    'página de termos no instalador'
  )

  const telemetry = read('src/main/telemetry/client.ts')
  check(/^const TELEMETRY_ENABLED = false$/m.test(telemetry), 'telemetria desligada')
  const updater = read('src/main/updater/lifecycle/main-window-updater.ts')
  check(/isAutoUpdateDisabled = \(\): boolean => true$/m.test(updater), 'atualização desligada')
}

function checkPackage(dist) {
  const app = join(dist, 'win-unpacked')
  const resources = join(app, 'resources')
  const has = (path, text = path) => check(existsSync(join(app, path)), text)
  has(`${identity.executableName}.exe`)
  check(!existsSync(join(app, 'Orca.exe')), 'sem Orca.exe')

  const packed = JSON.parse(
    require('@electron/asar').extractFile(join(resources, 'app.asar'), 'package.json').toString()
  )
  check(packed.name === identity.slug, `nome interno: ${packed.name}`)
  check(packed.productName === identity.displayName, `nome do app: ${packed.productName}`)
  check(packed.version === identity.version, `versão do app: ${packed.version}`)
  check(
    packed.orcaVersion === JSON.parse(read('package.json')).version,
    `versão do Orca dentro do pacote: ${packed.orcaVersion}`
  )
  const stamped = JSON.parse(
    readFileSync(join(resources, 'app.asar.unpacked/out/package.json'), 'utf8')
  )
  check(stamped.version === identity.version, `versão do comando de terminal: ${stamped.version}`)
  check(!existsSync(join(resources, 'app-update.yml')), 'sem app-update.yml')

  // Cada arquivo do motor e das árvores tem de chegar igual ao do projeto.
  for (const folder of ['pob-engine', 'poe2-trees', 'poe2-atlas']) {
    const source = join(root, 'resources', folder)
    const files = readdirSync(source, { recursive: true }).filter((file) =>
      statSync(join(source, file)).isFile()
    )
    const missing = files.filter((file) => {
      const target = join(resources, folder, file)
      return !existsSync(target) || statSync(target).size !== statSync(join(source, file)).size
    })
    check(missing.length === 0, `${folder}: ${files.length} arquivos, ${missing.length} faltando`)
    missing.slice(0, 5).forEach((file) => console.log(`      ${file}`))
  }
  has('resources/pob-engine/pob/LICENSE.md', 'licença do Path of Building')
  has('resources/licenses/LICENSE-Orca.txt', 'licença do Orca')
  has('resources/licenses/CREDITS.md', 'créditos e avisos')
  for (const path of ['TERMOS-DE-USO.txt', 'resources/licenses/TERMOS-DE-USO.txt']) {
    const file = join(app, path)
    check(
      existsSync(file) && readFileSync(file).equals(readFileSync(join(root, TERMS))),
      `termos de uso em ${path}`
    )
  }
  const asar = require('@electron/asar')
  const packedFiles = asar
    .listPackage(join(resources, 'app.asar'))
    .map((file) => file.replaceAll('\\', '/').slice(1))
  const screens = packedFiles.filter((file) =>
    /^out\/renderer\/assets\/index-[^/]+\.js$/.test(file)
  )
  const openings = [
    'out/main/index.js',
    'out/main/main-runtime.js',
    'out/main/poe2-glance-preload.js',
    'out/preload/index.js',
    'out/renderer/poe2-start-failure.js',
    'out/renderer/poe2-start-report.js'
  ]
  const opensWithNotice = (file) =>
    asar.extractFile(join(resources, 'app.asar'), join(file)).toString().startsWith(NOTICE)
  for (const file of openings) {
    check(packedFiles.includes(file) && opensWithNotice(file), `aviso de licença em ${file}`)
  }
  check(screens.some(opensWithNotice), 'aviso de licença no arquivo principal da tela')
  has('LICENSE.electron.txt', 'licença do Electron')
  has('LICENSES.chromium.html', 'licenças do Chromium')
  check(existsSync(join(resources, 'node_modules/koffi')), 'ponte koffi para o motor')

  const setup = join(dist, `${identity.executableName}-Setup.exe`)
  check(existsSync(setup), 'instalador')
  if (existsSync(setup)) {
    const hash = createHash('sha256').update(readFileSync(setup)).digest('hex')
    console.log(`      ${Math.round(statSync(setup).size / 1e6)} MB, SHA-256 ${hash}`)
  }
}

await checkConfig()
if (process.argv[2]) {
  checkPackage(resolve(process.argv[2]))
}
if (problems.length > 0) {
  console.error(`\n${problems.length} problema(s).`)
  process.exit(1)
}
