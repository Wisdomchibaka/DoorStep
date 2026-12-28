import Link from 'next/link'
import { Frame } from '@/components/Frame'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>
}) {
  const sp = await searchParams
  const q = (sp.q || '').trim()
  const filter = sp.type === 'shops' ? 'shops' : sp.type === 'items' ? 'items' : 'all'

  const supabase = await createClient()

  let shopsQuery = supabase
    .from('public_shops')
    .select('id, name, slug, tagline, logo_url')
    .order('created_at', { ascending: false })
    .limit(24)

  if (q) shopsQuery = shopsQuery.ilike('name', `%${q}%`)

  let productsQuery = supabase
    .from('public_products')
    .select('id, shop_id, title, slug, price_mwk, available_stock, unit')
    .order('created_at', { ascending: false })
    .limit(36)

  if (q) productsQuery = productsQuery.ilike('title', `%${q}%`)

  const [{ data: shops }, { data: products }] = await Promise.all([shopsQuery, productsQuery])

  const productIds = (products || []).map((p) => p.id)
  const prodShopIds = Array.from(new Set((products || []).map((p) => p.shop_id)))

  const [{ data: images }, { data: prodShops }] = await Promise.all([
    productIds.length > 0
      ? supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', productIds)
          .order('sort_order')
      : Promise.resolve({ data: [] }),
    prodShopIds.length > 0
      ? supabase.from('public_shops').select('id, name, slug, tagline').in('id', prodShopIds)
      : Promise.resolve({ data: [] }),
  ])

  const imgMap = new Map<string, string>()
  for (const img of images || []) {
    if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, img.url)
  }
  const shopMap = new Map((prodShops || []).map((s) => [s.id, s]))

  return (
    <Frame title="Explore">
      {/* Post without a shop CTA */}
      <div className="card row between wrap" style={{ marginTop: 0, gap: 12 }}>
        <div>
          <strong>Have something to sell?</strong>
          <div className="muted" style={{ fontSize: '0.86rem' }}>
            Post an item directly without opening a shop, or open your own full storefront.
          </div>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <Link className="primary" href="/explore/post">
            + Post item
          </Link>
          <Link className="secondary" href="/sell">
            Open a shop
          </Link>
        </div>
      </div>

      {/* Search & Filter Tabs */}
      <section>
        <form action="/explore" method="get" className="row" style={{ gap: 8 }}>
          {filter !== 'all' && <input type="hidden" name="type" value={filter} />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search shops, products, and listings…"
            style={{ flex: 1, borderRadius: 999, paddingLeft: 16 }}
          />
          <button type="submit" className="primary" style={{ borderRadius: 999 }}>
            Search
          </button>
        </form>

        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          {[
            ['all', 'All'],
            ['items', 'Products & Listings'],
            ['shops', 'Shops'],
          ].map(([key, label]) => {
            const active = filter === key
            const href =
              key === 'all'
                ? q
                  ? `/explore?q=${encodeURIComponent(q)}`
                  : '/explore'
                : `/explore?type=${key}${q ? `&q=${encodeURIComponent(q)}` : ''}`
            return (
              <Link
                key={key}
                href={href}
                style={{
                  padding: '7px 14px',
                  borderRadius: 999,
                  border: '1px solid',
                  borderColor: active ? 'var(--ds-primary)' : 'var(--ds-border)',
                  background: active ? 'var(--ds-primary-tint)' : 'var(--ds-surface)',
                  color: active ? 'var(--ds-primary-deep)' : 'var(--ds-muted)',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                }}
              >
                {label}
              </Link>
            )
          })}
        </div>
      </section>

      {/* Shops */}
      {filter !== 'items' && (
        <section>
          <h2>Shops ({shops?.length || 0})</h2>
          {shops && shops.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              {shops.map((s) => (
                <Link key={s.id} href={`/s/${s.slug}`} className="card row" style={{ gap: 10 }}>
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
                    {s.tagline && (
                      <small className="muted" style={{ display: 'block' }}>
                        {s.tagline}
                      </small>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No shops found"
              message="Be the first to open a shop or post an item."
              actionHref="/sell"
              actionLabel="Open a shop"
            />
          )}
        </section>
      )}

      {/* Products & Individual Listings */}
      {filter !== 'shops' && (
        <section>
          <h2>Products & Seller Listings ({products?.length || 0})</h2>
          {products && products.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(156px, 1fr))',
                gap: 12,
              }}
            >
              {products.map((p) => {
                const img = imgMap.get(p.id)
                const seller = shopMap.get(p.shop_id)
                const isIndividual = seller?.tagline === 'Individual seller'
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
                      <strong style={{ fontSize: '0.92rem', lineHeight: 1.3 }}>{p.title}</strong>
                      {seller && (
                        <div className="row wrap" style={{ gap: 4 }}>
                          <small className="muted" style={{ fontSize: '0.74rem' }}>
                            {seller.name}
                          </small>
                          {isIndividual && <Badge tone="teal">Seller</Badge>}
                        </div>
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
          ) : (
            <EmptyState
              title="Nothing listed yet"
              message="Post an item to sell — no shop required."
              actionHref="/explore/post"
              actionLabel="Post an item"
            />
          )}
        </section>
      )}
    </Frame>
  )
}
