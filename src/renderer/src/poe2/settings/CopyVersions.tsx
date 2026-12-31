import { useId } from 'react'
import type { CopyOpens } from '../../../../shared/poe2/windows/whole'
import { useText, type TextKey } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { useWindows } from '../windows/windows-store'
import { VersionPreview } from './VersionPreview'

const VERSIONS = [
  { opens: 'card', name: 'wholeCard', text: 'wholeCardText' },
  { opens: 'column', name: 'wholeColumn', text: 'wholeColumnText' },
  { opens: 'whole', name: 'wholeWhole', text: 'wholeWholeText' }
] as const satisfies readonly { opens: CopyOpens; name: TextKey; text: TextKey }[]
type Version = (typeof VERSIONS)[number]

function Large(props: { of: Version; onPick: () => void }): React.JSX.Element {
  const { of, onPick } = props
  const { t } = useText()
  const { close } = useDialog()
  const isChosen = useWindows(({ state }) => state?.whole.opens === of.opens)
  return (
    <div className="version-large">
      <VersionPreview opens={of.opens} />
      <footer>
        <p>{t(of.text)}</p>
        {isChosen ? (
          <p role="status">{t('wholeInUse')}</p>
        ) : (
          <Button
            kind="main"
            onClick={() => {
              onPick()
              close()
            }}
          >
            {t('wholeUse')}
          </Button>
        )}
      </footer>
    </div>
  )
}

/** The three answers to a copy, side by side, each as it is over the game. */
export function CopyVersions(props: {
  value: CopyOpens
  onChange: (value: CopyOpens) => void
}): React.JSX.Element {
  const { value, onChange } = props
  const { t } = useText()
  const { open } = useDialog()
  const group = useId()
  return (
    <div className="copy-versions" role="radiogroup" aria-label={t('wholeOpens')}>
      {VERSIONS.map((version) => {
        const { opens, name, text } = version
        const pick = (): void => onChange(opens)
        return (
          <div key={opens}>
            <VersionPreview opens={opens} />
            <label>
              <input
                type="radio"
                name={group}
                checked={value === opens}
                aria-label={t(name)}
                aria-describedby={`${group}-${opens}`}
                onChange={pick}
              />
              <span>
                <b>{t(name)}</b>
                <span className="po-setting-mark">
                  {value === opens ? <Icon name="accept" inherit size={14} /> : null}
                </span>
              </span>
              <span id={`${group}-${opens}`}>{t(text)}</span>
            </label>
            <Button
              kind="word"
              aria-label={`${t('wholeSeeLarge')}: ${t(name)}`}
              onClick={() => open({ title: t(name), body: <Large of={version} onPick={pick} /> })}
            >
              {t('wholeSeeLarge')}
            </Button>
          </div>
        )
      })}
    </div>
  )
}
