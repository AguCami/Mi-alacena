export interface BarcodeInfo {
  name: string
  brand: string | null
  image_url: string | null
  quantityLabel: string | null
}

/** Busca un código de barras en Open Food Facts (base de datos abierta y gratuita). */
export async function lookupBarcode(code: string): Promise<BarcodeInfo | null> {
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_es,generic_name,brands,image_front_small_url,image_url,quantity`,
    )
    if (!res.ok) return null
    const data = await res.json()
    if (data.status !== 1 || !data.product) return null
    const p = data.product
    const name: string = (p.product_name_es || p.product_name || p.generic_name || '').trim()
    if (!name) return null
    return {
      name,
      brand: p.brands ? String(p.brands).split(',')[0].trim() : null,
      image_url: p.image_front_small_url || p.image_url || null,
      quantityLabel: p.quantity || null,
    }
  } catch {
    return null
  }
}
