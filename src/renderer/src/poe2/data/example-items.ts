import type { Localized } from '../i18n/use-text'
import type { ImageName } from '../shell/item-images'

export type BuildItem = {
  slot: Localized
  name: string
  image: ImageName | 'lifeFlask' | 'manaFlask' | 'charm' | 'locked'
  brief: Localized
  mods: readonly Localized[]
}

const text = (pt: string, en: string): Localized => ({ pt, en })
const item = (
  slot: Localized,
  name: string,
  image: BuildItem['image'],
  brief: Localized,
  ...mods: Localized[]
): BuildItem => ({ slot, name, image, brief, mods })

const RING = text('Anel 1', 'Ring 1')
const BODY = text('Peitoral', 'Body armour')

/** Example data: replaced by the build engine. */
export const EXAMPLE_ITEMS = {
  wand: item(
    text('Arma', 'Weapon'),
    'Attuned Wand',
    'Attuned_Wand',
    text('+42% de dano mágico', '+42% spell damage'),
    text('+42% de dano de feitiços', '+42% spell damage'),
    text('+52 de mana máxima', '+52 maximum mana'),
    text('+12 de inteligência', '+12 intelligence')
  ),
  focus: item(
    text('Foco', 'Focus'),
    'Oracular Focus',
    'Oracular_Focus',
    text('+68 de escudo', '+68 shield'),
    text('+68 de escudo de energia máximo', '+68 maximum energy shield'),
    text('+18% de resistência a dano de fogo', '+18% fire resistance'),
    text('+15 de inteligência', '+15 intelligence')
  ),
  helmet: item(
    text('Elmo', 'Helmet'),
    'Magus Tiara',
    'Magus_Tiara',
    text('+62 de escudo', '+62 shield'),
    text('+62 de escudo de energia máximo', '+62 maximum energy shield'),
    text('+22% de resistência a dano elétrico', '+22% lightning resistance'),
    text('+35 de mana máxima', '+35 maximum mana')
  ),
  vileRobe: item(
    BODY,
    'Vile Robe',
    'Vile_Robe',
    text('+24% de fogo', '+24% fire'),
    text('+24% de resistência a dano de fogo', '+24% fire resistance'),
    text('+18 de escudo de energia máximo', '+18 maximum energy shield'),
    text('+15% de escudo de energia', '+15% energy shield')
  ),
  gloves: item(
    text('Luvas', 'Gloves'),
    'Adorned Gloves',
    'Adorned_Gloves',
    text('+48 de vida', '+48 life'),
    text('+48 de vida máxima', '+48 maximum life'),
    text('+18% de resistência a dano de frio', '+18% cold resistance')
  ),
  boots: item(
    text('Botas', 'Boots'),
    'Elaborate Sandals',
    'Elaborate_Sandals',
    text('+25% de movimento', '+25% movement'),
    text('+25% de velocidade de movimento', '+25% movement speed'),
    text('+32 de escudo de energia máximo', '+32 maximum energy shield'),
    text('+17% de resistência a dano de fogo', '+17% fire resistance')
  ),
  belt: item(
    text('Cinto', 'Belt'),
    'Fine Belt',
    'Fine_Belt',
    text('+86 de vida', '+86 life'),
    text('2 espaços de charm', '2 charm slots'),
    text('Frascos ganham 0,3 carga por segundo', 'Flasks gain 0.3 charges per second'),
    text('+86 de vida máxima', '+86 maximum life'),
    text('+16 de força', '+16 strength')
  ),
  amulet: item(
    text('Amuleto', 'Amulet'),
    'Solar Amulet',
    'Solar_Amulet',
    text('+15 de inteligência', '+15 intelligence'),
    text('+10 de Spirit', '+10 Spirit'),
    text('+15 de inteligência', '+15 intelligence'),
    text('+36 de mana máxima', '+36 maximum mana'),
    text('+18% de resistência a dano de caos', '+18% chaos resistance')
  ),
  ring1: item(
    RING,
    'Sapphire Ring',
    'Sapphire_Ring',
    text('+20% de frio', '+20% cold'),
    text('+20% de resistência a dano de frio', '+20% cold resistance'),
    text('+45 de mana máxima', '+45 maximum mana'),
    text('+24 de vida máxima', '+24 maximum life')
  ),
  ring2: item(
    text('Anel 2', 'Ring 2'),
    'Sapphire Ring',
    'Sapphire_Ring',
    text('+24% elétrico', '+24% lightning'),
    text('+22% de resistência a dano de frio', '+22% cold resistance'),
    text('+24% de resistência a dano elétrico', '+24% lightning resistance'),
    text('+16 de destreza', '+16 dexterity')
  ),
  lifeFlask: item(
    text('Frasco de vida', 'Life flask'),
    'Ultimate Life Flask',
    'lifeFlask',
    text('+20% recuperado', '+20% recovered'),
    text('20% de aumento da quantidade recuperada', '20% increased amount recovered')
  ),
  manaFlask: item(
    text('Frasco de mana', 'Mana flask'),
    'Ultimate Mana Flask',
    'manaFlask',
    text('+24% recuperado', '+24% recovered'),
    text('24% de aumento da quantidade recuperada', '24% increased amount recovered')
  ),
  charm1: item(
    text('Charm 1', 'Charm 1'),
    'Thawing Charm',
    'charm',
    text('Evita congelamento', 'Prevents freeze'),
    text('Imunidade a congelamento durante o efeito', 'Immune to freeze during effect')
  ),
  charm2: item(
    text('Charm 2', 'Charm 2'),
    'Antidote Charm',
    'charm',
    text('Evita veneno', 'Prevents poison'),
    text('Imunidade a veneno durante o efeito', 'Immune to poison during effect')
  ),
  charm3: item(
    text('Charm 3', 'Charm 3'),
    'Charm 3',
    'locked',
    text('Requer outro cinto', 'Needs another belt'),
    text('Seu cinto tem dois espaços.', 'Your belt has two slots.')
  ),
  altarRobe: item(
    BODY,
    'Altar Robe',
    'Altar_Robe',
    text('+12% de fogo', '+12% fire'),
    text('+12% de resistência a dano de fogo', '+12% fire resistance'),
    text('+88 de escudo de energia máximo', '+88 maximum energy shield'),
    text('+91% de escudo de energia', '+91% energy shield')
  ),
  amethystRing: item(
    RING,
    'Amethyst Ring',
    'Amethyst_Ring',
    text('+28% de caos', '+28% chaos'),
    text('+10% de resistência a dano de caos', '+10% chaos resistance'),
    text('+18% de resistência a dano de caos', '+18% chaos resistance'),
    text('+14% de resistência a dano de frio', '+14% cold resistance'),
    text('+45 de mana máxima', '+45 maximum mana'),
    text('+24 de vida máxima', '+24 maximum life')
  )
} as const satisfies Record<string, BuildItem>

export type ItemId = keyof typeof EXAMPLE_ITEMS
