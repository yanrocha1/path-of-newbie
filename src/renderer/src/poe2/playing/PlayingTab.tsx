import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import { CopiedHere } from '../copied-item/CopiedHere'
import { checkCloser } from '../copied-item/copied-item-store'
import { CopiedListOver } from '../copied-list/CopiedList'
import { ManyCopied } from '../copied-list/ManyCopied'
import { useLastCopied } from '../copied-item/last-copied'
import { useItemHere } from '../copied-item/use-item-here'
import { useShowsWhole } from '../copied-item/whole-beside'
import { useText } from '../i18n/use-text'
import { openSettings } from '../settings/settings-place'
import { Icon } from '../shell/Icon'
import { PathMark } from '../paths/PathMark'
import { useBothSides } from '../shell/use-chat-visible'
import { useTreeArt } from '../tree/use-tree-art'
import { useTreeData } from '../tree/use-tree-data'
import { changeWindows } from '../windows/windows-store'
import { copiedHere } from './PlayingCopied'
import { useFallenHelp } from './Fallen'
import { LastMap } from './LastMap'
import { PlayingPanel } from './PlayingPanel'
import { PlayTime } from './PlayTime'
import { usePlaying } from './use-playing'

export function PlayingTab(): React.JSX.Element | null {
  const texts = useText()
  const { view, act } = usePlaying()
  const version: Poe2TreeVersion | null = view?.tree?.version ?? null
  const tree = useTreeData(version)
  const art = useTreeArt(version)
  const copied = useLastCopied((state) => state.card)
  const here = useItemHere()
  const isBeside = useBothSides()
  const whole = isBeside && view && here && !view.example ? copiedHere(view, here) : null
  useShowsWhole(whole?.id ?? null)
  const fallen = useFallenHelp()
  const label = texts.t('playOtherWindow')
  return view ? (
    <PlayingPanel
      view={view}
      texts={texts}
      act={act}
      tree={version ? tree : undefined}
      art={art}
      copied={copied}
      {...(!view.example && {
        onCheck: checkCloser,
        many: <ManyCopied />,
        manyOpen: <CopiedListOver />
      })}
      whole={whole && <CopiedHere card={whole} isBrief />}
      fallen={view.example ? null : fallen}
      time={
        view.example ? null : (
          <>
            <PlayTime />
            <PathMark />
            <LastMap />
          </>
        )
      }
      tools={
        <>
          <button
            type="button"
            className="pl-tool"
            aria-label={texts.t('noticesLast')}
            title={texts.t('noticesLast')}
            onClick={() => openSettings('notices')}
          >
            <Icon name="bell" size={19} />
          </button>
          <button
            type="button"
            className="pl-tool"
            aria-label={label}
            title={label}
            onClick={() => void changeWindows({ name: 'second', value: true })}
          >
            <Icon name="secondScreen" size={19} />
          </button>
        </>
      }
    />
  ) : null
}
