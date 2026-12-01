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
  if (unavailable || !navigator.onLine) return null
  try {
    const small = await resizeImage(photo, mode === 'date' ? 1600 : 1024, 0.85)
    const { data, error } = await sb().functions.invoke('leer-producto', {
      body: { mode, image: await toBase64(small), mime: 'image/jpeg' },
    })
    if (error) {
      const status = error instanceof FunctionsHttpError ? error.context.status : 0
      if (status === 404 || status === 500) unavailable = true // no instalada o sin clave
      console.warn('IA no disponible:', error.message)
      return null
    }
    return data as AiProduct
  } catch (e) {
    console.warn('IA falló:', e)
    return null
  }
}
