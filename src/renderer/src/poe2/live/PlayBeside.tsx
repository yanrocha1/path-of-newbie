import { startBring } from '../bring/bring-store'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { openSettings } from '../settings/settings-place'
import { Icon } from '../shell/Icon'
import { chooseGameFolder, useLive } from './live-store'
import { folderMayHelp, seenWords } from './live-words'
import { useLacksBuild, useShownBuild } from './played'
import { besideTold, useBeside, useBesideUntold } from './play-beside'

/** That the app plays along: what it reads and where to turn it off, while the person was not told,
 *  and whom it saw in the game, or what to do for it to see. */
function PlaysAlong(): React.JSX.Element {
  const text = useText()
  const { t } = text
  const live = useLive(({ state }) => state)
  const copied = useCopiedItem(({ state }) => state)
  const { follow, copy, site } = useBesideUntold()
  const build = useShownBuild()
  const lacksBuild = useLacksBuild()
  const isUntold = follow || copy || site
  const isOfAnother = Boolean(live?.on && live.character && !live.isSupposed && lacksBuild)
  const title = t(isUntold ? 'besideTitle' : 'besideOn')
  return (
    <section className="status-notice" aria-label={title}>
      <Icon name={isUntold ? 'overview' : 'accept'} size={32} />
      <div>
        <h2>{title}</h2>
        {isUntold ? (
          <p>
            {follow || copy ? (
              <>
                {t(follow && copy ? 'besideBoth' : follow ? 'besideFollow' : 'besideCopy')}{' '}
                {t('besideOff')}
              </>
            ) : (
              t('besideSiteOnly')
            )}{' '}
            <button
              type="button"
              className="beside-link"
              onClick={() => openSettings(follow ? 'character' : 'general')}
            >
              {t('besideSettings')}
            </button>
            .{site && (follow || copy) ? <> {t('besideSite')}</> : null}
          </p>
        ) : null}
        {live?.on ? <p role="status">{seenWords(text, live, build)}</p> : null}
        {isOfAnother ? <p>{t('besideOtherBuild')}</p> : null}
        {copied?.on && copied.broken ? <p>{t('setCopiedBroken')}</p> : null}
        {copied?.on && !copied.broken && !isUntold ? <p>{t('bringNextCopy')}</p> : null}
      </div>
      <div className="campaign-answers">
        {live?.on && folderMayHelp(live) ? (
          <button type="button" className="primary" onClick={() => void chooseGameFolder()}>
            {t('liveChooseFolder')}
          </button>
        ) : null}
        {isOfAnother ? (
          <button
            type="button"
            className="primary"
            onClick={() => {
              besideTold()
              startBring()
            }}
          >
            {t('besideBring')}
          </button>
        ) : null}
        <button type="button" className="secondary" onClick={besideTold}>
          {t('changedOk')}
        </button>
      </div>
    </section>
  )
}

/** Among the app's notices, so it is beside Playing and at the top of the conversation, once: to who
 *  updates the app, and after the person turns one of them on. */
export function PlayBesideNotice(): React.JSX.Element | null {
  const turnedOn = useBeside((state) => state.turnedOn)
  const { follow, copy, site } = useBesideUntold()
  const isAnyOn = useIsAnyOn()
  return follow || copy || site || (turnedOn && isAnyOn) ? (
    <div className="panel-notice beside">
      <PlaysAlong />
    </div>
  ) : null
}

function useIsAnyOn(): boolean {
  const follows = useLive(({ state }) => state?.on === true)
  const copies = useCopiedItem(({ state }) => state?.on === true)
  return follows || copies
}
