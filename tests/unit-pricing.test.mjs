import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateUnitPrice } from '../lib/unit-pricing.ts'

const tiers = [
  { min_qty: 20, price_mwk: 23000 },
  { min_qty: 30, price_mwk: 21000 }
]

test('uses the base price below the first bulk threshold', () => {
  assert.equal(calculateUnitPrice(25000, 5, tiers), 25000)
  assert.equal(calculateUnitPrice(25000, 19, tiers), 25000)
})

test('reproduces the maize bag subtotal at the bulk threshold', () => {
  assert.equal(calculateUnitPrice(25000, 20, tiers) * 20, 460000)
})

test('selects the highest eligible tier regardless of input order', () => {
  assert.equal(calculateUnitPrice(25000, 30, tiers), 21000)
  assert.equal(calculateUnitPrice(25000, 29, [...tiers].reverse()), 23000)
})

test('applies promotions after the tier price', () => {
  assert.equal(calculateUnitPrice(25000, 20, tiers, 10), 20700)
  assert.equal(calculateUnitPrice(25000, 5, tiers, 10), 22500)
})

test('uses the selected variant base when no tier applies', () => {
  assert.equal(calculateUnitPrice(28000, 5, tiers), 28000)
  assert.equal(calculateUnitPrice(28000, 20, tiers), 23000)
})
