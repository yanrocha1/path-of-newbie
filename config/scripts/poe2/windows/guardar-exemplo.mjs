// Guarda, como exemplo permanente, os dados que uma versao gravou para uma pessoa inventada:
//   node config/scripts/poe2/windows/guardar-exemplo.mjs <pasta de dados do app, fechado> <versao>
// O teste every-version-opens abre cada exemplo com os leitores do app de agora. A cada versao
// publicada, guarde o dela. So entra o que esta na lista: nunca login, chave ou arquivo do navegador.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { gzipSync } from 'node:zlib'

const [, , from, version] = process.argv
if (!from || !/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  throw new Error('Diga a pasta de dados e a versao, como 0.4.0')
}
const to = path.resolve(
  import.meta.dirname,
  '../../../../src/main/poe2/saved-data/examples',
  version
)
if (existsSync(to)) {
  throw new Error(`Ja existe o exemplo da ${version}`)
}
// As outras builds, os caminhos e os documentos ficam cada um na sua pasta.
const FOLDERS = ['poe2-builds', 'poe2-paths', 'poe2-documents']
const inFolders = FOLDERS.filter((folder) => existsSync(path.join(from, folder))).flatMap(
  (folder) =>
    readdirSync(path.join(from, folder), { recursive: true })
      .map((name) => `${folder}/${name.replaceAll('\\', '/')}`)
      .filter((name) => /\/(?:poe2-[a-z-]+|doc-[0-9a-f]+)\.json$/.test(name))
)
const JSON_FILES = [
  'floating-workspace/app-preferences.json',
  ...readdirSync(from).filter((name) => /^poe2-[a-z-]+\.json$/.test(name)),
  ...inFolders
]
const profile = readdirSync(path.join(from, 'profiles'))[0]
const DATABASES = ['agent-session-domain.db', `profiles/${profile}/profile-state.db`]
const OTHERS = ['orca-profile-index.json', `profiles/${profile}/profile-state.db.authority`]

const read = (file) => readFileSync(path.join(from, file), 'utf8')
const json = (file) => (existsSync(path.join(from, file)) ? JSON.parse(read(file)) : null)
/** The person's real name or e-mail would mean this is not the invented one. */
const real = [os.userInfo().username, process.env.USERNAME].filter(Boolean)

const temporary = mkdtempSync(path.join(os.tmpdir(), 'poe2-example-'))
const folded = (file) => {
  const copy = path.join(temporary, path.basename(file))
  for (const side of ['', '-wal']) {
    if (existsSync(path.join(from, file + side))) {
      copyFileSync(path.join(from, file + side), copy + side)
    }
  }
  const db = new DatabaseSync(copy)
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  return { db, bytes: () => (db.close(), readFileSync(copy)) }
}
const files = new Map()
for (const file of [...JSON_FILES, ...OTHERS].filter((one) => existsSync(path.join(from, one)))) {
  files.set(file, readFileSync(path.join(from, file)))
}
let chats = 0
let settings = {}
for (const file of DATABASES) {
  const { db, bytes } = folded(file)
  if (file.startsWith('agent')) {
    chats = db.prepare('SELECT count(*) AS n FROM agent_session_records').get().n
  } else {
    const row = db
      .prepare("SELECT payload FROM profile_state_documents WHERE domain = 'settings'")
      .get()
    settings = JSON.parse(row?.payload ?? '{}')
  }
  files.set(file, bytes())
}
rmSync(temporary, { recursive: true, force: true })

for (const [file, bytes] of files) {
  if (real.some((name) => bytes.toString('latin1').toLowerCase().includes(name.toLowerCase()))) {
    throw new Error(`${file} tem o nome da pessoa deste PC: use a pessoa inventada`)
  }
}

const choices = json('floating-workspace/app-preferences.json')
// Com um caminho em uso, a build da pessoa e a do caminho.
const shelf = json('poe2-builds.json')
const inUse = shelf?.builds?.[shelf.current]?.path
const build = json(inUse ? `poe2-paths/${inUse}/poe2-build.json` : 'poe2-build.json')
// Desde a segunda forma do arquivo, as pecas sao de cada personagem.
const pieces = json('poe2-own-pieces.json')
const pileOf = (character) =>
  createHash('sha256').update(`pieces/${character}`).digest('hex').slice(0, 16)
const wearer = Object.keys(json('poe2-live.json')?.levels ?? {}).find(
  (character) => pieces?.piles?.[pileOf(character)]
)
if (Object.keys(pieces?.piles ?? {}).length > 0 && !wearer) {
  throw new Error('Nao achei de quem sao as pecas guardadas')
}
const expected = {
  nickname: choices.nickname,
  aboutMe: choices.aboutMe,
  namedChats: Object.keys(choices.chats).length,
  build: build && {
    ascendancy: build.character.ascendancy,
    level: build.character.level,
    xml: build.xml.length
  },
  otherBuilds: inFolders.filter((file) => /^poe2-builds\/[^/]+\/poe2-build\.json$/.test(file))
    .length,
  paths: inFolders
    .filter((file) => /^poe2-paths\/[^/]+\/poe2-path\.json$/.test(file))
    .map(json)
    .filter((note) => note.kind === 'path' && note.kept)
    .map((note) => note.name)
    .toSorted(),
  documents: inFolders.filter((file) => file.startsWith('poe2-documents/')).length,
  swaps: json('poe2-build-swaps.json')?.length ?? 0,
  plans: json('poe2-build-plans.json')?.length ?? 0,
  atlas: Object.values(json('poe2-atlas-points.json')?.atlases ?? {}).map((one) => one.label),
  events: json('poe2-live.json')?.events.length ?? null,
  wearer,
  pieces: Object.keys((wearer ? pieces.piles[pileOf(wearer)] : pieces)?.now ?? {}).toSorted(),
  copiedItem: json('poe2-copied-item.json')?.on === true,
  opacity: json('poe2-windows.json')?.panel?.opacity ?? null,
  chats,
  accounts: (settings.claudeManagedAccounts ?? []).map((one) => one.email)
}
for (const [file, bytes] of files) {
  const target = path.join(to, file.endsWith('.db') ? `${file}.gz` : file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, file.endsWith('.db') ? gzipSync(bytes, { level: 9 }) : bytes)
}
writeFileSync(path.join(to, 'expected.json'), `${JSON.stringify(expected, null, 2)}\n`)
console.log(expected)
