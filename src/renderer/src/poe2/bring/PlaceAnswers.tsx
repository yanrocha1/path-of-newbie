import { useKeptBuilds } from '../build/kept-builds'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { askLevel, backToBefore, endBring, nameOf, takeNewOne } from './bring-flow'
import { tell } from './bring-parts'
import { useBring } from './bring-state'
import { once } from './one-answer'

const use = (): void => {
  tell('placeUse')
  askLevel()
}
const keep = once(async (): Promise<void> => {
  tell('placeKeep')
  await backToBefore()
})
const takeNew = once(async (): Promise<void> => {
  tell('placeTake')
  await takeNewOne()
})

/** A new build beside the one they had: both are kept whatever they answer. */
export function PlaceAnswers(): React.JSX.Element {
  const { t } = useText()
  return (
    <>
      <div className="bring-answers">
        <Button kind="main" onClick={use}>
          {t('placeUse')}
        </Button>
        <Button onClick={() => void keep()}>{t('placeKeep')}</Button>
      </div>
      <p className="muted">{t('placeNote')}</p>
    </>
  )
}

export function KeptAnswers(): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="bring-answers">
      <Button kind="main" onClick={endBring}>
        {t('placeGoOn')}
      </Button>
      <Button onClick={() => void takeNew()}>{t('placeTake')}</Button>
    </div>
  )
}

/** The way back to the build that was in use, while it is there. */
export function BackToBefore(): React.JSX.Element | null {
  const { t } = useText()
  const before = useBring((state) => state.before)
  const build = useKeptBuilds(({ kept }) => kept.find(({ id }) => id === before))
  return build && !build.current ? (
    <Button kind="word" onClick={() => void keep()}>
      {t('placeBack', { build: nameOf(build) })}
    </Button>
  ) : null
}
