import { useEffect, useState } from 'react'
import { Globe } from 'lucide-react'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import type { Poe2BroughtBuild } from '../../../../shared/poe2/build'
import { ClassSymbol } from '../art/ClassSymbol'
import { importBroughtBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { PanelRow } from '../screens/Panel'
import { OptionRow, RowIcon } from '../settings/rows'

/** The versions a guide's button gave, also those not chosen; pressing one brings it back. */
export function KeptBuilds(): React.JSX.Element | null {
  const { t } = useText()
  const [kept, setKept] = useState<readonly Poe2BroughtBuild[]>([])
  useEffect(() => {
    let shown = true
    window.api.poe2Build.listBrought().then(
      (list) => shown && setKept(list),
      (error: unknown) => console.error('[poe2] the builds from guides were not listed', error)
    )
    return () => {
      shown = false
    }
  }, [])
  return kept.length === 0 ? null : (
    <SettingsGroup title={t('bringKept')}>
      <OptionRow
        icon={<RowIcon icon={Globe} />}
        label={t('bringKeptRow')}
        text={t('bringKeptText')}
        below
      >
        <div className="poe2 settings-inset">
          <div className="panel-grid">
            {kept.map(({ id, name, className, ascendancy, site, points }) => (
              <PanelRow
                key={id}
                icon={
                  <ClassSymbol character={{ className: className ?? '', ascendancy }} size={26} />
                }
                title={name}
                text={[
                  ascendancy ?? className,
                  t(points === 1 ? 'bringPoint' : 'bringPoints', { n: points }),
                  site
                ]
                  .filter(Boolean)
                  .join(' \u00b7 ')}
                end="arrow"
                onPress={() => void importBroughtBuild(id)}
              />
            ))}
          </div>
        </div>
      </OptionRow>
    </SettingsGroup>
  )
}
