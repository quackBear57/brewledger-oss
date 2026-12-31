import { expect, it } from 'vitest'
import { strikeWater } from './mash'

const example = { units: 'us', grainWeight: 15.3, grainTemp: 70, mashTemp: 152, heatLoss: 2 }

it('matches the worked example', () => {
  const result = strikeWater({ ...example, waterVolume: 7.5 })
  expect(result.volumeRatio).toBeCloseTo(1.960784, 5)
  expect(result.weightRatio).toBeCloseTo(4.029412, 5)
  expect(Math.round(result.temperature)).toBe(162)
})

it('works out the volume from a ratio', () => {
  const result = strikeWater({ ...example, ratio: 30 / 15.3 })
  expect(result.volume).toBeCloseTo(7.5, 5)
  expect(Math.round(result.temperature)).toBe(162)
})

it('gives about the same answer in metric', () => {
  const result = strikeWater({ units: 'metric', grainWeight: 6.94, waterVolume: 28.39, grainTemp: 21.11, mashTemp: 66.67, heatLoss: 1.11 })
  expect(result.temperature * 1.8 + 32).toBeCloseTo(162.3, 0)
})
