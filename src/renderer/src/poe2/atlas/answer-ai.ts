import { atlasWithin } from '../../../../shared/poe2/atlas'
import type { AtlasAnswer, AtlasAsked } from '../../../../shared/poe2/atlas/atlas-ipc'
import { findPoints, type AtlasNow } from '../../../../shared/poe2/atlas-tools/find-points'
import { MASTERS } from '../../../../shared/poe2/atlas-masters/atlas-masters'
import { mastersTold } from '../../../../shared/poe2/atlas-masters/masters-for-ai'
import { routeFromWish } from '../../../../shared/poe2/atlas-tools/make-route'
import { readSearch, readWish } from '../../../../shared/poe2/atlas-tools/read-wish'
import { routeReceipt } from '../../../../shared/poe2/atlas-tools/route-receipt'
import { safeWords, type SafeWords } from '../../../../shared/poe2/atlas-tools/safe-words'
import type { AtlasByLanguage } from '../../../../shared/poe2/atlas/atlas-ipc'
import { currentPlace } from '../chat/chat-place'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { treeProgress } from './atlas-progress'
import { aboutPlayer } from './atlas-recommended'
import { canGoBack, goBack, offerRoute, putInUse } from './atlas-routes'
import { atlasOnDisk, currentAtlas } from './atlas-store'
import { treeAsked } from './route-words'
import { own } from './atlas-whose'
import { useCampaign } from './campaign'

// The two Atlas tools of the AI run here, where the person's points, routes and spoilers are.

const CARD =
  'NOT IN USE YET. The player sees a card with this route, its points and first steps, and one button, "Usar esta rota" ("Use this route"). The route they have now is kept. Say in one or two short sentences why this route, and what did not fit, if anything.'
const DONE =
  'DONE: this route is in use now. The one before is kept, and the player sees one line of it here with a "Desfazer" ("Undo") button. Say in one or two short sentences what you put in use and why, and what did not fit, if anything.'

const BACK =
  'NOT IN USE YET. The player sees a card with the route they had before and one button, "Usar esta rota" ("Use this route"). Say it in one short sentence.'
const BACK_TO_NONE =
  'NOT DONE YET: before this route they had none. The player takes it out with the button "Voltar para a anterior" ("Go back to the one before"), in the Atlas tab. Say it in one short sentence.'
const WENT_BACK =
  'DONE: the route they had before is in use again. The other one is kept, and nothing they placed changed. Say it in one short sentence.'
const NOT_KEPT = ' The disk did not let the app save it: say so.'

const no = (head: string, data = ''): AtlasAnswer => ({ ok: false, used: false, head, data })

/** Why there is nothing to work on, in words for the AI. */
function whyNot(sessionId: string): string | null {
  const { atlas, pointsRead } = useAtlasData.getState()
  const { chatBuilds } = usePoe2Preferences.getState()
  if (!atlas || !pointsRead) {
    return 'The app did not read the Atlas yet. Say it in one short sentence.'
  }
  if (useCampaign.getState().answer !== 'done') {
    return 'The Atlas only opens in the app after the campaign: the player says there that they finished it.'
  }
  const whose = own(chatBuilds.whose, sessionId)
  if (whose !== undefined && whose !== currentPlace().id) {
    return 'The player has another build on the screen now. Nothing was changed. Say it in one short sentence.'
  }
  return null
}

let vocabulary: { of: AtlasByLanguage; isSafe: SafeWords } | undefined

function safeIn(both: AtlasByLanguage): SafeWords {
  if (vocabulary?.of !== both) {
    vocabulary = { of: both, isSafe: safeWords([both.en, both.pt]) }
  }
  return vocabulary.isSafe
}

function atlasNow(): (AtlasNow & { both: AtlasByLanguage }) | null {
  const { atlas, both: read } = useAtlasData.getState()
  if (!atlas) {
    return null
  }
  const both = read ?? { en: atlas, pt: atlas }
  const { spoilers, gameLanguage } = usePoe2Preferences.getState()
  const [mine, other] = gameLanguage === 'pt' ? [both.pt, both.en] : [both.en, both.pt]
  return {
    both,
    mine: atlasWithin(mine, spoilers),
    other: atlasWithin(other, spoilers),
    nowIn: treeProgress
  }
}

/** The route before, which the app already keeps: there is nothing to make. */
async function backForAi(mayUse: boolean): Promise<AtlasAnswer> {
  const mine = currentAtlas()
  if (!canGoBack(mine)) {
    return no(
      'There is no route before this one. Nothing was changed. Say it in one short sentence.'
    )
  }
  const receipt = mine.before ? `${routeReceipt(mine.before)}\n` : ''
  if (!mayUse) {
    return { ok: true, used: false, head: `${receipt}${receipt ? BACK : BACK_TO_NONE}`, data: '' }
  }
  goBack()
  const isKept = await atlasOnDisk()
  const done = routeReceipt(mine.before ?? '', true)
  return { ok: true, used: true, head: `${done}\n${WENT_BACK}${isKept ? '' : NOT_KEPT}`, data: '' }
}

export async function answerAi({
  tool,
  args,
  sessionId,
  words,
  mayUse
}: Omit<AtlasAsked, 'id'>): Promise<AtlasAnswer> {
  const why = whyNot(sessionId)
  const now = atlasNow()
  if (why || !now) {
    return no(why ?? 'The app has no Atlas.')
  }
  if (tool === 'find_atlas_points') {
    const asked = readSearch(args)
    const { spoilers } = usePoe2Preferences.getState()
    const told = mastersTold(`${asked.tree} ${asked.text}`, treeProgress(MASTERS), spoilers)
    if (told) {
      return { ok: true, used: false, head: '', data: told }
    }
    return asked.text || asked.tree
      ? { ok: true, used: false, head: '', data: findPoints(now, asked) }
      : no('Say in "text" what to look for, or in "tree" which tree.')
  }
  const wish = readWish(args)
  const only = now.mine.find(({ id }) => id === treeAsked(words, now.both))
  const onlyName = only?.name || only?.id
  if (wish.back) {
    return only
      ? no(
          'Nothing was changed: the player asked for a new route.',
          `Make it for ${onlyName} only.`
        )
      : backForAi(mayUse)
  }
  const { language } = usePoe2Preferences.getState()
  const isSafe = safeIn(now.both)
  const about = aboutPlayer()
  const around = { ...now, english: now.both.en, language, isSafe, about }
  const made = routeFromWish(around, wish, only?.id)
  if (!made.ok) {
    return no('Nothing was changed.', made.told)
  }
  const { told, ...route } = made.route
  const id = offerRoute(route, 'ai')
  if (!mayUse) {
    return { ok: true, used: false, head: `${routeReceipt(id)}\n${CARD}`, data: told }
  }
  putInUse(id)
  const isKept = await atlasOnDisk()
  return {
    ok: true,
    used: true,
    head: `${routeReceipt(id, true)}\n${DONE}${isKept ? '' : NOT_KEPT}`,
    data: told
  }
}

export function answerAiInAtlas(): () => void {
  return window.api.poe2Atlas.onAsked(({ id, ...asked }) => {
    void answerAi(asked)
      .catch((error: unknown) => {
        console.error('[poe2] the AI got no answer on the Atlas', error)
        return no('The app could not do it. Nothing was changed. Say it in one short sentence.')
      })
      .then((answer) => window.api.poe2Atlas.answered(id, answer))
      .catch((error: unknown) => console.error('[poe2] the Atlas answer did not arrive', error))
  })
}
