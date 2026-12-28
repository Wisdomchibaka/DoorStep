import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AddToCartButton } from '@/components/AddToCartButton'
import { Frame } from '@/components/Frame'
import { ProductGallery } from '@/components/ProductGallery'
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
  const { data: product } = await supabase
    .from('public_products')
    .select('id, shop_id, title, price_mwk, description')
    .eq('slug', slug)
    .maybeSingle()

  if (!product) return {}

  const [{ data: shop }, { data: image }] = await Promise.all([
    supabase.from('public_shops').select('name').eq('id', product.shop_id).maybeSingle(),
    supabase
      .from('product_images')
      .select('url')
      .eq('product_id', product.id)
      .order('sort_order')
      .limit(1)
      .maybeSingle(),
  ])

  const title = `${product.title} · ${money(product.price_mwk)} · ${shop?.name || 'DoorStep'}`
  const description = (product.description || `Order ${product.title} on DoorStep with escrow protection.`).slice(0, 180)

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `/p/${slug}`,
      siteName: 'DoorStep',
      type: 'website',
      images: image?.url ? [{ url: image.url }] : undefined,
    },
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const supabase = await createClient()

  const [{ data: product }, { data: { user } }] = await Promise.all([
    supabase
      .from('public_products')
      .select('id, shop_id, title, slug, description, price_mwk, available_stock, unit')
      .eq('slug', slug)
      .maybeSingle(),
    supabase.auth.getUser(),
  ])

  if (!product) notFound()

  const [{ data: shop }, { data: images }, { data: reviews }] = await Promise.all([
    supabase
      .from('public_shops')
      .select('id, name, slug, campus_id')
      .eq('id', product.shop_id)
      .maybeSingle(),
    supabase
      .from('product_images')
      .select('id, url, sort_order')
      .eq('product_id', product.id)
      .order('sort_order'),
    supabase
      .from('public_reviews')
      .select('id, rating, comment, created_at')
      .eq('product_id', product.id)
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const backHref = shop ? `/s/${shop.slug}` : '/'

  return (
    <Frame title={product.title} backHref={backHref}>
      <ProductGallery images={images || []} title={product.title} />

      <div className="card form" style={{ marginTop: 14, gap: 12 }}>
        <div className="row between wrap" style={{ gap: 8 }}>
          <h1 style={{ margin: 0 }}>{product.title}</h1>
          <Badge tone={product.available_stock > 0 ? 'green' : 'red'}>
            {product.available_stock > 0 ? `${product.available_stock} left` : 'Out of stock'}
          </Badge>
        </div>

        <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--ds-primary-text)' }}>
          {money(product.price_mwk)}{' '}
          <small className="muted" style={{ fontSize: '0.9rem', fontWeight: 500 }}>
            / {product.unit}
          </small>
        </div>

        {shop && (
          <Link className="small-link" href={`/s/${shop.slug}`} style={{ alignSelf: 'start' }}>
            {shop.name} ›
          </Link>
        )}

        {product.description && (
          <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{product.description}</p>
        )}

        <AddToCartButton
          productId={product.id}
          availableStock={product.available_stock}
          authenticated={Boolean(user)}
        />

        <div style={{ borderTop: '1px solid var(--ds-border)', paddingTop: 12 }}>
          <ShareStatus
            title={product.title}
            subtitle={shop?.name || 'DoorStep'}
            priceText={money(product.price_mwk)}
            imageUrl={images?.[0]?.url || null}
            path={`/p/${product.slug}`}
          />
        </div>
      </div>

      <section>
        <h2>Reviews ({reviews?.length || 0})</h2>
        {reviews && reviews.length > 0 ? (
          <div className="form">
            {reviews.map((r) => (
              <div className="card" key={r.id}>
                <strong>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</strong>
                {r.comment && <p style={{ margin: '6px 0 0' }}>{r.comment}</p>}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No reviews yet"
            message="Only buyers who have completed an order for this item can leave a review."
          />
        )}
      </section>
    </Frame>
  )
}
