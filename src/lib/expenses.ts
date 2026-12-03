/** Separa "3500 verdulería", "nafta 12.450,50" o "$ 1.200 pan" en monto y descripción. */
export function parseExpense(text: string): { amount: number; description: string } | null {
  const m = text.match(/\$?\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/)
  if (!m) return null
  let raw = m[1]
  raw = /\.\d{3}/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.')
  const amount = Number(raw)
  if (!(amount > 0)) return null
  const rest = (text.slice(0, m.index) + text.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim()
  const description = rest ? rest[0].toUpperCase() + rest.slice(1) : 'Gasto'
  return { amount: Math.round(amount * 100) / 100, description }
}

const CATEGORIES: [string, RegExp][] = [
  ['Súper', /s[uú]per|coto|\bd[ií]a\b|carrefour|jumbo|vea|disco|chino|almac[eé]n|yerba|mayorista/i],
  ['Verdulería', /verdu|fruta/i],
  ['Carnicería', /carni|asado|pollo|carne|pescader/i],
  ['Panadería', /panader|\bpan\b|factura/i],
  ['Farmacia', /farmac|remedio|medicament/i],
  ['Limpieza', /limpieza|detergente|lavandina/i],
  ['Servicios', /\bluz\b|\bgas\b|agua|internet|celular|expensas|alquiler|edesur|edenor|metrogas|aysa/i],
  ['Transporte', /nafta|combustible|sube|colectivo|uber|cabify|taxi|peaje|estacionamiento/i],
  ['Salidas', /resto|bar\b|delivery|pedidos ?ya|rappi|cine|helado|birra|cerveza/i],
  ['Mascotas', /veterinari|balanceado|mascota/i],
]

export function guessExpenseCategory(text: string): string | null {
  return CATEGORIES.find(([, re]) => re.test(text))?.[0] ?? null
}
