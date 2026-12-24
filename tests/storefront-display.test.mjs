import test from 'node:test'
import assert from 'node:assert/strict'
import { displayCategoryName, shopBrandOptions, visibleProductCategories } from '../lib/storefront-display.ts'

test('normalizes legacy Destop category labels for display', () => {
  assert.equal(displayCategoryName('Destop'), 'Desktops')
  assert.equal(displayCategoryName('destop computers'), 'Desktops computers')
})

test('leaves other category labels unchanged', () => {
  assert.equal(displayCategoryName('Laptops'), 'Laptops')
})

test('keeps brand values out of the product category filters', () => {
  const categories = [
    {id:'1',name:'Laptops',sort_order:0},
    {id:'2',name:'Dell',sort_order:1},
    {id:'3',name:'HP',sort_order:2}
  ]
  const brands = shopBrandOptions([],categories)
  assert.deepEqual(brands,['Dell','HP'])
  assert.deepEqual(visibleProductCategories(categories,brands).map(category => category.name), ['Laptops'])
})
