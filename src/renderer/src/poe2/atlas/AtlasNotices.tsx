import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { Notice } from '../system/Rows'
import { noteLossSeen, useAtlasStore } from './atlas-store'

/** What went wrong with the points kept on this PC. */
export function AtlasNotices(): React.JSX.Element {
  const { t } = useText()
  const saved = useAtlasStore((state) => state.saved)
  const isNewLoss = useAtlasStore((state) => state.hasDamaged && state.lossSeen !== true)
  return (
    <>
      {isNewLoss ? (
        <Notice
          tone="bad"
          title={t('atlasDamaged')}
          action={
            <Button kind="word" onClick={noteLossSeen}>
              {t('atlasDamagedSeen')}
            </Button>
          }
        />
      ) : null}
      {saved ? null : <Notice tone="bad" title={t('atlasNotSaved')} />}
    </>
  )
}
