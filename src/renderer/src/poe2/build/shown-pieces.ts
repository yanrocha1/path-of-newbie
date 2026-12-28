import { useMemo } from 'react'
import { gemsIn } from '../../../../shared/poe2/build/build-view'
import { EXAMPLE_GEMS } from '../data/example-build'
import type { TipSubject } from '../game-tip/tip-view'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { ImageName } from '../shell/item-images'
import { useAuthorNotes } from './author-notes'
import { useBuild } from './current-build'
import { gemImage } from './gem-look'

export type ShownGem = {
  id: string
  name: string
  image: ImageName | null
  /** Null when the file does not say it. */
  level: number | null
  quality: number
  enabled: boolean
  supports: readonly string[]
  pointable: boolean
  givenBy?: 'item' | 'ascendancy'
}

/** A gem or a support as the person reads it. `english` is the app's key: pictures, colours and
 *  calculated numbers go by it. */
export type NamedGem = {
  english: string
  name: string
  image: ImageName | null
  tip: TipSubject
}

export type ShownGemTips = Omit<ShownGem, 'supports'> & NamedGem & { supports: readonly NamedGem[] }

const EXAMPLE_SHOWN: readonly ShownGem[] = EXAMPLE_GEMS.map((gem) => ({
  ...gem,
  enabled: true,
  supports: gem.supports.map((support) => support.name),
  pointable: true
}))

export function useShownGems(): readonly ShownGemTips[] {
  const { t } = useText()
  const words = useGameWords()
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const skillSetId = useBuild((state) => state.selection?.skillSetId)
  const notes = useAuthorNotes()
  return useMemo(() => {
    const shown = (gem: ShownGem): ShownGemTips => ({
      ...gem,
      english: gem.name,
      name: words.name('gems', gem.name),
      supports: gem.supports.map((support) => ({
        english: support,
        name: words.name('gems', support),
        image: gemImage(support),
        tip: { kind: 'gem', name: support, author: notes('gem', support, gem.name) }
      })),
      tip: {
        kind: 'gem',
        name: gem.name,
        level: gem.level,
        quality: gem.quality,
        supports: gem.supports,
        author: notes('gem', gem.name),
        ...(gem.givenBy && { givenBy: gem.givenBy }),
        ...(gem.enabled ? { worn: true } : { note: t('gemOff') })
      }
    })
    if (source !== 'build') {
      return EXAMPLE_SHOWN.map(shown)
    }
    if (!build || skillSetId === undefined) {
      return []
    }
    return gemsIn(build, skillSetId).map((gem) =>
      shown({
        ...gem,
        level: build.source.kind === 'planner' ? null : gem.level,
        image: gemImage(gem.name),
        pointable: skillSetId === build.sets.activeSkillSetId
      })
    )
  }, [source, build, skillSetId, notes, t, words])
}
