import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { ShareStatus } from '@/components/ShareStatus'
import { Badge, EmptyState, money } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const { data: shop } = await supabase
    .from('public_shops')
    .select('name, tagline, story, logo_url, cover_url')
    .eq('slug', slug)
    .maybeSingle()

  if (!shop) return {}

  const title = `${shop.name} · DoorStep`
  const description = (shop.tagline || shop.story || `Shop ${shop.name} on DoorStep.`).slice(0, 180)
  const image = shop.cover_url || shop.logo_url

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `/s/${slug}`,
      siteName: 'DoorStep',
      type: 'website',
      images: image ? [{ url: image }] : undefined,
    },
  }
}

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ category?: string }>
}) {
  const { slug } = await params
  const sp = await searchParams
  const selectedCategorySlug = (sp.category || '').trim()

  const supabase = await createClient()
  const { data: shop } = await supabase
    .from('public_shops')
    .select('id, campus_id, name, slug, tagline, story, logo_url')
    .eq('slug', slug)
    .maybeSingle()

  if (!shop) notFound()

  const [{ data: campus }, { data: categories }] = await Promise.all([
    shop.campus_id
      ? supabase.from('campuses').select('name, short_name').eq('id', shop.campus_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('public_categories')
      .select('id, name, slug')
      .eq('shop_id', shop.id)
      .order('sort_order'),
  ])

  const selectedCategory =
    (categories || []).find((c) => c.slug === selectedCategorySlug) || null

  let productsQuery = supabase
    .from('public_products')
    .select('id, category_id, title, slug, price_mwk, available_stock, unit')
    .eq('shop_id', shop.id)
    .order('created_at', { ascending: false })

  if (selectedCategory) {
    productsQuery = productsQuery.eq('category_id', selectedCategory.id)
  }

  const { data: products } = await productsQuery
  const productIds = (products || []).map((p) => p.id)

  const { data: images } =
    productIds.length > 0
      ? await supabase
          .from('product_images')
          .select('product_id, url, sort_order')
          .in('product_id', productIds)
          .order('sort_order')
      : { data: [] }

  const imgMap = new Map<string, string>()
  for (const img of images || []) {
    if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, img.url)
  }

  return (
    <Frame title={shop.name} backHref="/">
      <div className="card form" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              overflow: 'hidden',
              background: 'var(--ds-primary-badge-bg)',
              color: 'var(--ds-primary-deep)',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              fontSize: '1.2rem',
              flexShrink: 0,
            }}
          >
            {shop.logo_url ? (
              <img
                src={shop.logo_url}
                alt={shop.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              shop.name.slice(0, 2).toUpperCase()
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ marginBottom: 4 }}>{shop.name}</h1>
            <div className="row wrap" style={{ gap: 8 }}>
              {campus && <Badge tone="teal">{campus.short_name}</Badge>}
              <small className="muted">/s/{shop.slug}</small>
            </div>
          </div>
        </div>

        {shop.tagline && <p style={{ fontWeight: 600, margin: 0 }}>{shop.tagline}</p>}
        {shop.story && (
          <p className="muted" style={{ margin: 0 }}>
            {shop.story}
          </p>
        )}

        <ShareStatus
          title={shop.name}
          subtitle={campus ? `${campus.short_name} · DoorStep Shop` : 'DoorStep Shop'}
          imageUrl={shop.logo_url}
          path={`/s/${shop.slug}`}
          buttonLabel="Share shop to WhatsApp Status"
        />
      </div>

      {/* Category filter chips */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          padding: '14px 0 6px',
        }}
        aria-label="Shop categories"
      >
        <Link
          href={`/s/${shop.slug}`}
          style={{
            flex: 'none',
            padding: '7px 14px',
            borderRadius: 999,
            border: '1px solid',
            borderColor: !selectedCategory ? 'var(--ds-primary)' : 'var(--ds-border)',
            background: !selectedCategory ? 'var(--ds-primary-tint)' : 'var(--ds-surface)',
            color: !selectedCategory ? 'var(--ds-primary-deep)' : 'var(--ds-muted)',
            fontSize: '0.84rem',
            fontWeight: 700,
          }}
        >
          All
        </Link>
        {(categories || []).map((cat) => {
          const active = selectedCategory?.id === cat.id
          return (
            <Link
              key={cat.id}
              href={`/s/${shop.slug}?category=${encodeURIComponent(cat.slug)}`}
              style={{
                flex: 'none',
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
              {cat.name}
            </Link>
          )
        })}
      </div>

      {/* Product grid */}
      <section style={{ marginTop: 10 }}>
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
                    <strong style={{ fontSize: '0.94rem' }}>{p.title}</strong>
                    <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                      <strong style={{ color: 'var(--ds-primary-text)' }}>
                        {money(p.price_mwk)}
                      </strong>
                      <div className="muted" style={{ fontSize: '0.76rem' }}>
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
            title={selectedCategory ? `Nothing in "${selectedCategory.name}" yet` : 'No products yet'}
            message={
              selectedCategory
                ? 'Tap All to browse the rest of this shop.'
                : 'This shop has not listed any products yet.'
            }
            actionHref={selectedCategory ? `/s/${shop.slug}` : '/'}
            actionLabel={selectedCategory ? 'Show all products' : 'Browse other shops'}
          />
        )}
      </section>
    </Frame>
  )
}
