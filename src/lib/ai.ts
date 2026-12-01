import { FunctionsHttpError } from '@supabase/supabase-js'
import { sb } from './supabase'
import { resizeImage } from './photo'

export interface AiProduct {
  name: string | null
  brand: string | null
  quantity: string | null
  category: string | null
  expires_on: string | null
}

// Si la función no está instalada, no la volvemos a intentar en esta sesión.
let unavailable = false
/** Motivo del último fallo de la IA (para mostrarlo en pantalla). */
export let lastAiError: string | null = null

const STATUS_HINT: Record<number, string> = {
  401: 'sin permiso (desactivá "Verify JWT" en la función)',
  404: 'no existe la función "leer-producto" en Supabase',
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
    const { data, error } = await sb().functions.invoke('leer-producto', {
      body: { mode, image: await toBase64(small), mime: 'image/jpeg' },
    })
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
