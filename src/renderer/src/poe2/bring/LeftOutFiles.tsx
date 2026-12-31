import {
  layOut,
  pickOfClass,
  pickOfGuide,
  titleOfGuide,
  type LeftOutWhy
} from '../../../../shared/poe2/build'
import { useText, type TextKey } from '../i18n/use-text'
import { Button } from '../system/Button'
import { pickPart } from './bring-parts'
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
  const { others, apart } = layOut(tray, { said, picked })
  if (out.length + others.length + apart.length === 0) {
    return null
  }
  const classes = [...new Set(others.flatMap(({ className }) => className ?? []))]
  const guides = [...new Set(apart.map(({ guide }) => guide))]
  const titled = guides.filter((guide) => titleOfGuide(guide) !== '')
  return (
    <section className="parts parts-left" aria-label={t('outTitle')}>
      <ul role="status">
        {others.map(({ id, name, file, className }) => (
          <li key={id}>
            <b>{file || name}</b> {t('outClass', { name: className ?? '' })}
          </li>
        ))}
        {apart.map(({ id, name, file, guide }) => (
          <li key={id}>
            <b>{file || name}</b>{' '}
            {titleOfGuide(guide)
              ? t('outGuide', { name: titleOfGuide(guide) })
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
      {guides.map((guide) => (
        <Button key={guide} kind="word" onClick={() => pickPart(pickOfGuide(guide))}>
          {titled.includes(guide)
            ? t('outUseGuide', { name: titleOfGuide(guide) })
            : t('outUseOtherGuide')}
        </Button>
      ))}
    </section>
  )
}
