import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { PANEL_WIDTH } from '../../../../shared/poe2/windows/panel-place'
import { nowOf, tabsOf, type PanelTab } from '../../../../shared/poe2/windows/panel-now'
import { useAppAlive } from '../glance/use-app-alive'
import { act } from '../glance/MiniNotice'
import { textsIn, type Poe2Texts, type TextKey } from '../i18n/texts'
import { useEachMinute } from '../last-values/use-each-minute'
import { Icon, type IconName } from '../shell/Icon'
import { Button } from '../system/Button'
import { Engraving } from '../system/Engraving'
import { AtlasPoint, PanelNow } from './PanelNow'
import { PanelItems } from './PanelItems'
import { PanelRates } from './PanelRates'
import { PanelCampaign } from './PanelSteps'

const PanelTree = lazy(async () => ({ default: (await import('./PanelTree')).PanelTree }))

const LOOKS: Record<PanelTab, { symbol: IconName; name: TextKey }> = {
  now: { symbol: 'target', name: 'panelTabNow' },
  tree: { symbol: 'tree', name: 'tree' },
  campaign: { symbol: 'flag', name: 'panelTabCampaign' },
  atlas: { symbol: 'atlas', name: 'panelTabAtlas' },
  items: { symbol: 'list', name: 'panelTabItems' }
}

/** Main follows the mouse from here on: the window is never activated, so Windows cannot move it. */
function useGrip(
  how: 'move' | 'size'
): Pick<
  React.ComponentProps<'div'>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
> {
  const isHeld = useRef(false)
  const drop = (): void => {
    if (isHeld.current) {
      isHeld.current = false
      act({ name: 'panel-drop' })
    }
  }
  return {
    onPointerDown: (event) => {
      const { target, currentTarget, button, pointerId } = event
      if (button === 0 && !(target instanceof Element && target.closest('button'))) {
        currentTarget.setPointerCapture(pointerId)
        isHeld.current = true
        act({ name: 'panel-hold', how })
      }
    },
    onPointerMove: () => {
      if (isHeld.current) {
        act({ name: 'panel-pull' })
      }
    },
    onPointerUp: drop,
    onPointerCancel: drop
  }
}

/** What the app has to say that cannot wait for it to be opened. */
function Notices({ view, texts }: { view: GlanceView; texts: Poe2Texts }): React.ReactNode {
  const { t } = texts
  const { snapshot } = view
  const said: TextKey | null =
    snapshot?.chat.status === 'needs-you'
      ? 'winNeedsYou'
      : snapshot?.build === 'choose'
        ? 'winBuildChoose'
        : snapshot?.build === 'updated'
          ? 'winBuildUpdated'
          : null
  return said ? (
    <div className="pn-notice" role="status">
      <p>{t(said)}</p>
      {said === 'winBuildUpdated' ? null : (
        <Button kind="word" onClick={() => act({ name: 'open-app' })}>
          {t('winOpenApp')}
        </Button>
      )}
    </div>
  ) : null
}

/** Only they know it, and the answer serves the whole app. */
function CampaignAsk({ texts }: { texts: Poe2Texts }): React.JSX.Element {
  const { t } = texts
  const say = (answer: 'done' | 'not-yet') => () => act({ name: 'playing-campaign', answer })
  return (
    <div className="pn-notice" data-asks role="group" aria-label={t('campaignAsk')}>
      <p>{t('panelCampaignAsk')}</p>
      <span>
        <Button onClick={say('done')}>{t('levelAskYes')}</Button>
        <Button onClick={say('not-yet')}>{t('campaignNotYet')}</Button>
      </span>
    </div>
  )
}

/** Larger or smaller with the window, as a picture of it. */
function useZoom(): number {
  const [width, setWidth] = useState(PANEL_WIDTH)
  useEffect(() => {
    const look = (): void => setWidth(document.documentElement.clientWidth || PANEL_WIDTH)
    look()
    addEventListener('resize', look)
    return () => removeEventListener('resize', look)
  }, [])
  return width / PANEL_WIDTH
}

/** The one window over the game: what to do now, and a tab for each thing that serves at this moment. */
export function PanelWindow(props: GlanceView & { zoom?: number }): React.JSX.Element | null {
  const { snapshot, panel, language, shortcut } = props
  const texts = textsIn(language)
  const { t } = texts
  const isAlive = useAppAlive()
  useEachMinute()
  const own = useZoom()
  const [asked, setAsked] = useState<PanelTab>('now')
  const move = useGrip('move')
  const size = useGrip('size')
  if (!panel || !isAlive) {
    return null
  }
  const tabs = tabsOf(snapshot, {
    copies: panel.copies,
    some: panel.last !== null || panel.before.length > 0
  })
  const open = tabs.includes(asked) ? asked : 'now'
  const playing = snapshot?.playing
  const report = snapshot?.panel
  return (
    <div
      className="poe2 panel-window"
      lang={language === 'pt' ? 'pt-BR' : 'en'}
      style={{ zoom: props.zoom ?? own, opacity: props.opacity / 100 }}
    >
      <Engraving />
      <header className="pn-top" title={t('panelMove')} {...move}>
        <nav aria-label={t('panelOn')}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              aria-current={tab === open ? 'page' : undefined}
              onClick={() => setAsked(tab)}
            >
              <Icon name={LOOKS[tab].symbol} inherit size={18} />
              {t(LOOKS[tab].name)}
            </button>
          ))}
        </nav>
      </header>
      <Notices view={props} texts={texts} />
      {report?.asksCampaign ? <CampaignAsk texts={texts} /> : null}
      <main data-tab={open}>
        <Suspense fallback={null}>
          {open === 'now' ? (
            <PanelNow now={nowOf(snapshot)} snapshot={snapshot} texts={texts} onOpen={setAsked} />
          ) : open === 'tree' && playing?.tree ? (
            <PanelTree view={playing} tree={playing.tree} texts={texts} />
          ) : open === 'campaign' && report?.act ? (
            <PanelCampaign act={report.act} who={playing?.who ?? ''} texts={texts} />
          ) : open === 'atlas' && report?.atlas ? (
            <AtlasPoint atlas={report.atlas} texts={texts} />
          ) : (
            <PanelItems
              view={panel}
              copied={props.copied ?? props.lastCopied}
              playing={playing ?? null}
              texts={texts}
            />
          )}
        </Suspense>
      </main>
      <PanelRates rates={panel.rates} shortcut={shortcut} texts={texts} />
      <div className="pn-size" title={t('panelSize')} {...size} />
    </div>
  )
}
