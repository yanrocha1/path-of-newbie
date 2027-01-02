import { lazy } from 'react'
import type { GlanceSnapshot } from '../../../../shared/poe2/windows/glance'
import type {
  PanelAlso,
  PanelNow as Now,
  PanelTab
} from '../../../../shared/poe2/windows/panel-now'
import type { PanelStep } from '../../../../shared/poe2/windows/panel-report'
import { GameArtImage } from '../art/game-art/GameArtImage'
import { hasGameArt } from '../art/game-art/game-art'
import { act } from '../glance/MiniNotice'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { NextSet } from '../playing/NextSet'
import { Icon, type IconName } from '../shell/Icon'
import { Button } from '../system/Button'
import { StepFigure, StepRow } from './PanelSteps'

// Who opens the window for the prices does not pay for the drawings of a tree.
const PanelTree = lazy(async () => ({ default: (await import('./PanelTree')).PanelTree }))
const PanelAtlasMap = lazy(async () => ({
  default: (await import('./PanelAtlasMap')).PanelAtlasMap
}))

const MOST_LINES = 3

/** Why it is the one to do before the others. */
const DUE: Record<PanelStep['look']['kind'], TextKey> = {
  bonus: 'panelDueBonus',
  gem: 'panelDueGem',
  support: 'panelDueGem',
  piece: 'panelDuePiece',
  ascendancy: 'levelNext',
  points: 'levelNext',
  flask: 'levelNext'
}

function OneStep(props: {
  now: Extract<Now, { is: 'must' | 'step' }>
  who: string
  texts: Poe2Texts
}): React.JSX.Element {
  const { now, who, texts } = props
  const { t } = texts
  const { step, after } = now
  return (
    <>
      <div className="pn-big" data-due={now.is === 'must' || undefined}>
        <StepFigure step={step} who={who} large />
        <p className="pn-above">{t(now.is === 'must' ? DUE[step.look.kind] : 'levelNext')}</p>
        <h1>{step.name}</h1>
        {step.note ? <p className="pn-line">{step.note}</p> : null}
        <Button onClick={() => act({ name: 'playing-step-done', step: step.id })}>
          {step.did}
        </Button>
      </div>
      {after.length > 0 ? (
        <section className="pn-then">
          <p className="pn-quiet">{t('panelThen')}</p>
          <ul className="pn-steps">
            {after.map((one) => (
              <StepRow key={one.id} step={one} who={who} texts={texts} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

/** The other thing to do, in one line: pressed, it opens its own tab. */
function AlsoLine(props: {
  also: PanelAlso
  who: string
  texts: Poe2Texts
  onOpen: (tab: PanelTab) => void
}): React.JSX.Element {
  const { also, who, texts, onOpen } = props
  const { t } = texts
  const isAtlas = also.is === 'atlas'
  const icon = isAtlas ? also.atlas.points.find(({ id }) => id === also.atlas.next)?.icon : null
  const art = { kind: 'icon', name: `atlas/${icon ?? ''}` } as const
  return (
    <button type="button" className="pn-also" data-is={also.is} onClick={() => onOpen(also.is)}>
      {isAtlas ? (
        <span className="pn-figure" aria-hidden="true">
          {hasGameArt(art) ? <GameArtImage layers={[{ art }]} size={35} /> : <Icon name="atlas" />}
        </span>
      ) : (
        <StepFigure step={also.step} who={who} />
      )}
      <span>
        <small>{t(isAtlas ? 'panelAtlasNext' : DUE[also.step.look.kind])}</small>
        <b lang={isAtlas ? also.atlas.language : undefined}>
          {isAtlas ? also.atlas.name : also.step.name}
        </b>
      </span>
    </button>
  )
}

/** Only words, with a symbol over them. */
function Said(props: {
  symbol: IconName
  above?: string
  title: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="pn-big">
      <span className="pn-figure" data-large aria-hidden="true">
        <Icon name={props.symbol} />
      </span>
      {props.above ? <p className="pn-above">{props.above}</p> : null}
      <h1>{props.title}</h1>
      {props.children}
    </div>
  )
}

/** The first tab: one big thing, and which one is chosen by `nowOf`. */
export function PanelNow(props: {
  now: Now
  snapshot: GlanceSnapshot | null
  texts: Poe2Texts
  onOpen: (tab: PanelTab) => void
}): React.JSX.Element | null {
  const { now, snapshot, texts, onOpen } = props
  const { t } = texts
  const playing = snapshot?.playing
  const openApp = <Button onClick={() => act({ name: 'open-app' })}>{t('winOpenApp')}</Button>
  switch (now.is) {
    case 'waiting':
      return <Said symbol="sync" title={t('winWaiting')} />
    case 'no-build':
      return (
        <Said symbol="build" title={t('winNoBuild')}>
          <p className="pn-line">{t('panelNoBuild')}</p>
          {openApp}
        </Said>
      )
    case 'who':
    case 'how-many':
      return (
        <Said symbol="tree" title={t(now.is === 'who' ? 'playWho' : 'playHowMany')}>
          <p className="pn-line">{t('panelSayInApp')}</p>
          {openApp}
        </Said>
      )
    case 'point': {
      const { next, tree, also } = now
      const [id] = tree.ahead
      return playing ? (
        <>
          <PanelTree view={playing} tree={tree} texts={texts} near />
          <div className="pn-words">
            <p className="pn-above">{t('panelPoint')}</p>
            <h1>{next.name}</h1>
            <NextSet next={next.sets} texts={texts} />
            {next.stats.slice(0, MOST_LINES).map((line) => (
              <p key={line} className="pn-line">
                {line}
              </p>
            ))}
            {tree.doubt ? (
              <p className="pn-line" data-doubt>
                {tree.doubt}
              </p>
            ) : null}
            {tree.markable && id !== undefined ? (
              <Button onClick={() => act({ name: 'playing-take', id })}>{t('playTook')}</Button>
            ) : null}
          </div>
          {also ? <AlsoLine also={also} who={playing.who} texts={texts} onOpen={onOpen} /> : null}
        </>
      ) : null
    }
    case 'must':
    case 'step':
      return <OneStep now={now} who={playing?.who ?? ''} texts={texts} />
    case 'atlas':
      return (
        <>
          <AtlasPoint atlas={now.atlas} texts={texts} />
          {now.lacksBuild ? (
            <button
              type="button"
              className="pn-also"
              data-is="build"
              onClick={() => act({ name: 'open-app' })}
            >
              <span className="pn-figure" aria-hidden="true">
                <Icon name="build" />
              </span>
              <span>
                <small>{t('panelNoBuildShort')}</small>
                <b>{t('panelBringBuild')}</b>
              </span>
            </button>
          ) : null}
        </>
      )
    case 'better':
      return (
        <Said symbol="improve" above={t('panelBetter')} title={now.better.name}>
          {now.better.line ? <p className="pn-line">{now.better.line}</p> : null}
        </Said>
      )
    case 'rest':
      return (
        <Said symbol="accept" title={t('panelRest')}>
          {now.soon ? (
            <div className="pn-soon">
              <p className="pn-quiet">{t('panelSoon', { n: now.soon.level })}</p>
              {now.soon.names.map((name) => (
                <b key={name}>{name}</b>
              ))}
            </div>
          ) : null}
        </Said>
      )
  }
}

/** The next point of the Atlas in its tree: the same in the first tab and in its own. */
export function AtlasPoint(props: {
  atlas: Extract<Now, { is: 'atlas' }>['atlas']
  texts: Poe2Texts
}): React.JSX.Element {
  const { atlas, texts } = props
  const { t } = texts
  return (
    <>
      <PanelAtlasMap atlas={atlas} texts={texts} />
      <div className="pn-words" lang={atlas.language}>
        <p className="pn-above" lang={texts.l({ pt: 'pt-BR', en: 'en' })}>
          {t('panelAtlasNext')}
        </p>
        <h1>{atlas.name}</h1>
        {atlas.line ? <p className="pn-line">{atlas.line}</p> : null}
      </div>
    </>
  )
}
