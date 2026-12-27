import type {
  Poe2AscendancyNotable,
  Poe2AscendancyOption,
  Poe2AscendancyOptions,
  Poe2AscendancyRequest,
  Poe2MeasuredChange
} from '../../../shared/poe2/engine'
import { ascendancySets, worthOf } from '../../../shared/poe2/upgrades'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { measurePlans, type SendToEngine } from './pob-engine-readings'
import { asList, asRec, normalizeChange, numbers, numOrNull } from './pob-engine-upgrade-values'

const MOST_OPTIONS = 5
const WORTH_SHOWING = 0.01

type Ascendancy = Awaited<ReturnType<typeof readAscendancies>>['ascendancies'][number]
type Candidate = { readonly of: Ascendancy; readonly set: readonly number[] }

async function readAscendancies(send: SendToEngine) {
  const root = asRec(await send({ op: 'ascendancies' }))
  return {
    most: numOrNull(root.most) ?? 0,
    ascendancies: asList(root.ascendancies).map((one) => ({
      name: String(one.name ?? ''),
      current: one.current === true,
      sameNodes: one.sameNodes === true,
      start: numOrNull(one.start) ?? 0,
      used: numOrNull(one.used) ?? 0,
      nodes: asList(one.nodes).map((node) => ({
        id: numOrNull(node.id) ?? 0,
        name: String(node.name ?? ''),
        stats: Array.isArray(node.stats) ? node.stats.map(String) : [],
        notable: node.kind === 'notable',
        links: numbers(node.links),
        taken: node.taken === true,
        free: node.free === true,
        seen: node.seen === true,
        pickable: node.plain === true && (node.seen === true || node.taken === true)
      }))
    }))
  }
}

async function measureSets(
  send: SendToEngine,
  sets: readonly { readonly ascendancy: string; readonly nodes: readonly number[] }[]
): Promise<readonly Poe2MeasuredChange[]> {
  const changes: Poe2MeasuredChange[] = []
  while (changes.length < sets.length) {
    const params = { sets: sets.slice(changes.length) }
    const part = asList(asRec(await send({ op: 'measureAscendancies', params })).results)
    if (part.length === 0) {
      break
    }
    changes.push(...part.map(normalizeChange))
  }
  return changes
}

const describe = ({ name, stats }: Poe2AscendancyNotable): Poe2AscendancyNotable => ({
  name,
  stats
})

/** Other ways to spend the ascendancy points the person has, measured whole. Without an ascendancy
 *  yet, what each one would give. */
export async function findAscendancyOptions(
  send: SendToEngine,
  { goal, others = false }: Poe2AscendancyRequest
): Promise<Poe2AscendancyOptions | null> {
  const { most, ascendancies } = await readAscendancies(send)
  const today = await measurePlans(send, [UNCHANGED_PLAN])
  if (!today) {
    return null
  }
  const mine = ascendancies.find(({ current }) => current)
  const points = mine?.used || most
  const looked = ascendancies.filter(
    ({ current, sameNodes }) => current || sameNodes || others || !mine
  )
  const candidates = looked.flatMap((of): Candidate[] =>
    ascendancySets(of.start, of.nodes, points).map((set) => ({ of, set }))
  )
  const measured = await measureSets(
    send,
    candidates.map(({ of, set }) => ({ ascendancy: of.name, nodes: set }))
  )
  const taken = (mine?.nodes ?? []).filter((node) => node.notable && node.taken)
  const options = candidates.flatMap(({ of, set }, at): Poe2AscendancyOption[] => {
    const change = measured[at]
    if (!change || worthOf(change.gain, goal, today.minion) < WORTH_SHOWING) {
      return []
    }
    const picked = of.nodes.filter(({ id }) => set.includes(id))
    const out = taken.filter(({ id }) => !picked.some((node) => node.taken && node.id === id))
    return [
      {
        ...change,
        ascendancy: of.name,
        points: picked.filter(({ free }) => !free).length,
        in: picked.filter((node) => node.notable && !node.taken).map(describe),
        out: out.map(describe),
        outUnseen: out.filter(({ seen }) => !seen).map(({ name }) => name)
      }
    ]
  })
  return {
    options: options
      .toSorted((a, b) => worthOf(b.gain, goal, today.minion) - worthOf(a.gain, goal, today.minion))
      .slice(0, MOST_OPTIONS),
    notMeasured: looked.flatMap(({ name, nodes }) =>
      nodes
        .filter((node) => node.notable && !node.seen && !node.taken)
        .map((node) => ({ ...describe(node), ascendancy: name }))
    )
  }
}
