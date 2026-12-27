// Invented items of every kind nobody wears, written the way the game copies them, in both languages.
export const item = (...sections: (readonly string[])[]): string =>
  sections.map((lines) => lines.join('\r\n')).join('\r\n--------\r\n')

export const inEnglish = (
  itemClass: string,
  rarity: string,
  ...names: string[]
): readonly string[] => [`Item Class: ${itemClass}`, `Rarity: ${rarity}`, ...names]
export const inPortuguese = (
  itemClass: string,
  rarity: string,
  ...names: string[]
): readonly string[] => [`Classe do Item: ${itemClass}`, `Raridade: ${rarity}`, ...names]

export type Both = { readonly en: string; readonly pt: string }
