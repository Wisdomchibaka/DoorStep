import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutFingerprint, groupCheckoutLines } from '../lib/checkout-quote.ts'

const line = (overrides = {}) => ({
  id:'line-1',productId:'product-1',variantId:null,shopId:'shop-1',shopName:'Shop One',
  title:'Maize',variantLabel:null,quantity:2,unitPrice:1500,available:true,...overrides
})

test('groups orders by shop and calculates product subtotals', () => {
  const groups = groupCheckoutLines([line(),line({id:'line-2',quantity:3,unitPrice:500}),
    line({id:'line-3',shopId:'shop-2',shopName:'Shop Two',quantity:1,unitPrice:2000})])
  assert.equal(groups.length,2)
  assert.equal(groups[0].subtotal,4500)
  assert.equal(groups[0].canCheckout,true)
  assert.equal(groups[1].subtotal,2000)
})

test('unavailable items prevent checkout for their shop', () => {
  const groups = groupCheckoutLines([line(),line({id:'line-2',available:false})])
  assert.equal(groups[0].canCheckout,false)
  assert.equal(groupCheckoutLines([line({shopId:''})])[0].canCheckout,false)
})

test('quote fingerprint is order independent and changes with quantity, price or variant', () => {
  const first = line(), second = line({id:'line-2',productId:'product-2'})
  const quote = checkoutFingerprint([first,second])
  assert.equal(quote,checkoutFingerprint([second,first]))
  for (const changed of [{quantity:3},{unitPrice:1600},{variantId:'variant-1'}])
    assert.notEqual(quote,checkoutFingerprint([line(changed),second]))
})
