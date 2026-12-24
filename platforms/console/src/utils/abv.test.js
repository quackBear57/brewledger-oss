import { describe, it, expect } from 'vitest'
import { calculateAbv, formatAbv } from './abv'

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
