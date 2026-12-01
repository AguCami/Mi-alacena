import { sb } from './supabase'

export const PHOTO_BUCKET = 'product-photos'

/** Achica la foto (para guardar y para leer más rápido). Respeta la orientación EXIF. */
export async function resizeImage(file: Blob, maxSide: number, quality = 0.8): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo procesar la foto'))), 'image/jpeg', quality))
}

/** Sube la foto al almacenamiento gratis de Supabase y devuelve la URL pública. */
export async function uploadProductPhoto(householdId: string, photo: Blob): Promise<string> {
  const small = await resizeImage(photo, 480, 0.75)
  const path = `${householdId}/${crypto.randomUUID()}.jpg`
  const { error } = await sb().storage.from(PHOTO_BUCKET).upload(path, small, { contentType: 'image/jpeg' })
  if (error) throw new Error('No se pudo guardar la foto: ' + error.message)
  return sb().storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl
}

/** Borra una foto nuestra (si la URL es de nuestro almacenamiento). No falla si no puede. */
export async function deleteProductPhoto(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`
  if (!url || !url.includes(marker)) return
  await sb().storage.from(PHOTO_BUCKET).remove([url.split(marker)[1]]).catch(() => {})
}
