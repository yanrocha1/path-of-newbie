import type { UseBuildDesk } from './use-build-desk'

let desk: Pick<UseBuildDesk, 'told'> | null = null

export function tellUsedFrom(source: Pick<UseBuildDesk, 'told'>): void {
  desk = source
}

/** The line on the build in use that goes ahead of a message; null while nothing was changed from
 *  that conversation. */
export const readUsedAhead = async (sessionId: string): Promise<string | null> =>
  desk?.told(sessionId) ?? null
