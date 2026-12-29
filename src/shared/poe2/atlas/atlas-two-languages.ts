import type { AtlasPackage, AtlasPackagePoint } from './atlas-types'

/** The point with what it does as `said` has it, option by option. */
function pointSaid(point: AtlasPackagePoint, said: AtlasPackagePoint | undefined) {
  // Fewer lines would lose some of what it does: the whole of it stays as it was.
  if (!said || said.effects.length < point.effects.length) {
    return point
  }
  const options = point.options.map((option) => {
    const same = said.options.find(({ id }) => id === option.id)
    return same && same.effects.length >= option.effects.length ? same : option
  })
  return {
    ...point,
    effects: said.effects,
    options,
    ...(said.requires ? { requires: said.requires } : {})
  }
}

/** The names of one language with what the points do in the other: what an option is called is
 *  already what it does. */
export function atlasInTwo(names: AtlasPackage, texts: AtlasPackage): AtlasPackage {
  if (names === texts || names.version !== texts.version) {
    return names
  }
  return {
    ...names,
    textLanguage: texts.language,
    trees: names.trees.map((tree) => {
      const said = texts.trees.find(({ id }) => id === tree.id)?.nodes
      return {
        ...tree,
        nodes: Object.fromEntries(
          Object.entries(tree.nodes).map(([id, point]) => [id, pointSaid(point, said?.[id])])
        )
      }
    })
  }
}
