import type { Poe2Build } from '../../../../shared/poe2/build'

/** Whose progress it is. Each kept build has its own moment, and a newer version of it keeps that one. */
export const ownerOf = ({ source }: Pick<Poe2Build, 'source'>): string => source.importedAt
