import { useText } from '../i18n/use-text'
import { Block } from '../system/Block'
import { Button } from '../system/Button'
import { GUIDE_BUTTONS } from '../build/guide-links'
import { openGuideSite } from './bring-guide'

/** For who has no files yet: where they are, in three steps. The site opens in the person's own browser,
 *  and only when they press. */
export function GuideSteps(): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="guide-steps">
      <Block title={t('stepsTitle')}>
        <ol>
          <li>{t('stepsOpen')}</li>
          <li>{t('stepsPress', { button: GUIDE_BUTTONS.maxroll[0] })}</li>
          <li>{t('stepsDrop')}</li>
        </ol>
        <div className="parts-end">
          <Button symbol="openOutside" onClick={openGuideSite}>
            {t('stepsGo')}
          </Button>
          <p>{t('stepsNote')}</p>
        </div>
      </Block>
    </div>
  )
}
