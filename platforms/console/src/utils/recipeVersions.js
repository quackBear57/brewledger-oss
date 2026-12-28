/** Versions of a recipe share a family: the id of the recipe the first version was made from. */
export const familyOf = (recipe) => recipe.family_id || recipe.id

export const recipeLabel = (recipe) => (recipe.version_name ? `${recipe.name} · ${recipe.version_name}` : recipe.name)

const newestFirst = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))

/** [{ id, latest, versions }] in the order each family first appears; versions are newest first. */
export function groupVersions(recipes) {
  const groups = new Map()
  for (const recipe of recipes) {
    const id = familyOf(recipe)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(recipe)
  }
  return [...groups].map(([id, members]) => {
    const versions = [...members].sort(newestFirst)
    return { id, latest: versions[0], versions }
  })
}
