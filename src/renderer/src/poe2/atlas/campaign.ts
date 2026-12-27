import { create } from 'zustand'

/** Null until the person answers. */
export type CampaignAnswer = 'done' | 'not-yet' | null

/** From here on the campaign can be over. */
export const CAMPAIGN_ASK_LEVEL = 60
/** Until 0.5 the answer was only here, which reaches the disk seconds later. The file has it now, and
 *  this is what shows the right tabs before the file is read. */
const STORAGE_KEY = 'poe2.campaign.v1'

function readInWindow(): CampaignAnswer {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'done' || saved === 'not-yet' ? saved : null
  } catch {
    return null
  }
}

function keepInWindow(answer: CampaignAnswer): void {
  try {
    if (answer === null) {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, answer)
    }
  } catch (error) {
    console.error('[poe2] the campaign answer was not saved in the window', error)
  }
}

/** Of the one who plays the build on the screens. */
export const useCampaign = create<{ answer: CampaignAnswer }>(() => ({ answer: readInWindow() }))
/** Who that is; null until the file was read. */
let whose: string | null = null
let answers = 0
let reads = 0

async function keepInFile(answer: Exclude<CampaignAnswer, null>, of: string): Promise<void> {
  try {
    if (!(await window.api.poe2Leveling.sayCampaign(answer, of))) {
      await loadCampaign()
    }
  } catch (error) {
    // Asked again the next time the app opens.
    console.error('[poe2] the campaign answer was not saved', error)
  }
}

export function answerCampaign(answer: Exclude<CampaignAnswer, null>): void {
  answers += 1
  useCampaign.setState({ answer })
  keepInWindow(answer)
  if (whose !== null) {
    void keepInFile(answer, whose)
  }
}

/** Whether the game's log had ended it for the one on the screens; null until it was asked. */
let heard: { readonly whose: string | null; readonly isOver: boolean } | null = null

/** The game itself tells when the campaign is over, and then nobody has to say it. A "not yet" said
 *  after that stays, until they end it with another character. */
async function hearGame(): Promise<void> {
  const of = whose
  try {
    const plan = await window.api.poe2Leveling.get()
    if (plan && of === whose) {
      const isOver = plan.over.from === 'game'
      const hasJustEnded = heard?.whose === of && !heard?.isOver
      if (isOver && (hasJustEnded || useCampaign.getState().answer === null)) {
        // Kept too, or an older "not yet" would come back with the app.
        answerCampaign('done')
      }
      heard = { whose: of, isOver }
    }
  } catch (error) {
    console.error('[poe2] the end of the campaign was not read', error)
  }
}

export function watchCampaign(): () => void {
  const look = (): void => void loadCampaign().then(hearGame)
  const stop = window.api.poe2Leveling.onChanged(look)
  look()
  return stop
}

/** The file wins; what an older version left in the window goes to it once. */
export async function loadCampaign(): Promise<void> {
  const before = answers
  const turn = ++reads
  try {
    const api = window.api.poe2Leveling
    let now = await api.readCampaign()
    const left = readInWindow()
    if (now.isNew && left) {
      await api.sayCampaign(left, null)
      now = await api.readCampaign()
    }
    if (turn !== reads) {
      return
    }
    ;({ whose } = now)
    const { answer } = useCampaign.getState()
    if (answers === before) {
      useCampaign.setState({ answer: now.answer })
      keepInWindow(now.answer)
    } else if (before === 0 && answer) {
      // Said before it was known who is on the screens.
      await keepInFile(answer, now.whose)
    }
  } catch (error) {
    console.error('[poe2] the campaign answer was not read', error)
  }
}
