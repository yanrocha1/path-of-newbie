import type {
  Poe2AssumptionValue,
  Poe2AssumptionValues,
  Poe2NotCounted
} from '../../../shared/poe2/engine'
import { inParts, type EngineReading } from './pob-engine-readings'
import {
  asList,
  asRec,
  normalizeChange,
  normalizeMeasured,
  numOrNull
} from './pob-engine-upgrade-values'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const answer = (v: unknown): Poe2AssumptionValue['now'] =>
  typeof v === 'string' || typeof v === 'boolean' ? v : null

export const notCounted: EngineReading<Poe2NotCounted> = async (send) => {
  const root = asRec(await send({ op: 'notCounted' }))
  return {
    lines: asList(root.lines).map((raw) => ({
      from: raw.from === 'item' ? 'item' : 'passive',
      slot: text(raw.slot) || null,
      name: text(raw.name),
      line: text(raw.line)
    })),
    supports: asList(root.supports).map((raw) => ({
      group: numOrNull(raw.group) ?? 0,
      name: text(raw.name)
    })),
    idle: asList(root.idle).map((raw) => ({ slot: text(raw.slot), name: text(raw.name) })),
    minions: asList(root.minions).map((raw) => ({
      group: numOrNull(raw.group) ?? 0,
      name: text(raw.name),
      skill: text(raw.skill),
      others: Array.isArray(raw.others) ? raw.others.map(String) : [],
      unknown: numOrNull(raw.unknown) ?? 0,
      hits: numOrNull(raw.hits) ?? 0,
      metresPerSecond: numOrNull(raw.metresPerSecond) ?? 0,
      reach: numOrNull(raw.reach) ?? 0
    }))
  }
}

export const assumptionValues: EngineReading<Poe2AssumptionValues> = (send) =>
  inParts(
    async (cursor) => {
      const root = asRec(await send({ op: 'assumptionValues', params: { cursor } }))
      return {
        values: {
          measured: normalizeMeasured(root.measured),
          minion: root.minion === true,
          enemy: text(root.enemy) || null,
          assumptions: asList(root.assumptions).map((raw) => ({
            ...normalizeChange(raw),
            option: text(raw.var),
            now: answer(raw.now),
            to: answer(raw.to)
          }))
        },
        nextCursor: numOrNull(root.nextCursor)
      }
    },
    (parts) =>
      parts[0] ? { ...parts[0], assumptions: parts.flatMap((part) => part.assumptions) } : null
  )
