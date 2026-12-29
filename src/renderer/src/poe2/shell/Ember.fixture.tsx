import { defineFixture } from '../../component-fixtures/component-fixture'
import { Ember } from './Ember'

const SIZES = [16, 18, 20, 24, 32, 48, 72]

export const sizes = defineFixture({
  render: () => (
    <div className="poe2 flex flex-col gap-6 p-6">
      {[false, true].map((moving) => (
        <div key={String(moving)} className="flex items-end gap-6">
          {SIZES.map((size) => (
            <Ember key={size} size={size} moving={moving} />
          ))}
        </div>
      ))}
    </div>
  )
})
