import { redirect } from 'next/navigation'
import { Frame } from '@/components/Frame'
import { SubmitButton } from '@/components/SubmitButton'
import { EmptyState } from '@/components/UI'
import { createClient } from '@/lib/supabase/server'
import {
  addBulkCategoriesAction,
  deleteCategoryAction,
  renameCategoryAction,
} from '@/app/sell/actions'

export default async function SellerCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/sell/categories')

  const { data: shop } = await supabase
    .from('shops')
    .select('id, name')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!shop) redirect('/sell/open')

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name')
    .eq('shop_id', shop.id)
    .order('sort_order')
    .order('created_at')

  return (
    <Frame title="Categories" backHref="/sell">
      {params.saved && <p className="notice success">Categories updated.</p>}
      {params.error && <p className="notice error">{params.error}</p>}

      <form action={addBulkCategoriesAction} className="card form">
        <h2>Add categories</h2>
        <p className="muted">
          Enter one or many separated by commas or new lines. Duplicates are ignored.
        </p>
        <label>
          Category names
          <textarea
            name="categories_raw"
            placeholder="Snacks, Drinks, Phone Accessories"
            rows={3}
            required
          />
        </label>
        <SubmitButton pendingLabel="Adding…">Add categories</SubmitButton>
      </form>

      <section>
        <h2>Your Categories ({categories?.length || 0})</h2>
        {categories && categories.length > 0 ? (
          <div className="form">
            {categories.map((cat) => (
              <div className="card form" key={cat.id}>
                <form action={renameCategoryAction} className="row wrap">
                  <input type="hidden" name="category_id" value={cat.id} />
                  <input
                    name="name"
                    defaultValue={cat.name}
                    maxLength={60}
                    required
                    style={{ flex: 1, minWidth: 160 }}
                  />
                  <SubmitButton className="secondary" pendingLabel="Saving…">
                    Rename
                  </SubmitButton>
                </form>
                <form action={deleteCategoryAction}>
                  <input type="hidden" name="category_id" value={cat.id} />
                  <SubmitButton className="danger" pendingLabel="Removing…">
                    Remove category (keeps products)
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No categories yet"
            message="Add categories above so buyers can filter your shop easily."
          />
        )}
      </section>
    </Frame>
  )
}
