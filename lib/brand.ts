// Display the platform brand without changing the stored shop name or slug.
export function displayShopText(shopName: string, text: string): string {
  return shopName === 'Doorstep Warehouse' ? text.replace(/\bDoorstep\b/g, 'DoorStep') : text
}

export function displayShopName(shopName: string): string {
  return displayShopText(shopName, shopName)
}
