import { useRef, useState, type ReactNode } from 'react'
import { parseExpiry, readLines, warmUpOcr } from '../lib/ocr'
import { resizeImage } from '../lib/photo'
import { formatDate } from '../lib/dates'
import { aiRead } from '../lib/ai'

/** Botón que abre la cámara (o la galería) y devuelve la foto. */
export function PhotoButton({
  onPhoto,
  children,
  className = 'btn',
  disabled,
}: {
  onPhoto: (file: File) => void
  children: ReactNode
  className?: string
  disabled?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => ref.current?.click()} onPointerDown={warmUpOcr}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onPhoto(f)
        }}
      />
    </>
  )
}

/** 📷 junto al campo "Vence": sacás foto de la fecha impresa y la completa. */
export function ExpiryFromPhoto({ onDate }: { onDate: (date: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'fail' | 'ok'>('idle')
  const [found, setFound] = useState('')

  async function handle(file: File) {
    setState('busy')
    try {
      const ai = await aiRead('date', file)
      if (ai?.expires_on) {
        onDate(ai.expires_on)
        setFound(ai.expires_on)
        setState('ok')
        return
      }
      const img = await resizeImage(file, 1600, 0.9)
      const lines = await readLines(img)
      const date = parseExpiry(lines.map((l) => l.text).join('\n'))
      if (date) {
        onDate(date)
        setFound(date)
        setState('ok')
      } else setState('fail')
    } catch {
      setState('fail')
    }
  }

  return (
    <div className="photo-date">
      <PhotoButton className="btn btn-sm" onPhoto={handle} disabled={state === 'busy'}>
        {state === 'busy' ? 'Leyendo fecha…' : '📷 Leer fecha de una foto'}
      </PhotoButton>
      {state === 'ok' && <span className="small ok-text">Leí {formatDate(found)} ✓ revisala</span>}
      {state === 'fail' && <span className="small warn">No encontré la fecha. Probá más cerca y con buena luz.</span>}
    </div>
  )
}
