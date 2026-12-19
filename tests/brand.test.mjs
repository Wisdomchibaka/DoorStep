import test from 'node:test'
import assert from 'node:assert/strict'
import { displayShopName, displayShopText } from '../lib/brand.ts'

test('displays the platform warehouse with the updated brand', () => {
  assert.equal(displayShopName('Doorstep Warehouse'), 'DoorStep Warehouse')
  assert.equal(displayShopText('Doorstep Warehouse', 'Doorstep’s wholesale supply'), 'DoorStep’s wholesale supply')
})

test('preserves other shop names and descriptions', () => {
  assert.equal(displayShopName('Local Market'), 'Local Market')
  assert.equal(displayShopText('Local Market', 'Doorstep delivery available'), 'Doorstep delivery available')
})
