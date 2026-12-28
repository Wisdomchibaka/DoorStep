import { redirect } from 'next/navigation'
import { CheckoutForm } from '@/components/CheckoutForm'
import { Frame } from '@/components/Frame'
import { EmptyState } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'

export default async function CheckoutPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth?next=/checkout')

  const [{ data: profile }, { data: campuses }, { data: pickupPoints }, { data: fees }, { data: cartRows }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, phone, default_campus_id')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('campuses')
        .select('id, name, short_name')
        .eq('is_active', true)
        .order('sort_order'),
      supabase
        .from('pickup_points')
        .select('id, campus_id, name, description')
        .eq('is_active', true)
        .order('sort_order'),
      supabase
        .from('fee_settings')
        .select('transaction_fee_mwk, delivery_fee_mwk')
        .eq('id', 1)
        .maybeSingle(),
      supabase.from('cart_items').select('product_id, qty').eq('user_id', user.id),
    ])

  const ids = (cartRows || []).map((r) => r.product_id)
  if (ids.length === 0) {
    return (
      <Frame title="Checkout" backHref="/cart">
        <EmptyState
          title="Your cart is empty"
          message="Add products to your cart before checking out."
          actionHref="/"
          actionLabel="Browse shops"
        />
      </Frame>
    )
  }

  const { data: products } = await supabase
    .from('public_products')
    .select('id, price_mwk')
    .in('id', ids)

  const subtotal = (cartRows || []).reduce((sum, row) => {
    const p = (products || []).find((x) => x.id === row.product_id)
    return sum + (p ? Number(p.price_mwk) * row.qty : 0)
  }, 0)

  return (
    <Frame title="Checkout" backHref="/cart">
      <CheckoutForm
        defaultName={profile?.full_name || ''}
        defaultPhone={profile?.phone || ''}
        defaultCampusId={profile?.default_campus_id || ''}
        campuses={campuses || []}
        pickupPoints={pickupPoints || []}
        itemsSubtotalMwk={subtotal}
        transactionFeeMwk={Number(fees?.transaction_fee_mwk ?? 500)}
        deliveryFeeMwk={Number(fees?.delivery_fee_mwk ?? 0)}
      />
    </Frame>
  )
}
