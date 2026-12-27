import { useEffect, useMemo, useState } from 'react'
import { END_RESISTANCE_PENALTY } from '../../../../shared/poe2/build/campaign-rewards'
import { usePlannerPlan } from '../build/author-notes'
import { askInConversation } from '../chat/ask-in-conversation'
import { useTipAnchor, useTipPiece } from '../game-tip/use-tip-anchor'
import { useText, type TextKey } from '../i18n/use-text'
import { useDrawer } from '../motion/use-drawer'
import { Icon } from '../shell/Icon'
import { lightChecked } from './check-light'
import { openCheckList, useCheckList } from './check-list'
import type { CheckNotice } from './check-notice'
import { goToChecked } from './go-to-checked'
import { useCampaignNow, useCheckNotices } from './use-check-notices'
import { useCheckUpNow } from './use-check-up'
import '../styles/poe2-check-up.css'

const BASIS_TEXT = {
  broken: 'checkBroken',
  missing: 'checkMissing',
  unsure: 'checkUnsure',
  advice: 'checkAdvice'
} as const satisfies Record<CheckNotice['basis'], TextKey>

/** One short sentence: what it means and its reserves are in the hint. */
function Notice(props: {
  notice: CheckNotice
  /** One of the first to do: its number, and why. */
  step?: number
  kept: boolean
  onKeep: () => void
  onPoint: (on: boolean) => void
}): React.JSX.Element {
  const { t } = useText()
  const { notice, step, kept, onPoint } = props
  const { title, text } = notice
  const type = t(BASIS_TEXT[notice.basis])
  const tip = useTipAnchor(
    useMemo(() => ({ kind: 'words', title, type, lines: [text] }) as const, [title, type, text]),
    { onClick: props.onKeep }
  )
  return (
    <li
      data-basis={notice.basis}
      // Not on enter: the page also scrolls under a still mouse, to what the person pressed.
      onPointerMove={(event) => event.pointerType === 'mouse' && onPoint(true)}
      onPointerLeave={() => onPoint(false)}
    >
      <button type="button" className="check-what" aria-pressed={kept} {...tip}>
        {step ? <strong className="check-step">{step}</strong> : null}
        <i>
          <Icon name={notice.icon} size={24} />
        </i>
        <span>
          {step ? null : <small className="check-basis">{type}</small>}
          <b>{title}</b>
          {step ? <small className="check-why">{notice.why}</small> : null}
        </span>
        {step ? <Icon name="arrow" size={18} /> : null}
      </button>
      <button
        type="button"
        className="check-ask"
        title={notice.question}
        aria-label={t('checkAskAbout', { what: notice.question })}
        onClick={() => askInConversation(notice.question)}
      >
        <Icon name="chat" size={16} />
        {step ? null : t('checkAsk')}
      </button>
    </li>
  )
}

/** Enough to begin with; the list is in the order of what to do first. */
const FIRST_STEPS = 3

/** Three steps, and the rest only for who asks. It is gone with the band, so it opens short again. */
function Steps(props: {
  notices: readonly CheckNotice[]
  kept: string | null
  onKeep: (key: string | null) => void
  onPoint: (key: string | null) => void
}): React.JSX.Element {
  const { t, n } = useText()
  const { notices, kept, onKeep, onPoint } = props
  const [isAll, setAll] = useState(false)
  const row = (notice: CheckNotice, step?: number): React.JSX.Element => (
    <Notice
      key={notice.key}
      notice={notice}
      step={step}
      kept={kept === notice.key}
      onKeep={() => {
        const isKept = kept === notice.key
        onKeep(isKept ? null : notice.key)
        if (!isKept) {
          goToChecked(notice)
        }
      }}
      onPoint={(isOn) => onPoint(isOn ? notice.key : null)}
    />
  )
  return (
    <>
      <ol>{notices.slice(0, FIRST_STEPS).map((notice, at) => row(notice, at + 1))}</ol>
      {isAll ? <ul>{notices.slice(FIRST_STEPS).map((notice) => row(notice))}</ul> : null}
      {notices.length > FIRST_STEPS ? (
        <button
          type="button"
          className="check-all"
          aria-expanded={isAll}
          onClick={() => setAll(!isAll)}
        >
          {isAll ? t('checkFewer') : t('checkAll', { n: n(notices.length) })}
        </button>
      ) : null}
    </>
  )
}

function CampaignNote(props: { penalty: number; isSure: boolean }): React.JSX.Element {
  const { penalty, isSure } = props
  const { t, n } = useText()
  const title = t('checkCampaignShort', { n: n(penalty) })
  const about = t(penalty === END_RESISTANCE_PENALTY ? 'checkCampaign' : 'checkCampaignPart', {
    n: n(penalty)
  })
  const text = isSure ? `${t('checkCampaignStill')} ${about}` : about
  const tip = useMemo(() => ({ kind: 'words', title, lines: [text] }) as const, [title, text])
  return (
    <p className="check-note">
      <span {...useTipPiece(tip)}>{title}</span>
    </p>
  )
}

/** The worst of them and how many there are; pressed, the first steps open under it. */
function Band(props: {
  notices: readonly CheckNotice[]
  open: boolean
  onOpen: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { notices, open } = props
  const [worst] = notices
  return (
    <button type="button" className="check-band" aria-expanded={open} onClick={props.onOpen}>
      <strong>{notices.length}</strong>
      <span className="check-title">{t('missingTitle')}</span>
      {worst && !open ? <b>{worst.title}</b> : null}
      <Icon name="arrow" size={18} />
    </button>
  )
}

/** As high as the band, so that nothing under it moves when the answer comes. */
function CheckUpComing(): React.JSX.Element {
  const { t } = useText()
  return (
    <section className="check-up" aria-label={t('missingTitle')}>
      <p className="check-fine check-coming" role="status">
        <span className="check-title">{t('missingTitle')}</span>
        <span>{t('calculating')}</span>
      </p>
    </section>
  )
}

/** What the build lacks. It only shows and lights: the answer belongs to the conversation. */
export function CheckUpPanel(): React.JSX.Element | null {
  const { t } = useText()
  const { checkUp, isComing } = useCheckUpNow()
  const notices = useCheckNotices()
  const campaign = useCampaignNow(checkUp)
  const open = useCheckList((state) => state.open)
  const { frame, drawer, isShown } = useDrawer(open, '.build')
  const [kept, setKept] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const shown = open ? notices : null
  const on = shown?.find(({ key }) => key === (pointed ?? kept))
  useEffect(() => lightChecked(on?.targets ?? []), [on])
  useEffect(() => () => lightChecked([]), [])
  // Nothing is lacking in a build whose file does not tell it all: that is said beside the pieces.
  const isPlanner = usePlannerPlan() !== null
  if (!isPlanner && isComing) {
    return <CheckUpComing />
  }
  if (isPlanner || !checkUp || !notices) {
    return null
  }
  const penalty = checkUp.facts.resistancePenalty
  const isFine = notices.length === 0
  return (
    <section
      ref={frame}
      className={`check-up ${isFine ? 'fine' : ''}`}
      aria-label={t('missingTitle')}
    >
      {isFine ? (
        <p className="check-fine">
          <Icon name="accept" size={20} />
          {t('checkFine')}
        </p>
      ) : (
        <Band notices={notices} open={open} onOpen={() => openCheckList(!open)} />
      )}
      {isShown || isFine ? (
        // Closing, it is only a picture on its way out.
        <div ref={drawer} className="check-drawer" inert={!open && !isFine}>
          <div>
            {isFine ? null : (
              <Steps notices={notices} kept={kept} onKeep={setKept} onPoint={setPointed} />
            )}
            {campaign !== 'over' && penalty > 0 ? (
              <CampaignNote penalty={penalty} isSure={campaign === 'still'} />
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
