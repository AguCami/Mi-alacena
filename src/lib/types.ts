export interface Household {
  id: string
  name: string
  join_code: string
}

export interface Location {
  id: string
  household_id: string
  parent_id: string | null
  name: string
}

export interface Product {
  id: string
  household_id: string
  name: string
  brand: string | null
  category: string | null
  unit: string
  barcode: string | null
  image_url: string | null
  min_stock: number
  location_id: string | null
  notes: string | null
  created_at: string
}

export interface Lot {
  id: string
  household_id: string
  product_id: string
  quantity: number
  expires_on: string | null
  created_at: string
}

export interface Price {
  id: string
  household_id: string
  product_id: string
  price: number
  store: string | null
  purchased_on: string
  created_at: string
}

export interface ShoppingItem {
  id: string
  household_id: string
  product_id: string | null
  name: string
  quantity: number
  checked: boolean
  created_at: string
}

export const CATEGORIES = [
  'Almacén',
  'Enlatados',
  'Lácteos',
  'Carnes',
  'Frutas y verduras',
  'Congelados',
  'Bebidas',
  'Snacks',
  'Condimentos',
  'Panificados',
  'Limpieza',
  'Higiene',
  'Otros',
]

export const UNITS = ['u', 'kg', 'g', 'L', 'ml', 'paquete', 'lata', 'caja', 'frasco']
