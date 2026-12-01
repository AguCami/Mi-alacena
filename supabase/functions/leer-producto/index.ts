// Supabase Edge Function: lee la foto de un producto con Gemini (Google) y devuelve los datos.
// La clave de Gemini vive como "secret" en Supabase (GEMINI_API_KEY): nunca llega al celular.
//
// Secrets:
//   GEMINI_API_KEY  (obligatorio)  clave gratis de https://aistudio.google.com/apikey
//   GEMINI_MODEL    (opcional)     por defecto "gemini-flash-latest"

const CATEGORIES = [
  'Almacén', 'Enlatados', 'Lácteos', 'Carnes', 'Frutas y verduras', 'Congelados', 'Bebidas',
  'Snacks', 'Condimentos', 'Panificados', 'Limpieza', 'Higiene', 'Otros',
]

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

const PROMPTS = {
  front: () =>
    `Sos un asistente que identifica productos de supermercado (principalmente de Argentina) a partir de una foto del envase.
Devolvé SOLO un JSON con:
- "name": nombre del producto en español, corto y genérico, SIN la marca y SIN el tamaño (ej: "Arroz largo fino", "Leche entera", "Atún al natural"). Respetá mayúsculas normales.
- "brand": la marca (ej: "Doña Rosa"), o null si no se ve.
- "quantity": el contenido neto como número y unidad (ej: "1 kg", "500 g", "1,5 L", "x 6 u"), o null.
- "category": una de ${JSON.stringify(CATEGORIES)}.
- "expires_on": si se ve una fecha de vencimiento, en formato AAAA-MM-DD; si no, null.
Si la foto no muestra un producto, devolvé todos los campos en null.`,
  date: () =>
    `En la foto hay una fecha impresa en un envase de alimento o producto. Hoy es ${today()}.
Devolvé SOLO un JSON con "expires_on": la fecha de VENCIMIENTO en formato AAAA-MM-DD.
- Si aparecen fecha de elaboración y de vencimiento, usá la de vencimiento (VTO, VENC, EXP, "consumir antes de").
- Si solo tiene mes y año, usá el último día de ese mes.
- Las fechas están en formato día/mes/año (Argentina), salvo que sea claramente otro.
- Si no podés leer una fecha con seguridad, devolvé null.`,
}

const SCHEMAS = {
  front: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING', nullable: true },
      brand: { type: 'STRING', nullable: true },
      quantity: { type: 'STRING', nullable: true },
      category: { type: 'STRING', nullable: true, enum: CATEGORIES },
      expires_on: { type: 'STRING', nullable: true },
    },
    required: ['name', 'brand', 'quantity', 'category', 'expires_on'],
  },
  date: {
    type: 'OBJECT',
    properties: { expires_on: { type: 'STRING', nullable: true } },
    required: ['expires_on'],
  },
}

/** Solo usuarios logueados que pertenecen a un hogar pueden usar la función. */
async function isHouseholdMember(authHeader: string): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anon || !authHeader.startsWith('Bearer ')) return false
  const res = await fetch(`${url}/rest/v1/household_members?select=household_id&limit=1`, {
    headers: { apikey: anon, Authorization: authHeader },
  })
  if (!res.ok) return false
  const rows = await res.json()
  return Array.isArray(rows) && rows.length > 0
}

async function askGemini(model: string, key: string, mode: 'front' | 'date', image: string, mime: string) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime, data: image } }, { text: PROMPTS[mode]() }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMAS[mode], temperature: 0 },
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = data?.error?.message ?? `HTTP ${res.status}`
    throw Object.assign(new Error(msg), { status: res.status })
  }
  const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('Respuesta sin JSON')
  return JSON.parse(match[0])
}

function clean(r: Record<string, unknown>) {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'null' ? v.trim() : null)
  const date = str(r.expires_on)
  const cat = str(r.category)
  return {
    name: str(r.name),
    brand: str(r.brand),
    quantity: str(r.quantity),
    category: cat && CATEGORIES.includes(cat) ? cat : null,
    expires_on: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : null,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Usá POST' }, 405)

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return json({ error: 'Falta configurar GEMINI_API_KEY en Supabase' }, 500)
  if (!(await isHouseholdMember(req.headers.get('Authorization') ?? ''))) return json({ error: 'No autorizado' }, 401)

  let body: { mode?: string; image?: string; mime?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'JSON inválido' }, 400)
  }
  const mode = body.mode === 'date' ? 'date' : 'front'
  if (!body.image || body.image.length > 4_000_000) return json({ error: 'Falta la imagen o es muy grande' }, 400)
  const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(body.mime ?? '') ? body.mime! : 'image/jpeg'

  // Probamos el modelo configurado y, si falla (cupo, modelo retirado), uno más liviano.
  const models = [...new Set([Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest', 'gemini-flash-lite-latest'])]
  let lastError = 'Error desconocido'
  for (const model of models) {
    try {
      const raw = await askGemini(model, key, mode, body.image, mime)
      return json({ ...clean(raw), model })
    } catch (e) {
      lastError = (e as Error).message
      const status = (e as { status?: number }).status
      if (status === 400 && !/model|not found|not supported/i.test(lastError)) break // error de la imagen: no reintentar
    }
  }
  return json({ error: lastError }, 502)
})
