// The talk after "Não achei o botão". The guide is invented and no page is ever opened here.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2Language } from '../preferences/preferences-store'
import { inApp, pause } from '../playing/pretend-app.fixture-data'
import { noButton, wentOutside } from './bring-guide'
import { add, say } from './bring-state'
import { startBring } from './bring-store'

const told = (site: string, language: Poe2Language = 'pt', saved = false) => {
  const app = inApp({ tab: 'build', character: 'none', chatting: true, language })
  return defineFixture({
    ...app,
    interact: async (frame) => {
      await app.interact?.(frame)
      startBring()
      const page = `https://${site}/poe2/build-guides/invented`
      add({ who: 'me', text: page }, { page, wait: 'guide' })
      wentOutside()
      noButton()
      if (saved) {
        add(say({ key: 'bringNoButtonEnd' }), { wait: 'link' })
      }
      await pause()
    }
  })
}

export const withoutButton = told('maxroll.gg')
export const withoutButtonMobalytics = told('mobalytics.gg')
export const withoutButtonEnglish = told('maxroll.gg', 'en')
/** The saved page had no build either. */
export const savedWithoutBuild = told('maxroll.gg', 'pt', true)
