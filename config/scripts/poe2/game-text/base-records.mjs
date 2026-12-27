// What the app shows of each base: its own numbers before any modifier, from Path of Building.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { listOf, readLuaEntries, readLuaTable } from './lua-data.mjs'

const read = (...parts) => readFileSync(path.join(...parts), 'utf8').replaceAll('\r\n', '\n')
const filled = (table) => (table && Object.keys(table).length > 0 ? table : undefined)

const recordOf = ([id, base]) => ({
  id,
  type: base.type,
  sub: base.subType,
  sockets: base.socketLimit,
  implicit: base.implicit ? base.implicit.split('\n') : undefined,
  armour: filled(base.armour),
  weapon: filled(base.weapon),
  flask: filled(base.flask),
  charm: base.charm && { ...base.charm, buff: listOf(base.charm.buff) },
  spirit: base.spirit,
  charmLimit: base.charmLimit,
  req: filled(base.req)
})

/** Of bases with one name, only what is true of them all: which one it is, the name does not say. */
function shared(records) {
  const [first, ...others] = records
  return Object.fromEntries(
    Object.entries(first).filter(
      ([field, value]) =>
        field === 'id' ||
        others.every((other) => JSON.stringify(other[field]) === JSON.stringify(value))
    )
  )
}

export function baseRecords(dataFolder) {
  const byName = new Map()
  for (const file of readdirSync(path.join(dataFolder, 'Bases')).filter((name) =>
    name.endsWith('.lua')
  )) {
    for (const entry of readLuaEntries(read(dataFolder, 'Bases', file), 'itemBases')) {
      const { name } = entry[1]
      byName.set(name, [...(byName.get(name) ?? []), recordOf(entry)])
    }
  }
  const records = Object.fromEntries([...byName].map(([name, same]) => [name, shared(same)]))
  // Builds saved before 1.0 still carry the older names.
  for (const [before, now] of Object.entries(
    readLuaTable(read(dataFolder, 'RenamedBases_1_0.lua'))
  )) {
    if (!records[before] && records[now]) {
      records[before] = { ...records[now], now }
    }
  }
  return records
}
