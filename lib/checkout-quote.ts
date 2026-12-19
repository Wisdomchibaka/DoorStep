export type CheckoutLine = {
  id: string; productId: string; variantId: string | null; shopId: string; shopName: string
  title: string; variantLabel: string | null; quantity: number; unitPrice: number; available: boolean
}

export function groupCheckoutLines(lines: CheckoutLine[]) {
  const groups = new Map<string, {shopId:string; shopName:string; lines:CheckoutLine[]; subtotal:number; canCheckout:boolean}>()
  for (const line of lines) {
    let group = groups.get(line.shopId)
    if (!group) {
      group = {shopId:line.shopId,shopName:line.shopName,lines:[],subtotal:0,canCheckout:Boolean(line.shopId)}
      groups.set(line.shopId,group)
    }
    group.lines.push(line)
    group.subtotal += line.unitPrice * line.quantity
    group.canCheckout = group.canCheckout && line.available
  }
  return [...groups.values()]
}

export function checkoutFingerprint(lines: CheckoutLine[]) {
  return JSON.stringify(lines.map(line => [line.id,line.productId,line.variantId,line.quantity,line.unitPrice])
    .sort((a,b) => String(a[0]).localeCompare(String(b[0]))))
}
