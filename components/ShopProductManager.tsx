import { perform } from '@/app/actions'
import type { Category } from '@/lib/storefront-types'
import { displayCategoryName } from '@/lib/storefront-display'
import type { Database } from '@/src/types/database'

type Product = Database['public']['Views']['shop_owner_product_management']['Row']
type Variant = Database['public']['Views']['shop_owner_variant_management']['Row']

function StockForm({ shopId, productId, variantId = '', stock, reserved }: {
  shopId: string
  productId: string
  variantId?: string
  stock: number
  reserved: number
}) {
  return <form action={perform} className="seller-stock-form">
    <input type="hidden" name="action" value="productStock"/>
    <input type="hidden" name="shop" value={shopId}/>
    <input type="hidden" name="id" value={productId}/>
    <input type="hidden" name="returnTo" value={'/shops/'+shopId+'#products'}/>
    {variantId && <input type="hidden" name="variant_id" value={variantId}/>}
    <label>Stock on hand
      <input name="stock" type="number" min={reserved} max="1000000000" defaultValue={stock} required/>
    </label>
    <small>{reserved ? `${reserved} reserved in customer bags.` : 'No units are reserved.'}</small>
    <button className="secondary">Save stock</button>
  </form>
}

export function ShopProductManager({ shopId, products, variants, categories }: {
  shopId: string
  products: Product[]
  variants: Variant[]
  categories: Category[]
}) {
  if (!products.length) return <div className="card empty">No products yet. Add your first product to start your catalog.</div>
  const variantsByProduct = new Map<string,Variant[]>()
  for (const variant of variants) {
    const list = variantsByProduct.get(variant.product_id) || []
    list.push(variant)
    variantsByProduct.set(variant.product_id,list)
  }

  return <div className="seller-product-list">
    {products.map(product => {
      const productVariants = variantsByProduct.get(product.id) || []
      const archived = product.status === 'archived'
      return <details className="seller-product" key={product.id}>
        <summary>
          <span><strong>{product.title}</strong><small className={'seller-product-status '+(archived ? 'archived' : '')}>{product.status}</small></span>
          <span>{productVariants.length
            ? `${productVariants.length} options · ${productVariants.reduce((sum,variant) => sum+variant.stock,0)} in stock`
            : `${product.stock} in stock`}</span>
        </summary>
        <div className="seller-product-body">
          <form action={perform} className="seller-product-edit">
            <input type="hidden" name="action" value="productUpdate"/>
            <input type="hidden" name="shop" value={shopId}/>
            <input type="hidden" name="id" value={product.id}/>
            <input type="hidden" name="returnTo" value={'/shops/'+shopId+'#products'}/>
            <label>Product name<input name="title" defaultValue={product.title} maxLength={180} required/></label>
            <label>Brand<input name="brand" defaultValue={product.brand} maxLength={80}/></label>
            <label>Category<select name="category_id" defaultValue={product.category_id || ''}>
              <option value="">Uncategorized</option>
              {categories.map(category => <option value={category.id} key={category.id}>{displayCategoryName(category.name)}</option>)}
            </select></label>
            <label>Price (MWK)<input name="price" type="number" min="1" max="1000000000" defaultValue={product.price_mwk} required/></label>
            <label>Sold by<input name="unit" defaultValue={product.unit} maxLength={40} required/></label>
            <label className="seller-product-description">Description<textarea name="description" defaultValue={product.description} maxLength={3000} rows={3}/></label>
            <button className="primary">Save product details</button>
          </form>
          <section className="seller-product-stock" aria-label={'Stock for '+product.title}>
            <h3>Inventory</h3>
            {productVariants.length
              ? productVariants.map(variant => <div className="seller-variant-stock" key={variant.id}>
                  <strong>{variant.label}</strong>
                  <StockForm shopId={shopId} productId={product.id} variantId={variant.id}
                    stock={variant.stock} reserved={variant.reserved_stock}/>
                </div>)
              : <StockForm shopId={shopId} productId={product.id}
                  stock={product.stock} reserved={product.reserved_stock}/>}
          </section>
          <div className="seller-product-archive">
            <p>Archiving hides this product from customers and keeps its order history.</p>
            <form action={perform}>
              <input type="hidden" name="action" value="productStatus"/>
              <input type="hidden" name="shop" value={shopId}/>
              <input type="hidden" name="id" value={product.id}/>
              <input type="hidden" name="status" value={archived ? 'active' : 'archived'}/>
              <input type="hidden" name="returnTo" value={'/shops/'+shopId+'#products'}/>
              <button className={archived ? 'primary' : 'secondary'}>{archived ? 'Restore product' : 'Archive product'}</button>
            </form>
          </div>
        </div>
      </details>
    })}
  </div>
}
