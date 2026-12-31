import path from 'node:path'
import { editsIn, type LevelingEdits } from '../../../shared/poe2/leveling'
import { campaignIn, type CampaignFile } from './campaign-answers'
import { marksFileIn, type MarksFile } from './marks-by-person'
import { isMissing, readText, writeWhole } from '../saved-data/held-files'

/** What each character marked: of the build, whichever path is in use. */
export const POE2_LEVELING_FILE = 'poe2-leveling.json'
/** What the AI wrote: of one path. */
export const POE2_LEVELING_AI_FILE = 'poe2-leveling-ai.json'
/** Whether the person ended the campaign. */
export const POE2_CAMPAIGN_FILE = 'poe2-campaign.json'

/** One kind of file, which each folder may have. Null when there is none. It throws when it is there
 *  and does not open, so that nothing is ever written over what was only not read. */
function keptIn<T>(name: string, read: (raw: unknown) => T | null) {
  const of = new Map<string, Promise<unknown>>()

  const readFrom = async (folder: string): Promise<T | null> => {
    let text: string
    try {
      text = await readText(path.join(folder, name))
    } catch (error) {
      if (isMissing(error)) {
        return null
      }
      throw error
    }
    const value = read(JSON.parse(text))
    if (value === null) {
      throw new Error('a file of the leveling is of another version of the app')
    }
    return value
  }

  return {
    read: async (folder: string): Promise<T | null> => {
      await of.get(folder)
      return readFrom(folder)
    },
    /** One at a time, each over what the one before left, and done once it is on the disk. */
    change: (folder: string, alter: (now: T | null) => T | Promise<T>): Promise<T> => {
      const turn = (of.get(folder) ?? Promise.resolve()).then(async () => {
        const next = await alter(await readFrom(folder))
        await writeWhole(path.join(folder, name), JSON.stringify(next))
        return next
      })
      const settled = turn.catch(() => undefined)
      of.set(folder, settled)
      void settled.then(() => of.get(folder) === settled && of.delete(folder))
      return turn
    }
  }
}

export const levelingFiles = () => ({
  marks: keptIn<MarksFile>(POE2_LEVELING_FILE, marksFileIn),
  edits: keptIn<LevelingEdits>(POE2_LEVELING_AI_FILE, editsIn),
  campaign: keptIn<CampaignFile>(POE2_CAMPAIGN_FILE, campaignIn)
})
export type LevelingFiles = ReturnType<typeof levelingFiles>
