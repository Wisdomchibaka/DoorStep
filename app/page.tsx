import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; q?: string; cat?: string; page?: string }>
}) {
  const params = await searchParams
  const campusSlug = (params.campus || '').trim()
  const q = (params.q || '').trim()
  const catFilter = (params.cat || '').trim()
  const page = Math.max(1, Number(params.page || 1) || 1)
  const pageSize = 12
  const offset = (page - 1) * pageSize

  const supabase = await createClient()
  const { data: campuses } = await supabase
    .from('campuses')
    .select('id, name, short_name, slug, city')
    .eq('is_active', true)
    .order('sort_order')

  const activeCampus = campuses?.find((c) => c.slug === campusSlug) || null

  let shopsQuery = supabase
    .from('public_shops')
    .select('id, name, slug, tagline, logo_url, campus_id')
    .order('created_at', { ascending: false })
    .limit(12)

  if (q) {
    shopsQuery = shopsQuery.ilike('name', `%${q}%`)
  }

  const { data: shops } = await shopsQuery
  const shopIds = (shops || []).map((s) => s.id)

  // Fetch categories for chips (unique names)
  const { data: allCats } = await supabase
    .from('public_categories')
    .select('id, name, shop_id')
    .limit(40)

  const uniqueCategoryNames = Array.from(
    new Set((allCats || []).map((c) => c.name.trim()).filter(Boolean))
  ).slice(0, 12)

  let productsQuery = supabase
    .from('public_products')
    .select('id, shop_id, category_id, title, slug, price_mwk, available_stock, unit')
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize)

  if (activeCampus && shopIds.length > 0) {
    productsQuery = productsQuery.in('shop_id', shopIds)
  } else if (activeCampus && shopIds.length === 0) {
    productsQuery = productsQuery.eq('shop_id', '00000000-0000-0000-0000-000000000000')
  }

  if (q) {
    productsQuery = productsQuery.ilike('title', `%${q}%`)
  }

  if (catFilter && allCats) {
    const matchingCatIds = allCats
      .filter((c) => c.name.toLowerCase() === catFilter.toLowerCase())
      .map((c) => c.id)
    if (matchingCatIds.length > 0) {
      productsQuery = productsQuery.in('category_id', matchingCatIds)
    } else {
      productsQuery = productsQuery.eq('category_id', '00000000-0000-0000-0000-000000000000')
    }
  }

  const { data: rawProducts } = await productsQuery
  const hasMore = (rawProducts?.length || 0) > pageSize
  const products = (rawProducts || []).slice(0, pageSize)

  const productIds = products.map((p) => p.id)
  const productShopIds = Array.from(new Set(products.map((p) => p.shop_id)))

  const [{ data: images }, { data: productShops }] = await Promise.all([
    productIds.length > 0
      ? supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', productIds)
          .order('sort_order')
      : Promise.resolve({ data: [] }),
    productShopIds.length > 0
      ? supabase.from('public_shops').select('id, name, slug').in('id', productShopIds)
      : Promise.resolve({ data: [] }),
  ])

  const imageMap = new Map<string, string>()
  for (const img of images || []) {
    if (!imageMap.has(img.product_id)) imageMap.set(img.product_id, img.url)
  }
  const shopMap = new Map((productShops || []).map((s) => [s.id, s]))

  function buildUrl(overrides: Record<string, string | undefined>) {
    const next = new URLSearchParams()
    const c = overrides.campus !== undefined ? overrides.campus : campusSlug
    const query = overrides.q !== undefined ? overrides.q : q
    const cat = overrides.cat !== undefined ? overrides.cat : catFilter
    const p = overrides.page !== undefined ? overrides.page : undefined
    if (c) next.set('campus', c)
    if (query) next.set('q', query)
    if (cat) next.set('cat', cat)
    if (p && p !== '1') next.set('page', p)
    const str = next.toString()
    return str ? `/?${str}` : '/'
  }

  return (
    <Frame>
      {/* Search & Campus Selector */}
      <section style={{ marginTop: 0 }}>
        <form action="/" method="get" className="form" style={{ gap: 10 }}>
          {campusSlug && <input type="hidden" name="campus" value={campusSlug} />}
          {catFilter && <input type="hidden" name="cat" value={catFilter} />}
          <div className="row" style={{ gap: 8 }}>
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search products or shops…"
              aria-label="Search products or shops"
              style={{ flex: 1, borderRadius: 999, paddingLeft: 16 }}
            />
            <button type="submit" className="primary" style={{ borderRadius: 999 }}>
              Search
            </button>
          </div>
        </form>

        {/* Delivery banner */}
        <div
          className="row between wrap"
          style={{
            marginTop: 10,
            padding: '8px 12px',
            borderRadius: 12,
            background: 'var(--ds-primary-tint)',
            border: '1px solid var(--ds-primary-tint-border)',
            color: 'var(--ds-primary-deep)',
            fontSize: '0.84rem',
            fontWeight: 650,
          }}
        >
          <span>Delivery in all campuses</span>
          <span>Delivered by DoorStep</span>
        </div>

        {/* Category chips */}
        {uniqueCategoryNames.length > 0 && (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '6px 0 2px' }}>
            <Link
              href={buildUrl({ cat: '', page: '1' })}
              style={{
                flex: 'none',
                padding: '5px 12px',
                borderRadius: 999,
                border: '1px solid var(--ds-border)',
                background: !catFilter ? 'var(--ds-ink)' : 'var(--ds-surface)',
                color: !catFilter ? '#fff' : 'var(--ds-muted)',
                fontSize: '0.78rem',
                fontWeight: 650,
              }}
            >
              All categories
            </Link>
            {uniqueCategoryNames.map((cat) => {
              const selected = catFilter.toLowerCase() === cat.toLowerCase()
              return (
                <Link
                  key={cat}
                  href={buildUrl({ cat, page: '1' })}
                  style={{
                    flex: 'none',
                    padding: '5px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--ds-border)',
                    background: selected ? 'var(--ds-ink)' : 'var(--ds-surface)',
                    color: selected ? '#fff' : 'var(--ds-muted)',
                    fontSize: '0.78rem',
                    fontWeight: 650,
                  }}
                >
                  {cat}
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* Popular Shops */}
      {!catFilter && (
        <section>
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2>{activeCampus ? `${activeCampus.short_name} Shops` : 'Popular Shops'}</h2>
            <Link className="small-link" href="/sell">
              Open a shop
            </Link>
          </div>

          {shops && shops.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              {shops.map((s) => {
                const campus = campuses?.find((c) => c.id === s.campus_id)
                return (
                  <Link key={s.id} href={`/s/${s.slug}`} className="card" style={{ display: 'grid', gap: 8 }}>
                    <div className="row" style={{ gap: 10 }}>
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 12,
                          overflow: 'hidden',
                          background: 'var(--ds-primary-badge-bg)',
                          color: 'var(--ds-primary-deep)',
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {s.logo_url ? (
                          <img
                            src={s.logo_url}
                            alt=""
                            loading="lazy"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          s.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.name}
                        </strong>
                        {campus && <Badge tone="teal">{campus.short_name}</Badge>}
                      </div>
                    </div>
                    {s.tagline && (
                      <small className="muted" style={{ display: 'block' }}>
                        {s.tagline}
                      </small>
                    )}
                  </Link>
                )
              })}
            </div>
          ) : (
            <EmptyState
              title="No shops here yet"
              message="Be the first seller to open a shop in this area."
              actionHref="/sell"
              actionLabel="Open a shop"
            />
          )}
        </section>
      )}

      {/* New Arrivals */}
      <section>
        <h2>{q ? `Results for "${q}"` : catFilter ? catFilter : 'New Arrivals'}</h2>
        {products.length > 0 ? (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(156px, 1fr))',
                gap: 12,
              }}
            >
              {products.map((p) => {
                const img = imageMap.get(p.id)
                const shop = shopMap.get(p.shop_id)
                return (
                  <Link
                    key={p.id}
                    href={`/p/${p.slug}`}
                    className="card"
                    style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
                  >
                    <div
                      style={{
                        width: '100%',
                        aspectRatio: '1 / 1',
                        background: 'var(--ds-surface-muted)',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      {img ? (
                        <img
                          src={img}
                          alt={p.title}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span className="muted" style={{ fontSize: '0.8rem' }}>
                          No photo
                        </span>
                      )}
                    </div>
                    <div style={{ padding: 12, display: 'grid', gap: 4, flex: 1 }}>
                      <strong
                        style={{
                          fontSize: '0.92rem',
                          lineHeight: 1.3,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {p.title}
                      </strong>
                      {shop && (
                        <small className="muted" style={{ fontSize: '0.76rem' }}>
                          {shop.name}
                        </small>
                      )}
                      <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                        <strong style={{ color: 'var(--ds-primary-text)' }}>
                          {money(p.price_mwk)}
                        </strong>
                        <div className="muted" style={{ fontSize: '0.74rem' }}>
                          {p.available_stock > 0 ? `${p.available_stock} left` : 'Out of stock'}
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>

            {(page > 1 || hasMore) && (
              <div className="row between" style={{ marginTop: 18 }}>
                {page > 1 ? (
                  <Link className="secondary" href={buildUrl({ page: String(page - 1) })}>
                    ← Previous
                  </Link>
                ) : (
                  <span />
                )}
                {hasMore && (
                  <Link className="secondary" href={buildUrl({ page: String(page + 1) })}>
                    Next page →
                  </Link>
                )}
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title="No matching products"
            message="Try clearing your search or choosing a different location."
            actionHref="/"
            actionLabel="Show all"
          />
        )}
      </section>
    </Frame>
  )
}
