import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import { AdjustHere, CopiedHere } from '../copied-item/CopiedHere'
import { checkCloser, useCopiedItem } from '../copied-item/copied-item-store'
import { CopiedListOver } from '../copied-list/CopiedList'
import { ManyCopied } from '../copied-list/ManyCopied'
import { useLastCopied } from '../copied-item/last-copied'
import { useItemHere } from '../copied-item/use-item-here'
import { useShowsWhole } from '../copied-item/whole-beside'
import { useText } from '../i18n/use-text'
import { AskAll } from '../leveling/AskAll'
import { useLeveling } from '../leveling/leveling-store'
import { openSettings } from '../settings/settings-place'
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
  // Closed, the app no longer looks for it.
  const isOpen = useCopiedItem(({ state }) => copied !== null && state?.card?.id === copied.id)
  const isBeside = useBothSides()
  const whole = isBeside && view && here && !view.example ? copiedHere(view, here) : null
  useShowsWhole(whole?.id ?? null)
  const fallen = useFallenHelp()
  const asks = useLeveling(({ plan }) => plan?.asks === true || plan?.saidAll === true)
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
        adjust: copied && isOpen && <AdjustHere card={copied} />,
        many: <ManyCopied />,
        manyOpen: <CopiedListOver />
      })}
      whole={whole && <CopiedHere card={whole} isBrief />}
      fallen={view.example ? null : fallen}
      asks={asks && !view.example ? <AskAll /> : null}
      time={
        view.example ? null : (
          <>
            <PlayTime />
            <PathMark />
            <LastMap />
          </>
        )
      }
      tools={[
        { symbol: 'bell', name: texts.t('noticesLast'), onPress: () => openSettings('notices') },
        {
          symbol: 'secondScreen',
          name: label,
          onPress: () => void changeWindows({ name: 'second', value: true })
        }
      ]}
    />
  ) : null
}
