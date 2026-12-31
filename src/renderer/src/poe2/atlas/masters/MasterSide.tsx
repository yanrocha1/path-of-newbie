import { useState } from 'react'
import { textWithin } from '../../../../../shared/poe2/atlas'
import {
  orderOf,
  type Master,
  type MasterOption,
  type NextOption
} from '../../../../../shared/poe2/atlas-masters/atlas-masters'
import { useText } from '../../i18n/use-text'
import { useGameTextsLanguage } from '../../preferences/game-texts-language'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { Button } from '../../system/Button'
import { Switch } from '../../system/Switch'
import { AtlasNotices } from '../AtlasNotices'

const NO_MARKS = { placed: [], options: {} }

/** The effect in the game's own words; what tells of the story only says that it is there. */
function Effect({ option }: { option: MasterOption }): React.JSX.Element {
  const { t } = useText()
  const language = useGameTextsLanguage()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const lines = option.effects[language].map((one) => textWithin(one, spoilers))
  return (
    <>
      <ul className="mr-gives" lang={language === 'pt' ? 'pt-BR' : 'en'}>
        {lines.filter(Boolean).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {lines.includes('') ? <p className="mr-quiet">{t('mastersEffectSecret')}</p> : null}
    </>
  )
}

function Others({ master }: { master: Master }): React.JSX.Element {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const four = orderOf(master, NO_MARKS)
  return (
    <ul className="ma-others" aria-label={t('mastersOthersLabel')}>
      {master.options
        .filter((option) => !four.includes(option))
        .map((option) => {
          const name = textWithin(option.name, spoilers)
          return (
            <li key={option.id}>
              <b lang={name ? 'en' : undefined}>{name || t('atlasHiddenName')}</b>
              <small>{t('mastersRow', { n: option.row })}</small>
              <Effect option={option} />
            </li>
          )
        })}
    </ul>
  )
}

/** Beside the four: the whole effect of one, where it is in the game and the mark. */
export function MasterSide(props: {
  master: Master
  option: MasterOption
  next: NextOption | null
  has: boolean
  isRefused: boolean
  onMark: (has: boolean) => void
  onRefused: () => void
  onNext: () => void
  /** Hardly dies: only Doryani's order changes with it. */
  isStrong: boolean
  onStrong: (isStrong: boolean) => void
}): React.JSX.Element {
  const { t } = useText()
  const { master, option, next, has, onMark } = props
  const [isListed, setListed] = useState(false)
  const isNext = option.id === next?.option.id
  const { row } = option
  const other = next?.instead?.option?.name.text
  return (
    <div className="mr-column">
      <AtlasNotices />
      <section className="mr-part ma-open" aria-live="polite">
        <p className="mr-quiet">{t('mastersRowOf', { n: row, panel: master.panel })}</p>
        <h3 lang="en">{option.name.text}</h3>
        <Effect option={option} />
        {props.isRefused ? <p className="mr-quiet">{t('mastersLeftText')}</p> : null}
        {isNext && next.isFar ? <p className="mr-quiet">{t('mastersFar', { n: row })}</p> : null}
        {isNext && next.instead ? (
          <p className="mr-quiet">
            {other
              ? t('mastersSameRow', { n: row, name: other })
              : t('mastersSameRowLast', { n: row })}
          </p>
        ) : null}
        <div className="mr-line">
          <Button
            kind={isNext ? 'main' : 'plain'}
            symbol={has ? undefined : 'accept'}
            onClick={() => onMark(!has)}
          >
            {t(has ? 'mastersTakeOut' : 'mastersHas')}
          </Button>
          {isNext && next.instead ? (
            <Button kind="word" onClick={props.onRefused}>
              {t('mastersRefused')}
            </Button>
          ) : null}
          {next && !isNext ? (
            <Button kind="word" onClick={props.onNext}>
              {t('treeBackToNext')}
            </Button>
          ) : null}
        </div>
      </section>
      {master.id === 'doryani' ? (
        <p className="ma-strong">
          <Switch on={props.isStrong} aria-labelledby="ma-strong" onChange={props.onStrong} />
          <span id="ma-strong">{t('mastersStrong')}</span>
        </p>
      ) : null}
      <p className="mr-quiet">{t('mastersOneMap')}</p>
      <section className="mr-part ma-rest">
        <Button kind="word" aria-expanded={isListed} onClick={() => setListed(!isListed)}>
          {t(isListed ? 'atlasHideOthers' : 'mastersOthers')}
        </Button>
        {isListed ? <Others master={master} /> : null}
      </section>
    </div>
  )
}
