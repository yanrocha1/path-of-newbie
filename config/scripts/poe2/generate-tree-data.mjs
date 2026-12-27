/**
 * Generates compact, data-only (zero art) passive tree JSON files per tree version.
 * Prefers official GGG poe2-skilltree-export where available (1_0, 0_5, 0_4) and
 * falls back to PoB 0.28.0 TreeData for legacy versions (0_3, 0_2, 0_1).
 */
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..')
const OUT_DIR = path.join(REPO_ROOT, 'resources', 'poe2-trees')
const GGG_CACHE_DIR = sourceDir('POE2_GGG_TREE_DIR', 'the official GGG poe2-skilltree-export')
const POB_TREE_DIR = sourceDir('POE2_POB_TREE_DIR', 'src/TreeData of Path of Building PoE2 0.28.0')

/** The sources are big and not in this repository, so whoever regenerates says where they are. */
function sourceDir(variable, what) {
  const dir = process.env[variable]
  if (!dir || !fs.existsSync(dir)) {
    console.error(`Set ${variable} to the folder with ${what}.`)
    process.exit(1)
  }
  return path.resolve(dir)
}

fs.mkdirSync(OUT_DIR, { recursive: true })

function cleanMarkup(text) {
  return String(text || '')
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<[^>]+>\{([^}]+)\}/g, '$1')
    .trim()
}

function round1(n) {
  return Math.round(n * 10) / 10
}

function nodeKindFromGgg(node) {
  if (node.isKeystone) {
    return 'keystone'
  }
  if (node.isNotable) {
    return 'notable'
  }
  if (node.isJewelSocket) {
    return 'jewel'
  }
  if (node.isMastery) {
    return 'mastery'
  }
  if (node.isAscendancyStart) {
    return 'ascendancy-start'
  }
  if (node.classStartIndex !== undefined) {
    return 'class-start'
  }
  return 'small'
}

function nodeKindFromPob(node) {
  if (node.isKeystone) {
    return 'keystone'
  }
  if (node.isNotable) {
    return 'notable'
  }
  if (node.isJewelSocket) {
    return 'jewel'
  }
  if (node.isMastery) {
    return 'mastery'
  }
  if (node.isAscendancyStart) {
    return 'ascendancy-start'
  }
  if (node.classesStart && node.classesStart.length > 0) {
    return 'class-start'
  }
  return 'small'
}

function buildCompactFromGgg(version, tag, rawPath) {
  const rawBytes = fs.statSync(rawPath).size
  const data = JSON.parse(fs.readFileSync(rawPath, 'utf8'))

  const ascNameById = new Map()
  for (const cls of data.classes || []) {
    for (const asc of cls.ascendancies || []) {
      if (asc.id && asc.name) {
        ascNameById.set(asc.id, asc.name)
      }
    }
  }

  const numericIds = Object.keys(data.nodes).filter((k) => /^\d+$/.test(k))
  const validSet = new Set()
  const rawNodes = new Map()

  for (const key of numericIds) {
    const n = data.nodes[key]
    const id = Number(key)
    const ascName = n.ascendancyId ? ascNameById.get(n.ascendancyId) : undefined
    if (n.ascendancyId && !ascName && !n.name) {
      continue
    }
    if (typeof n.x !== 'number' || typeof n.y !== 'number') {
      continue
    }
    validSet.add(id)
    rawNodes.set(id, { n, ascName })
  }

  const adj = new Map()
  for (const id of validSet) {
    adj.set(id, new Set())
  }
  for (const [id, { n }] of rawNodes) {
    for (const target of [...(n.out || []), ...(n.in || [])]) {
      const tid = Number(target)
      if (tid !== id && validSet.has(tid)) {
        adj.get(id).add(tid)
        adj.get(tid).add(id)
      }
    }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const nodes = {}

  for (const [id, { n, ascName }] of rawNodes) {
    const x = round1(n.x)
    const y = round1(n.y)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)

    const kind = nodeKindFromGgg(n)
    const name = kind === 'ascendancy-start' && ascName ? ascName : cleanMarkup(n.name || '')
    const stats = (n.stats || []).map(cleanMarkup).filter(Boolean)
    const edges = [...adj.get(id)].sort((a, b) => a - b)

    const entry = { id, x, y, kind, name, stats, edges }
    if (ascName) {
      entry.ascendancy = ascName
    }
    nodes[String(id)] = entry
  }

  return {
    rawBytes,
    tree: {
      schemaVersion: 1,
      version,
      source: `grindinggear/poe2-skilltree-export@${tag}`,
      bounds: { minX, minY, maxX, maxY },
      nodes
    }
  }
}

function buildCompactFromPob(version, rawPath) {
  const rawBytes = fs.statSync(rawPath).size
  const data = JSON.parse(fs.readFileSync(rawPath, 'utf8'))
  const groups = data.groups
  const radii = data.constants?.orbitRadii || []
  const angles = data.constants?.orbitAnglesByOrbit || []

  function calcXY(n) {
    const g = Array.isArray(groups) ? groups[n.group - 1] : groups[String(n.group)]
    if (!g) {
      return null
    }
    const r = radii[n.orbit] ?? 0
    const ang = angles[n.orbit]?.[n.orbitIndex] ?? 0
    return { x: g.x + Math.sin(ang) * r, y: g.y - Math.cos(ang) * r }
  }

  const numericIds = Object.keys(data.nodes).filter((k) => /^\d+$/.test(k))
  const validSet = new Set()
  const rawNodes = new Map()

  for (const key of numericIds) {
    const n = data.nodes[key]
    const id = Number(key)
    const xy = calcXY(n)
    if (!xy) {
      continue
    }
    validSet.add(id)
    rawNodes.set(id, { n, xy })
  }

  const adj = new Map()
  for (const id of validSet) {
    adj.set(id, new Set())
  }
  for (const [id, { n }] of rawNodes) {
    for (const c of n.connections || []) {
      const tid = Number(typeof c === 'object' ? c.id : c)
      if (tid !== id && validSet.has(tid)) {
        adj.get(id).add(tid)
        adj.get(tid).add(id)
      }
    }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const nodes = {}

  for (const [id, { n, xy }] of rawNodes) {
    const x = round1(xy.x)
    const y = round1(xy.y)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)

    const kind = nodeKindFromPob(n)
    const name = cleanMarkup(n.name || '')
    const stats = (n.stats || []).map(cleanMarkup).filter(Boolean)
    const edges = [...adj.get(id)].sort((a, b) => a - b)

    const entry = { id, x, y, kind, name, stats, edges }
    if (n.ascendancyName) {
      entry.ascendancy = n.ascendancyName
    }
    nodes[String(id)] = entry
  }

  return {
    rawBytes,
    tree: {
      schemaVersion: 1,
      version,
      source: `PathOfBuilding-PoE2@v0.28.0 (${version})`,
      bounds: { minX, minY, maxX, maxY },
      nodes
    }
  }
}

const gggMap = {
  '1_0': { tag: '1.0.1', file: path.join(GGG_CACHE_DIR, 'ggg-1.0.1-data.json') },
  '0_5': { tag: '0.5.5', file: path.join(GGG_CACHE_DIR, 'ggg-0.5.5-data.json') },
  '0_4': { tag: '0.4.0', file: path.join(GGG_CACHE_DIR, 'ggg-0.4.0-data.json') }
}

const report = []
for (const ver of ['1_0', '0_5', '0_4', '0_3', '0_2', '0_1']) {
  const pobPath = path.join(POB_TREE_DIR, ver, 'tree.json')
  const ggg = gggMap[ver]
  const built =
    ggg && fs.existsSync(ggg.file)
      ? buildCompactFromGgg(ver, ggg.tag, ggg.file)
      : buildCompactFromPob(ver, pobPath)
  const json = JSON.stringify(built.tree)
  fs.writeFileSync(path.join(OUT_DIR, `${ver}.json`), json, 'utf8')
  report.push({
    version: ver,
    source: built.tree.source,
    nodes: Object.keys(built.tree.nodes).length,
    rawKB: Number((built.rawBytes / 1024).toFixed(1)),
    compactKB: Number((Buffer.byteLength(json, 'utf8') / 1024).toFixed(1)),
    gzipKB: Number((gzipSync(Buffer.from(json, 'utf8')).length / 1024).toFixed(1))
  })
}

console.table(report)
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(report, null, 2), 'utf8')
