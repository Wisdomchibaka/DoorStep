export type ProductVariant = {
  id: string
  label: string
  price_mwk: number
  stock: number
}

export type Product = {
  id: string
  shop_id: string
  category_id: string | null
  title: string
  brand: string
  description: string
  specs: string
  price_mwk: number
  base_price_mwk: number
  stock: number
  average_rating: number | null
  review_count: number
  unit: string
  created_at: string
  photo: string | null
  variants: ProductVariant[]
}

export type Category = {
  id: string
  name: string
  sort_order: number
}

export type StoreInfo = {
  id: string
  name: string
  slug: string
  tagline: string
  logo_url: string | null
  location: string
  opening_hours: string
  opening_hours_json: string
  low_stock_threshold: number
  warranty_note: string
  pickup_note: string
}
