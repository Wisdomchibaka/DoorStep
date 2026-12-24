import type { Category } from '@/lib/storefront-types'

export function displayCategoryName(name: string) {
  return name.replace(/\bdestop\b/gi, 'Desktops')
}

export function visibleProductCategories(categories: Category[], brandOptions: string[]) {
  const brands = new Set(brandOptions.map(brand => brand.toLowerCase()))
  return categories.filter(category => !brands.has(category.name.trim().toLowerCase()))
}
