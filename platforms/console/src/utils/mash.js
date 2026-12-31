/** Heat capacity of grain relative to water. */
const GRAIN_HEAT = 0.4

/** Water density is per quart and pound in US units, per litre and kilogram in metric. */
export const MASH_UNITS = {
  us: { density: 2.055, perVolume: 4, boiling: 212 },
  metric: { density: 0.985, perVolume: 1, boiling: 100 }
}

/**
 * Strike water for a single infusion mash. Give either `waterVolume` (gal or L) or `ratio`
 * (qt/lb or L/kg); the other is worked out.
 */
export function strikeWater({ units, grainWeight, waterVolume, ratio, grainTemp, mashTemp, heatLoss = 0 }) {
  const { density, perVolume } = MASH_UNITS[units]
  const volumeRatio = ratio ?? (waterVolume * perVolume) / grainWeight
  const weightRatio = volumeRatio * density
  const target = mashTemp + heatLoss
  return {
    volume: (grainWeight * volumeRatio) / perVolume,
    volumeRatio,
    weightRatio,
    temperature: (GRAIN_HEAT / weightRatio) * (target - grainTemp) + target
  }
}
