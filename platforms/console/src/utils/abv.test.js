import { describe, expect, it } from 'vitest'
import { apparentAttenuation, calculateAbv, calculateAbvAlternate, formatAbv, platoToGravity } from './abv'

describe('abv', () => {
  it('calculates to two decimals', () => {
    expect(calculateAbv(1.05, 1.01)).toBe(5.25)
    expect(calculateAbv(1.012, 1.012)).toBe(0)
  })

  it('always shows two decimals', () => {
    expect(formatAbv(5.2)).toBe('5.20%')
    expect(formatAbv(5.25)).toBe('5.25%')
    expect(formatAbv(0)).toBe('0.00%')
  })

  it('shows a dash when there is no target', () => {
    expect(formatAbv(null)).toBe('—')
    expect(formatAbv('')).toBe('—')
  })
})

it('calculates ABV with the alternate formula', () => {
  expect(calculateAbvAlternate(1.05, 1.01)).toBe(5.34)
  expect(calculateAbvAlternate(1.1, 1.02)).toBeGreaterThan(calculateAbv(1.1, 1.02))
})

it('converts Plato to specific gravity', () => {
  expect(platoToGravity(0)).toBe(1)
  expect(platoToGravity(12)).toBeCloseTo(1.0484, 4)
  expect(platoToGravity(20)).toBeCloseTo(1.083, 3)
})

it('calculates apparent attenuation', () => {
  expect(apparentAttenuation(1.05, 1.01)).toBe(80)
})
