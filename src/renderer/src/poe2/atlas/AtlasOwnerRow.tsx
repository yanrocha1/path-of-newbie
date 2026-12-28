import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import {
  chooseAtlas,
  keepAtlasApart,
  startEmptyAtlas,
  useAtlasId,
  useAtlasStore
} from './atlas-store'
import { useAlikeAtlases, useAtlasTwins, useIsAtlasGuessed, useOthersAlike } from './atlas-in-doubt'
import { AtlasGameQuestion } from './AtlasGameQuestion'
import { isUsedAtlas, type KeptAtlas } from './atlas-whose'

function useOwnerEntry(): (atlas: KeptAtlas) => string {
  const { t, l } = useText()
  const locale = l({ pt: 'pt-BR', en: 'en-US' })
  return ({ label, trees, level, at }) =>
    [
      label || t('atlasOwnerUnnamed'),
      ...(level === undefined ? [] : [t('atlasOwnerLevel', { n: level })]),
      t('atlasOwnerPoints', {
        n: Object.values(trees).reduce((sum, { placed }) => sum + placed.length, 0)
      }),
      ...(at ? [t('atlasOwnerChanged', { date: new Date(at).toLocaleDateString(locale) })] : [])
    ].join(' · ')
}

function OwnerList({ ids, onDone }: { ids: readonly string[]; onDone: () => void }) {
  const { t } = useText()
  const entry = useOwnerEntry()
  const current = useAtlasId()
  const atlases = useAtlasStore((state) => state.atlases)
  return (
    <>
      <p className="muted">{t('atlasOwnerHelp')}</p>
      <div className="named-points">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === current}
            onClick={() => {
              chooseAtlas(id)
              onDone()
            }}
          >
            {entry(atlases[id]!)}
          </button>
        ))}
      </div>
      <div className="buttons">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            startEmptyAtlas()
            onDone()
          }}
        >
          {t('atlasOwnerNew')}
        </button>
      </div>
    </>
  )
}

/** In place of the Atlas until it is answered: mixing two characters would lose points. */
export function AtlasTwinQuestion(): React.JSX.Element {
  const { t } = useText()
  const entry = useOwnerEntry()
  const twins = useAtlasTwins()
  const atlases = useAtlasStore((state) => state.atlases)
  return (
    <section className="atlas-gate" aria-label={t('atlasTwinTitle')}>
      <h2>{t('atlasTwinTitle')}</h2>
      <p>{t('atlasTwinWhy')}</p>
      <p className="muted">{t('atlasTwinHelp')}</p>
      <div className="buttons">
        {twins.map((id) => (
          <button key={id} type="button" className="secondary" onClick={() => chooseAtlas(id)}>
            {t('atlasTwinYes', { name: entry(atlases[id]!) })}
          </button>
        ))}
        <button type="button" className="quiet" onClick={startEmptyAtlas}>
          {t('atlasTwinNo')}
        </button>
      </div>
    </section>
  )
}

/** This build's file can only have another name: its empty Atlas must not look like lost points. */
export function AtlasAlikeOffer(): React.JSX.Element {
  const { t } = useText()
  const entry = useOwnerEntry()
  const alike = useAlikeAtlases()
  const atlases = useAtlasStore((state) => state.atlases)
  if (alike.length === 0) {
    return <AtlasGameQuestion />
  }
  return (
    <section className="atlas-gate" aria-label={t('atlasAlikeTitle')}>
      <h2>{t('atlasAlikeTitle')}</h2>
      <p>{t('atlasAlikeWhy')}</p>
      <div className="buttons">
        {alike.map((id) => (
          <button key={id} type="button" className="secondary" onClick={() => chooseAtlas(id)}>
            {t('atlasAlikeYes', { name: entry(atlases[id]!) })}
          </button>
        ))}
        <button type="button" className="quiet" onClick={keepAtlasApart}>
          {t('atlasAlikeNo')}
        </button>
      </div>
    </section>
  )
}

/** Whose points these are. The person corrects it when it is not right. */
export function AtlasOwnerRow(): React.JSX.Element | null {
  const { t } = useText()
  const { open, close } = useDialog()
  const id = useAtlasId()
  const label = useAtlasStore((state) => state.atlases[id]?.label)
  const isGuessed = useIsAtlasGuessed()
  const others = useOthersAlike()
  const atlases = useAtlasStore((state) => state.atlases)
  if (!label) {
    return null
  }
  const choose = (ids: readonly string[]): void =>
    open({ title: t('atlasOwnerTitle'), body: <OwnerList ids={ids} onDone={close} /> })
  return (
    <p className="muted atlas-owner">
      {t(isGuessed ? 'atlasOwnerGuessed' : 'atlasOwner', { name: label })}{' '}
      {isGuessed ? (
        <>
          <button
            type="button"
            className="action"
            onClick={() => (others.length > 0 ? choose(others) : startEmptyAtlas())}
          >
            {t('atlasOwnerNotSame')}
          </button>{' '}
        </>
      ) : null}
      <button
        type="button"
        className="action"
        onClick={() =>
          choose(Object.keys(atlases).filter((one) => one === id || isUsedAtlas(atlases[one]!)))
        }
      >
        {t('atlasOwnerChange')}
      </button>
    </p>
  )
}
