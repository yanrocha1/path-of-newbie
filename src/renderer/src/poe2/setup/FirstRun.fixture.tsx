// The first run from its first screen, with a made-up person, build and guide: nothing leaves this PC.
import { resolvePobBuildLink } from '../../../../shared/poe2/build/build-site-links'
import type {
  Poe2BroughtNews,
  Poe2Build,
  Poe2BuildApi,
  Poe2BuildErrorCode,
  Poe2BuildImportResult
} from '../../../../shared/poe2/build'
import { closeBring } from '../bring/bring-store'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { Full, pause, prepare } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { updatePreferences, type Poe2Language } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'

const VERSIONS = ['Começo', 'Meio do caminho', 'Fim'] as const
const BUILD = bigBuild as unknown as Poe2Build
const refused = (code: Poe2BuildErrorCode): Poe2BuildImportResult => ({
  ok: false,
  error: { code }
})

const GUIDE = `<body style="margin:0;font:16px/1.6 sans-serif;color:#d8dde6;background:#1c2430">
<div style="padding:26px 34px"><h1>Bruxa do Brejo</h1><p>Guia inventado, só para esta foto.</p>
${VERSIONS.map((name, at) => `<p><button data-give="${at}" style="padding:10px 16px">Build Planner Export: ${name}</button></p>`).join('')}
<p style="max-width:52ch">Solte o feitiço, dê dois passos para trás e deixe o brejo fazer o resto.</p>
</div><script>onclick=e=>{const g=e.target.dataset?.give;if(g)parent.postMessage({give:Number(g)},'*')}</script></body>`

/** What a script that walks the first run may do in the place of the site and of the network. */
type Pretend = {
  give: (version: number) => void
  fail: (code: Poe2BuildErrorCode) => void
  linkFails: Poe2BuildErrorCode | null
  openedOutside: string[]
}

function pretendGuide(withoutAi: boolean): Pretend {
  const agents = withoutAi ? [] : ['opencode', 'codex']
  Reflect.set(window.api, 'preflight', {
    ...window.api.preflight,
    refreshAgents: async () => ({ agents }),
    detectAgents: async () => agents
  })
  let tell: (news: Poe2BroughtNews) => void = () => {}
  let current: Poe2Build | null = null
  const kept = new Map<string, number>()
  const take = async (): Promise<Poe2BuildImportResult> => {
    await new Promise((done) => setTimeout(done, 120))
    current = BUILD
    return { ok: true, build: BUILD }
  }
  const pretend: Pretend = {
    give: (version) => {
      kept.set(String(version), Date.now())
      tell({ id: String(version) })
    },
    fail: (error) => tell({ error }),
    linkFails: null,
    openedOutside: []
  }
  const build: Partial<Poe2BuildApi> = {
    getCurrent: async () => current,
    importLink: async (link) => {
      try {
        resolvePobBuildLink(link)
      } catch {
        return refused('link-not-accepted')
      }
      return pretend.linkFails ? refused(pretend.linkFails) : take()
    },
    importCode: async () => refused('invalid-code'),
    importFile: take,
    importDropped: async (_name, text) => (text.startsWith('{') ? take() : refused('bad-file')),
    listBrought: async () =>
      [...kept]
        .toSorted(([, one], [, other]) => other - one)
        .map(([id, at]) => ({
          id,
          at,
          site: 'mobalytics.gg',
          name: `Bruxa do Brejo: ${VERSIONS[Number(id)]}`,
          file: '',
          guide: 'mobalytics.gg/poe-2/builds/bruxa-do-brejo',
          fileLevel: [1, 20, 60][Number(id)] ?? null,
          nameLevel: null,
          lastLevel: null,
          className: 'Witch',
          ascendancy: 'Lich',
          points: 40 * (Number(id) + 1),
          gems: 6
        })),
    importBrought: take,
    joinParts: take,
    onBrought: (callback) => {
      tell = callback
      return () => {}
    }
  }
  pretendAlso({ poe2Build: build })
  Reflect.set(window.api, 'shell', {
    ...window.api.shell,
    openUrl: async (url: string) => void pretend.openedOutside.push(url)
  })
  return pretend
}

/** Outside Electron a `<webview>` is an empty box: the made-up guide goes inside it. */
function showGuideInPages(): void {
  new MutationObserver(() => {
    for (const page of document.querySelectorAll('webview:empty')) {
      const site = document.createElement('iframe')
      site.srcdoc = GUIDE
      site.style.cssText = 'width:100%;height:100%;border:0'
      page.append(site)
      setTimeout(() => page.dispatchEvent(new Event('did-stop-loading')), 60)
    }
  }).observe(document.body, { childList: true, subtree: true })
}

const firstRun = (language: Poe2Language, withoutAi: boolean): ReturnType<typeof defineFixture> => {
  const begin = (): Pretend => {
    prepare({ over: 'first-use', character: 'none', language, withoutAi, card: null })
    const pretend = pretendGuide(withoutAi)
    updatePreferences({ asksName: true, nickname: '', aiLater: false })
    closeBring()
    return pretend
  }
  return defineFixture({
    setup: () => {
      const pretend = begin()
      showGuideInPages()
      window.addEventListener('message', ({ data }: MessageEvent<{ give?: number }>) => {
        if (typeof data?.give === 'number') {
          pretend.give(data.give)
        }
      })
      Object.assign(window, { pretend })
    },
    interact: pause,
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const portuguese = firstRun('pt', false)
export const english = firstRun('en', false)
export const nothingInstalled = firstRun('pt', true)
