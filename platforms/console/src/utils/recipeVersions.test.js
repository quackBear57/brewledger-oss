import { expect, it } from 'vitest'
import { groupVersions, recipeLabel } from './recipeVersions'

it('groups versions with the recipe they came from, newest first, even if that recipe is gone', () => {
  const v1 = { id: 'a', name: 'Juicy', created_at: '2026-01-01' }
  const v2 = { id: 'b', name: 'Juicy', family_id: 'a', created_at: '2026-02-01' }
  const v3 = { id: 'c', name: 'Juicy', family_id: 'a', created_at: '2026-03-01' }
  const other = { id: 'd', name: 'Porter', created_at: '2026-01-05' }
  expect(groupVersions([v1, other, v3, v2])).toEqual([
    { id: 'a', latest: v3, versions: [v3, v2, v1] },
    { id: 'd', latest: other, versions: [other] }
  ])
  expect(groupVersions([v2, v3])[0].versions).toEqual([v3, v2])
})

it('adds the version to the name when there is one', () => {
  expect(recipeLabel({ name: 'Juicy' })).toBe('Juicy')
  expect(recipeLabel({ name: 'Juicy', version_name: 'v0.2' })).toBe('Juicy · v0.2')
})
