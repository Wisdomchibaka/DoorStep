import type { Category } from '@/lib/storefront-types'

const legacyBrandCategories = new Set(['apple','dell','hp','lenovo'])

export function displayCategoryName(name: string) {
  return name.replace(/\bdestop\b/gi, 'Desktops')
}

export function shopBrandOptions(productBrands: string[], categories: Category[]) {
  const brands = new Map<string,string>()
  for (const value of productBrands) {
    const brand = value.trim()
    if (brand) brands.set(brand.toLowerCase(),brand)
  }
  for (const category of categories) {
    const brand = category.name.trim()
    if (legacyBrandCategories.has(brand.toLowerCase()) && !brands.has(brand.toLowerCase()))
      brands.set(brand.toLowerCase(),brand)
  }
  return [...brands.values()].sort((a,b) => a.localeCompare(b,undefined,{sensitivity:'base'}))
}

export function visibleProductCategories(categories: Category[], brandOptions: string[]) {
  const brands = new Set(brandOptions.map(brand => brand.toLowerCase()))
  return categories.filter(category => !brands.has(category.name.trim().toLowerCase()))
}
