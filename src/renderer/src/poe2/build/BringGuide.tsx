import { useState } from 'react'
import { useText, type TextKey } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon, type IconName } from '../shell/Icon'
import { GUIDE_NAMES, type GuideSite } from './guide-links'
import '../styles/poe2-bring.css'

type Source = GuideSite | 'program' | 'pobbin'

/** A small drawing of what to look for: a page with its button, a file, or this app. */
type Figure =
  | { on: 'page'; button?: string; corner?: boolean }
  | { on: 'thing'; icon: IconName; name: string }
type Step = { text: TextKey; figure: Figure }

const FILE: Step = {
  text: 'guideBring',
  figure: { on: 'thing', icon: 'download', name: '.build' }
}
const PASTE: Step = { text: 'guidePaste', figure: { on: 'thing', icon: 'copy', name: 'Ctrl+V' } }

const STEPS: Record<Source, readonly Step[]> = {
  maxroll: [
    { text: 'guideMaxroll1', figure: { on: 'page', corner: true } },
    { text: 'guideMaxroll2', figure: { on: 'page', button: 'Export Build Planner (GGG)' } },
    FILE
  ],
  mobalytics: [
    { text: 'guideMobalytics1', figure: { on: 'page', button: 'Build Planner Export' } },
    { text: 'guideMobalytics2', figure: { on: 'page', button: 'Download Build File' } },
    FILE
  ],
  program: [
    { text: 'guideProgram1', figure: { on: 'page', button: 'Import/Export Build' } },
    { text: 'guideProgram2', figure: { on: 'page', button: 'Generate' } },
    PASTE
  ],
  pobbin: [
    { text: 'guidePobbin1', figure: { on: 'thing', icon: 'browser', name: 'pobb.in/…' } },
    PASTE
  ]
}

function Drawing({ figure }: { figure: Figure }): React.JSX.Element {
  return figure.on === 'page' ? (
    <span className="figure page" aria-hidden>
      <i />
      <i />
      {figure.corner ? <em /> : null}
      {figure.button ? <b>{figure.button}</b> : null}
    </span>
  ) : (
    <span className="figure" aria-hidden>
      <Icon name={figure.icon} size={26} />
      <b>{figure.name}</b>
    </span>
  )
}

function Steps({ source }: { source: Source }): React.JSX.Element {
  const { t } = useText()
  const hasFile = source === 'maxroll' || source === 'mobalytics'
  return (
    <>
      <ol className="bring-steps">
        {STEPS[source].map(({ text, figure }) => (
          <li key={text}>
            <Drawing figure={figure} />
            <p>{t(text)}</p>
          </li>
        ))}
      </ol>
      {hasFile ? (
        <p className="muted">
          {t('guideFolder')} {t('guideOld')}
        </p>
      ) : null}
    </>
  )
}

/** For a link the app does not open: how to bring that guide's build, and a way to the guide. */
export function GuideFound(props: { site: GuideSite; url: string }): React.JSX.Element {
  const { t } = useText()
  return (
    <section className="bring-guide" aria-label={GUIDE_NAMES[props.site]}>
      <p role="status">{t('guideNotOpened')}</p>
      <Steps source={props.site} />
      <button type="button" className="secondary" onClick={() => openOutside(props.url)}>
        <Icon name="browser" />
        {t('guideOpen', { site: GUIDE_NAMES[props.site] })}
      </button>
    </section>
  )
}

/** How to bring a build from each place people find them. */
export function BringGuide(): React.JSX.Element {
  const { t } = useText()
  const [source, setSource] = useState<Source>('maxroll')
  const names: Record<Source, string> = {
    ...GUIDE_NAMES,
    program: t('guideProgram'),
    pobbin: 'pobb.in'
  }
  return (
    <section className="bring-guide" aria-label={t('guideTitle')}>
      <div className="bring-sources" role="group" aria-label={t('guideSites')}>
        {(Object.keys(STEPS) as Source[]).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === source}
            onClick={() => setSource(one)}
          >
            {names[one]}
          </button>
        ))}
      </div>
      <Steps source={source} />
    </section>
  )
}
