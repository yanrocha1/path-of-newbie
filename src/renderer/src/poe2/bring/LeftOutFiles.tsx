import {
  guideKey,
  guideNameOf,
  layOut,
  pickOfClass,
  pickOfGuide,
  type LeftOutWhy
} from '../../../../shared/poe2/build'
import { useText, type TextKey } from '../i18n/use-text'
import { Button } from '../system/Button'
import { pickPart, sayOneGuide } from './bring-parts'
import { useBring } from './bring-state'

const WHY: Record<LeftOutWhy, TextKey> = {
  broken: 'outBroken',
  'not-build': 'outNotBuild',
  'too-large': 'outTooLarge',
  again: 'outAgain',
  zip: 'outZip',
  program: 'outProgram',
  many: 'outMany'
}

/** What is not in the build that would be made, each file by its name with one sentence of why. */
export function LeftOutFiles(): React.JSX.Element | null {
  const { t } = useText()
  const { tray, out, said, picked } = useBring()
  const { others, apart, left, isByName } = layOut(tray, { said, picked })
  if (out.length + others.length + apart.length === 0) {
    return null
  }
  const classes = [...new Set(others.flatMap(({ className }) => className ?? []))]
  return (
    <section className="parts parts-left" aria-label={t('outTitle')}>
      <ul role="status">
        {others.map(({ id, name, file, className }) => (
          <li key={id}>
            <b>{file || name}</b> {t('outClass', { name: className ?? '' })}
          </li>
        ))}
        {apart.map((one) => (
          <li key={one.id}>
            <b>{one.file || one.name}</b>{' '}
            {isByName
              ? t('outPerhapsGuide')
              : guideNameOf(one)
                ? t('outGuide', { name: guideNameOf(one) })
                : t('outOtherGuide')}
          </li>
        ))}
        {out.map(({ name, why }, at) => (
          <li key={`${at} ${name}`}>
            <b>{name || t('outUnnamed')}</b> {t(WHY[why])}
          </li>
        ))}
      </ul>
      {classes.map((name) => (
        <Button key={name} kind="word" onClick={() => pickPart(pickOfClass(name))}>
          {t('outPlay', { name })}
        </Button>
      ))}
      {left.map(([first]) => (
        <Button key={first!.id} kind="word" onClick={() => pickPart(pickOfGuide(guideKey(first!)))}>
          {guideNameOf(first!)
            ? t('outUseGuide', { name: guideNameOf(first!) })
            : t('outUseOtherGuide')}
        </Button>
      ))}
      {isByName ? (
        <Button kind="word" onClick={sayOneGuide}>
          {t('partsAllSame')}
        </Button>
      ) : null}
    </section>
  )
}
