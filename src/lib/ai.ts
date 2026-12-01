import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { sb } from './supabase'
import { resizeImage } from './photo'

export interface AiProduct {
  name: string | null
  brand: string | null
  quantity: string | null
  category: string | null
  expires_on: string | null
}

// Nombre (slug) de la función en Supabase. Se creó como "clever-service";
// "leer-producto" queda como alternativa si algún día se recrea con ese nombre.
const FUNCTION_NAMES = ['clever-service', 'leer-producto']
let workingName: string | null = null

// Si la función no está instalada, no la volvemos a intentar en esta sesión.
let unavailable = false
/** Motivo del último fallo de la IA (para mostrarlo en pantalla). */
export let lastAiError: string | null = null

const STATUS_HINT: Record<number, string> = {
  401: 'sin permiso (desactivá "Verify JWT" en la función)',
  404: 'no se encontró la función en Supabase',
  500: 'falta el secret GEMINI_API_KEY en Supabase',
}

async function toBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(bin)
}

/**
 * Lee la foto con IA (Gemini, vía la función "leer-producto" de Supabase).
 * Devuelve null si no está configurada o falla: la app usa la lectura del celular.
 */
export async function aiRead(mode: 'front' | 'date', photo: Blob): Promise<AiProduct | null> {
  if (!navigator.onLine) {
    lastAiError = 'sin conexión'
    return null
  }
  if (unavailable) return null
  lastAiError = null
  try {
    const small = await resizeImage(photo, mode === 'date' ? 1600 : 1024, 0.85)
    const body = { mode, image: await toBase64(small), mime: 'image/jpeg' }
    let data: unknown = null
    let error: Error | null = null
    // Probamos los nombres posibles; un 404 de Supabase llega sin CORS y se ve como "fallo de red"
    for (const name of workingName ? [workingName] : FUNCTION_NAMES) {
      const res = await sb().functions.invoke(name, { body })
      data = res.data
      error = res.error
      const notFound =
        error instanceof FunctionsFetchError || (error instanceof FunctionsHttpError && error.context.status === 404)
      if (!notFound) {
        workingName = name
        break
      }
    }
    if (error) {
      const status = error instanceof FunctionsHttpError ? error.context.status : 0
      let detail = ''
      if (error instanceof FunctionsHttpError) {
        detail = await error.context.json().then((j: { error?: string; message?: string }) => j.error ?? j.message ?? '', () => '')
      }
      lastAiError = [STATUS_HINT[status], detail].filter(Boolean).join(' — ') || error.message
      if (status === 404) unavailable = true
      console.warn('IA no disponible:', status, lastAiError)
      return null
    }
    return data as AiProduct
  } catch (e) {
    lastAiError = (e as Error).message
    console.warn('IA falló:', e)
    return null
  }
}
