/**
 * Copies the compiled native parts from an installed Orca of the same version into this copy, so
 * nobody needs C++ build tools. The installed Orca is only read.
 * Usage: node config/scripts/poe2/windows/copiar-nativas.mjs <installed Orca folder>
 */
import fs from 'node:fs'
import path from 'node:path'

const PACKAGES = [
  'node-pty',
  '@orca/windows-notifications',
  '@orca/windows-registry',
  '@orca/windows-security',
  '@vscode/windows-process-tree'
]
const COMPILED = /\.(node|dll|exe)$/i
const projectDir = fs.realpathSync(path.resolve(import.meta.dirname, '../../../..'))
const installedModules = path.join(process.argv[2] ?? '', 'resources', 'node_modules')

function versionOf(packageDir) {
  return JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')).version
}

function copyPackage(name) {
  const from = path.join(installedModules, name)
  const to = fs.realpathSync(path.join(projectDir, 'node_modules', name))
  // A shared store would hand these files to other projects.
  if (
    path.relative(projectDir, to).startsWith('..') ||
    path.isAbsolute(path.relative(projectDir, to))
  ) {
    throw new Error(`${name} fica fora da pasta do projeto: ${to}`)
  }
  if (versionOf(from) !== versionOf(to)) {
    throw new Error(`${name} é ${versionOf(from)} no Orca instalado e ${versionOf(to)} aqui.`)
  }
  const files = fs.readdirSync(from, { recursive: true }).filter((file) => COMPILED.test(file))
  if (files.length === 0) {
    throw new Error(`${name} não tem partes compiladas no Orca instalado.`)
  }
  for (const file of files) {
    const target = path.join(to, file)
    const bytes = fs.readFileSync(path.join(from, file))
    if (fs.existsSync(target) && bytes.equals(fs.readFileSync(target))) {
      continue
    }
    fs.mkdirSync(path.dirname(target), { recursive: true })
    // Replaced, not written over: the old file may be a hard link to the package store.
    fs.rmSync(target, { force: true })
    fs.writeFileSync(target, bytes)
  }
  console.log(`  ${name}: ${files.length} arquivo(s)`)
}

try {
  for (const name of PACKAGES) {
    copyPackage(name)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
