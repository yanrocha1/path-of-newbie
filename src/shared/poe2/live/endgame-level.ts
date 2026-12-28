import { CAMPAIGN } from '../leveling/campaign-table'

/** Nobody is in an area this far above them: it is of another character. */
export const TOO_FAR = 12

/** Whether one of this level may be in the endgame, and so in the Atlas. */
export const mayHaveAtlas = (level: number | null): boolean =>
  level === null || level + TOO_FAR >= (CAMPAIGN.acts.at(-1)?.from ?? 0)
