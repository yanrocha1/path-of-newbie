import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { Button } from '../system/Button'
import { chooseAtlas, useAtlasId, useAtlasStore, useRouteLabel } from './atlas-store'
import { isUsedAtlas, type KeptAtlas } from './atlas-whose'
import { useLeague } from './game-in-atlas'
import { setOtherLeague, setSameLeague } from './other-league'

function useOwnerEntry(): (atlas: KeptAtlas) => string {
  const { t, l } = useText()
  const locale = l({ pt: 'pt-BR', en: 'en-US' })
  return ({ label, level, at }) =>
    [
      label || t('atlasOwnerUnnamed'),
      ...(level === undefined ? [] : [t('atlasOwnerLevel', { n: level })]),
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
    </>
  )
}

/** Whose points and route these are. The person corrects it when it is not right. */
export function AtlasOwnerRow(): React.JSX.Element | null {
  const { t } = useText()
  const { open, close } = useDialog()
  const id = useAtlasId()
  const name = useRouteLabel()
  const { id: ofLeague, others, isShared, isAlone } = useLeague()
  const atlases = useAtlasStore((state) => state.atlases)
  if (!name) {
    return null
  }
  // The ones of the league show here already.
  const isHere = (one: string): boolean => ofLeague === id && others.includes(one)
  const ids = Object.keys(atlases).filter(
    (one) => one === id || (isUsedAtlas(atlases[one]!) && !isHere(one))
  )
  return (
    <div className="mr-line mr-quiet">
      <p>{t(isShared ? 'atlasOwnerAll' : 'atlasOwner', { name })}</p>
      {ids.length > 1 ? (
        <Button
          kind="word"
          onClick={() =>
            open({ title: t('atlasOwnerTitle'), body: <OwnerList ids={ids} onDone={close} /> })
          }
        >
          {t('atlasOwnerChange')}
        </Button>
      ) : null}
      {isShared ? (
        <Button kind="word" onClick={setOtherLeague}>
          {t('atlasOtherLeague')}
        </Button>
      ) : isAlone ? (
        <Button kind="word" onClick={setSameLeague}>
          {t('atlasSameLeague')}
        </Button>
      ) : null}
    </div>
  )
}
