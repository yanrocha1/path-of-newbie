import { OWN_SIZE } from '../pictures/own-size'

const files = import.meta.glob<string>('../assets/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

const urls = new Map(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])
)

const IMAGE_NAMES = [
  'Adorned_Gloves',
  'Altar_Robe',
  'Amethyst_Ring',
  'Attuned_Wand',
  'Chaos_Attunement',
  'Contagion',
  'Controlled_Destruction',
  'Convalescence',
  'Despair',
  'Elaborate_Sandals',
  'Essence_Drain',
  'Fine_Belt',
  'Heightened_Curse',
  'Magnified_Area_II',
  'Magus_Tiara',
  'Oracular_Focus',
  'Prolonged_Duration_II',
  'Rapid_Casting_II',
  'Sapphire_Ring',
  'Second_Wind_III',
  'Solar_Amulet',
  'Vile_Robe',
  'Withering_Presence'
] as const

export type ImageName = (typeof IMAGE_NAMES)[number]

const BY_GAME_NAME: ReadonlyMap<string, ImageName> = new Map(
  IMAGE_NAMES.map((name) => [name.replaceAll('_', ' '), name])
)

/** The drawing of the item or gem with exactly this name in the game, or none. */
export function imageNamed(name: string): ImageName | null {
  return BY_GAME_NAME.get(name) ?? null
}

export function assetUrl(file: string): string {
  return urls.get(file) ?? ''
}

/** Without a size, the place it sits in decides. */
export function ItemImage({ name, size }: { name: ImageName; size?: number }): React.JSX.Element {
  return <img width={size} height={size} alt="" src={assetUrl(`${name}.webp`)} style={OWN_SIZE} />
}
