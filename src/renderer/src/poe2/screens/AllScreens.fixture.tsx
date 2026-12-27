// Every screen with the same invented build: what one says, the others have to say too.
import { inApp } from '../playing/pretend-app.fixture-data'

export const build = inApp({ tab: 'build', level: 30 })
export const buildUnique = inApp({ tab: 'build', level: 30, unique: true })
export const buildEnglish = inApp({ tab: 'build', level: 30, language: 'en' })
export const buildList = inApp({ tab: 'build', level: 30, listOpen: true })
export const tree = inApp({ tab: 'tree', level: 30 })
export const atlas = inApp({ tab: 'atlas', level: 72 })
export const shop = inApp({ tab: 'shop', level: 30 })
/** No page is open: no site is ever asked for one here. */
export const web = inApp({ tab: 'web', level: 30 })
export const webWithoutBuild = inApp({ tab: 'web', character: 'none' })
export const buildWithoutBuild = inApp({ tab: 'build', character: 'none' })
export const treeWithoutBuild = inApp({ tab: 'tree', character: 'none' })
export const shopWithoutBuild = inApp({ tab: 'shop', character: 'none' })
export const playingWithoutBuild = inApp({ tab: 'playing', character: 'none' })
export const buildsWithoutBuild = inApp({ tab: 'builds', character: 'none' })
export const buildWithoutBuildEnglish = inApp({ tab: 'build', character: 'none', language: 'en' })
export const pasteGuide = inApp({
  tab: 'build',
  character: 'none',
  walk: ['Colar o link do guia']
})
export const shopEnglish = inApp({ tab: 'shop', level: 30, language: 'en' })
export const settings = inApp({ over: 'settings' })
export const firstUse = inApp({ over: 'first-use' })
export const firstUseEnglish = inApp({ over: 'first-use', language: 'en' })
export const newChat = inApp({ level: 30, chatting: true })
export const newChatEnglish = inApp({ level: 30, chatting: true, language: 'en' })
/** The first run without an AI on this PC, after these buttons. */
const setup = (...walk: readonly string[]) => inApp({ over: 'first-use', withoutAi: true, walk })
const NEXT = 'Continuar'
export const chooseLanguage = setup(NEXT)
export const chooseSpoilers = setup(NEXT, NEXT)
export const chooseAi = setup(NEXT, NEXT, NEXT)
export const connectAi = setup(NEXT, NEXT, NEXT, NEXT)
export const bringWithoutAi = setup(NEXT, NEXT, NEXT, 'Usar sem IA por agora')
export const readyWithoutAi = setup(NEXT, NEXT, NEXT, 'Usar sem IA por agora', NEXT)
export const withoutAi = inApp({ level: 30, withoutAi: true, chatting: true })
export const withoutAiEnglish = inApp({
  level: 30,
  withoutAi: true,
  chatting: true,
  language: 'en'
})
export const withoutAiChoosing = inApp({
  level: 30,
  withoutAi: true,
  chatting: true,
  walk: ['Escolher uma IA']
})
