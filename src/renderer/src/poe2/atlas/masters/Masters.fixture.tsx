// The masters of the Atlas in the window of the app, with the app's own Atlas and invented marks.
// oxlint-disable-next-line no-restricted-imports -- the same window, for other pictures.
import { build, scene } from '../../chat/ChatPanel.fixture'
import { atlasInTwo, readAtlasPackage, type AtlasPackage } from '../../../../../shared/poe2/atlas'
import { MASTERS } from '../../../../../shared/poe2/atlas-masters/atlas-masters'
import enText from '../../../../../../resources/poe2-atlas/en.json?raw'
import ptText from '../../../../../../resources/poe2-atlas/pt-BR.json?raw'
import { usePoe2Preferences, type Poe2Language } from '../../preferences/preferences-store'
import { useAtlasData } from '../atlas-data'
import { showTree } from '../atlas-place'
import { changeKept } from '../atlas-store'
import { useCampaign } from '../campaign'

const read = (text: string): AtlasPackage => {
  const file = readAtlasPackage(text)
  if (!file.ok) {
    throw new Error(file.problem)
  }
  return file.atlas
}
const both = { en: read(enText), pt: read(ptText) }
const WITCH = build('Bruxa de Fogo.xml', 'Witch', 'Infernalist', 88)
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

type Shown = {
  language?: Poe2Language
  marks?: readonly number[]
  options?: Readonly<Record<string, string>>
  /** Pressed one after the other, by their words. */
  press?: readonly RegExp[]
}

const shown = ({ language = 'pt', marks = [], options = {}, press = [] }: Shown) =>
  scene({
    language,
    tab: 'atlas',
    character: WITCH,
    talk:
      language === 'pt'
        ? [
            ['person', 'Terminei a campanha!'],
            ['ai', 'Boa! Agora vêm os mapas.']
          ]
        : [
            ['person', 'I finished the campaign!'],
            ['ai', 'Nice! Now come the maps.']
          ],
    main: { poe2Atlas: { getData: async () => both } },
    after: async (frame) => {
      const atlas = atlasInTwo(both[language], both[language])
      useAtlasData.setState({ atlas, both, pointsRead: true })
      useCampaign.setState({ answer: 'done' })
      usePoe2Preferences.setState({ gameLanguage: language, aiLater: false })
      await pause(400)
      const past = marks.length > 0 ? [{ placed: marks.slice(0, -1) }] : []
      const masters = { placed: marks, options, passed: [], plan: null, past }
      changeKept((kept) => ({ ...kept, trees: { ...kept.trees, [MASTERS]: masters } }))
      showTree(MASTERS)
      await pause(400)
      for (const words of press) {
        const all = [...frame.querySelectorAll<HTMLElement>('.mr-room :is(button, label)')]
        const found = all.find((one) => words.test(one.textContent || (one.ariaLabel ?? '')))
        if (!found) {
          throw new Error(`No button says ${String(words)}`)
        }
        found.click()
        await pause(300)
      }
      await pause(900)
    }
  })

export const start = shown({})
/** The next one is in the row of the one marked: the game may refuse it. */
export const sameRow = shown({ marks: [101] })
export const refused = shown({ marks: [101], press: [/^O jogo não deixou$/] })
/** All of them taken but the one the game refused. */
export const leftOne = shown({
  marks: [101, 108, 110],
  options: { 102: 'refused' },
  press: [/^Hilda$/]
})
export const leftOneEnglish = shown({
  language: 'en',
  marks: [101, 108, 110],
  options: { 102: 'refused' },
  press: [/^Hilda$/]
})
export const done = shown({ marks: [101, 102, 108, 110], press: [/^Hilda$/] })
export const doryani = shown({ marks: [101], press: [/^Doryani$/] })
export const strong = shown({ options: { doryani: 'strong' }, press: [/^Doryani$/] })
export const opened = shown({ press: [/^Doryani$/, /Improved Calibration/] })
export const others = shown({ press: [/^Jado$/, /^Ver as outras 8$/] })
export const english = shown({ language: 'en', marks: [302], press: [/^See the other 8$/] })
