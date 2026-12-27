// The two proposals for the main tree of the Atlas, in the window of the app, with invented options.
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { build, scene } from '../../chat/ChatPanel.fixture'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { useAtlasData } from '../atlas-data'
import { useAtlasPlace } from '../atlas-place'
import { changeKept } from '../atlas-store'
import { useCampaign } from '../campaign'
import { useMainDesign, type MainDesign } from './main-design'
import { PRETEND_ATLAS, pretendPlan } from './pretend-options.fixture-data'

const WITCH = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 88)
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

type Shown = {
  /** How many steps of the route are placed. */
  steps: number
  after?: (frame: HTMLElement) => Promise<void> | void
}

const shown = (design: MainDesign, { steps, after }: Shown) =>
  scene({
    language: 'pt',
    tab: 'atlas',
    character: WITCH,
    talk: [
      ['person', 'Terminei a campanha!'],
      ['ai', 'Boa! Agora vêm os mapas.']
    ],
    main: { poe2Atlas: { getData: async () => PRETEND_ATLAS } },
    after: async (frame) => {
      useMainDesign.setState({ design })
      useAtlasPlace.setState({ tree: null })
      useAtlasData.setState({ atlas: PRETEND_ATLAS.pt, both: PRETEND_ATLAS, pointsRead: true })
      useCampaign.setState({ answer: 'done' })
      usePoe2Preferences.setState({ gameLanguage: 'pt', aiLater: false })
      await pause(400)
      const plan = pretendPlan()
      const placed = plan.parts.flatMap((part) => part.steps).slice(0, steps)
      const options = placed.flatMap(({ point, option }) => (option ? [[point, option]] : []))
      const main = {
        plan,
        placed: placed.map(({ point }) => point),
        options: Object.fromEntries(options),
        passed: [],
        past: steps > 0 ? [{ passed: [] }] : []
      }
      changeKept((atlas) => ({ ...atlas, trees: { ...atlas.trees, main } }))
      await pause(600)
      await after?.(frame)
      await pause(900)
    }
  })

async function press(frame: ParentNode, selector: string): Promise<void> {
  const button = frame.querySelector<HTMLElement>(selector)
  if (!button) {
    throw new Error(`Nothing at "${selector}"`)
  }
  button.click()
  await pause(400)
}

/** Presses the map, a part of the way across and down it, as the mouse does. */
async function pressMap(frame: ParentNode, ...[across, down]: number[]): Promise<void> {
  const canvas = frame.querySelector<HTMLCanvasElement>('.main-tree canvas')!
  canvas.setPointerCapture = () => {}
  const box = canvas.getBoundingClientRect()
  const at = {
    bubbles: true,
    pointerId: 1,
    clientX: box.left + box.width * across!,
    clientY: box.top + box.height * down!
  }
  canvas.dispatchEvent(new PointerEvent('pointerdown', at))
  canvas.dispatchEvent(new PointerEvent('pointerup', at))
  await pause(400)
}

const WHOLE = 80
const EIGHT = 24
const COMMON = 18
const openOthers = (frame: HTMLElement): Promise<void> =>
  press(frame, '.main-choice-head > button.quiet')

export const mapStart = shown('map', { steps: 0 })
export const mapEight = shown('map', { steps: EIGHT })
export const mapEightOpen = shown('map', { steps: EIGHT, after: openOthers })
export const mapCommon = shown('map', { steps: COMMON })
export const mapOther = shown('map', {
  steps: COMMON,
  after: (frame) => pressMap(frame, 0.2, 0.69)
})
export const mapDone = shown('map', { steps: WHOLE })
export const stepsStart = shown('steps', { steps: 0 })
export const stepsEight = shown('steps', { steps: EIGHT })
export const stepsEightOpen = shown('steps', { steps: EIGHT, after: openOthers })
export const stepsCommon = shown('steps', { steps: COMMON })
export const stepsOther = shown('steps', {
  steps: COMMON,
  after: (frame) => pressMap(frame, ...(window.innerHeight > 760 ? [0.2, 0.4] : [0.21, 0.33]))
})
export const stepsDone = shown('steps', { steps: WHOLE })
