import { useText } from '../i18n/use-text'
import { noteLossSeen, useAtlasStore } from './atlas-store'

/** What went wrong with the points kept on this PC. */
export function AtlasNotices(): React.JSX.Element {
  const { t } = useText()
  const saved = useAtlasStore((state) => state.saved)
  const isNewLoss = useAtlasStore((state) => state.hasDamaged && state.lossSeen !== true)
  return (
    <>
      {isNewLoss ? (
        <div role="alert">
          <p className="loss">{t('atlasDamaged')}</p>
          <button type="button" className="action" onClick={noteLossSeen}>
            {t('atlasDamagedSeen')}
          </button>
        </div>
      ) : null}
      {saved ? null : (
        <p className="loss" role="alert">
          {t('atlasNotSaved')}
        </p>
      )}
    </>
  )
}
