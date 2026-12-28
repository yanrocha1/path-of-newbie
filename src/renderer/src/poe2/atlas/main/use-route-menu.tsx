import { useState } from 'react'
import type { AtlasPackage, AtlasPlan } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { useDialog } from '../../shell/dialog'
import { AtlasPlanImport } from '../AtlasPlanImport'
import { changeAtlas } from '../atlas-progress'
import { isRecommended, useRecommended } from '../atlas-recommended'
import { followRecommended } from '../atlas-routes'
import { ApartLines, pointsApart } from '../OptionsApart'
import { copyPlan } from '../copy-plan'
import { useAtlasWords } from '../use-atlas-words'
import type { MenuEntry } from './MainMenu'
import type { MainAtlas } from './use-main-atlas'

/** What can be done with the route in use, and whether the last copy went well. */
export function useRouteMenu(props: {
  atlas: MainAtlas
  file: AtlasPackage
  onDraw: () => void
  onBuild: () => void
  onOpen: (id: number) => void
}): { readonly entries: readonly MenuEntry[]; readonly copied: 'yes' | 'no' | null } {
  const { t } = useText()
  const { open, close } = useDialog()
  const { planTitle } = useAtlasWords()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const recommended = useRecommended()
  const [copy, setCopy] = useState<{ of: AtlasPlan; went: boolean } | null>(null)
  const { atlas, file, onDraw, onBuild, onOpen } = props
  const { tree, plan, placed, parts, options, numbers } = atlas
  const about = { tree, progress: { placed, options }, parts }
  const apart = pointsApart(about).length
  const entry = (isThere: unknown, label: string, run: () => void): readonly MenuEntry[] =>
    isThere ? [{ label, run }] : []
  const entries = [
    ...entry(apart > 0, t('atlasApartCount', { n: apart }), () =>
      open({
        title: t('atlasOptionApart'),
        body: (
          <ApartLines
            {...about}
            numbers={numbers}
            onOpen={(id) => {
              close()
              onOpen(id)
            }}
          />
        )
      })
    ),
    ...entry(recommended && !(plan && isRecommended(plan)), t('atlasUseRecommended'), () =>
      followRecommended(tree.id)
    ),
    ...file.routes
      .filter((route) => route.tree === tree.id)
      .map(({ name, parts: ready }) => ({
        label: `${t('atlasReadyPlan')}: ${planTitle({ name, origin: 'package' })}`,
        run: () =>
          changeAtlas(tree.id, {
            plan: { tree: tree.id, name, origin: 'package', parts: ready },
            passed: []
          })
      })),
    ...entry(
      file.segments.some((segment) => segment.tree === tree.id),
      t('atlasFromBuild'),
      onBuild
    ),
    ...entry(true, t(plan ? 'atlasEditPlan' : 'atlasBuildPlan'), onDraw),
    ...entry(true, t('atlasImport'), () =>
      open({ title: t('atlasImport'), body: <AtlasPlanImport tree={tree} onDone={close} /> })
    ),
    ...(plan
      ? [
          {
            label: t('atlasCopyPlan'),
            run: () =>
              void copyPlan(tree, plan, parts, { placed, options }, spoilers).then((went) =>
                setCopy({ of: plan, went })
              )
          },
          {
            label: t('atlasRemovePlan'),
            run: () => changeAtlas(tree.id, { plan: null, passed: [] })
          }
        ]
      : []),
    ...entry(placed.length > 0, t('atlasRestart'), () =>
      changeAtlas(tree.id, { placed: [], options: {}, passed: [] })
    )
  ]
  return { entries, copied: copy && copy.of === plan ? (copy.went ? 'yes' : 'no') : null }
}
