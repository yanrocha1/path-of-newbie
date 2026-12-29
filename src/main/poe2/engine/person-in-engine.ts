import type {
  Poe2AttributeFit,
  Poe2CalculatedStats,
  Poe2FittedAttributes,
  Poe2PiecesToWear
} from '../../../shared/poe2/engine'
import type { PobEngineBuildSession } from './pob-engine-build-session'
import { normalizeEngineSnapshot } from './pob-engine-stats-normalize'

type Session = Pick<PobEngineBuildSession, 'send'>

export async function wearIn(
  session: Session,
  items: Poe2PiecesToWear['items']
): Promise<{ readonly stats: Poe2CalculatedStats; readonly unread: readonly string[] }> {
  const { data } = await session.send<unknown>({ op: 'swapItems', params: { items } })
  const { unread } = (data ?? {}) as { readonly unread?: unknown }
  return {
    stats: normalizeEngineSnapshot(data).stats,
    unread: Array.isArray(unread) ? unread.map(String) : []
  }
}

export async function fitIn(
  session: Session,
  params: Poe2AttributeFit
): Promise<{ readonly stats: Poe2CalculatedStats; readonly fit: Poe2FittedAttributes }> {
  const { data } = await session.send<unknown>({ op: 'fitAttributes', params })
  return {
    stats: normalizeEngineSnapshot(data).stats,
    fit: (data as { readonly fit: Poe2FittedAttributes }).fit
  }
}
