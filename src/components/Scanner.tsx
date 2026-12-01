import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'

interface Props {
  onDetected: (code: string) => void
}

const FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
]

/** Lector de códigos con la cámara trasera. Usa el detector nativo si existe, si no ZXing. */
export default function Scanner({ onDetected }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const done = useRef(false)
  const cb = useRef(onDetected)
  cb.current = onDetected

  useEffect(() => {
    let controls: IScannerControls | undefined
    let stream: MediaStream | undefined
    let raf = 0
    let cancelled = false

    const found = (code: string) => {
      if (done.current) return
      done.current = true
      navigator.vibrate?.(80)
      cb.current(code)
    }

    async function start() {
      const video = videoRef.current
      if (!video) return
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no permite usar la cámara. Ingresá el código a mano.')
        return
      }
      const constraints: MediaStreamConstraints = {
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      }

      // 1) Detector nativo (Chrome en Android): rápido y preciso
      const BD = (window as unknown as { BarcodeDetector?: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
      if (BD) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints)
          if (cancelled) return
          video.srcObject = stream
          await video.play()
          const detector = new BD({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],
          })
          const tick = async () => {
            if (cancelled || done.current) return
            try {
              const res = await detector.detect(video)
              if (res[0]?.rawValue) return found(res[0].rawValue)
            } catch {
              /* frame no listo */
            }
            raf = requestAnimationFrame(tick)
          }
          tick()
          return
        } catch (e) {
          stream?.getTracks().forEach((t) => t.stop())
          stream = undefined
          if (isPermissionError(e)) return setError(permissionMsg)
          // si falla, probamos con ZXing
        }
      }

      // 2) ZXing (iPhone, Firefox, etc.)
      try {
        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, FORMATS)
        hints.set(DecodeHintType.TRY_HARDER, true)
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 })
        controls = await reader.decodeFromConstraints(constraints, video, (result) => {
          if (result) found(result.getText())
        })
        if (cancelled) controls.stop()
      } catch (e) {
        setError(isPermissionError(e) ? permissionMsg : 'No se pudo abrir la cámara. Ingresá el código a mano.')
      }
    }

    start()
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      controls?.stop()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div className="scanner">
      {error ? (
        <div className="scanner-error">{error}</div>
      ) : (
        <div className="scanner-view">
          <video ref={videoRef} muted playsInline />
          <div className="scanner-frame" />
          <p className="scanner-hint">Apuntá al código de barras</p>
        </div>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (manual.trim()) {
            done.current = true
            onDetected(manual.trim())
          }
        }}
      >
        <input
          inputMode="numeric"
          placeholder="…o escribí el código"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
        />
        <button className="btn" type="submit">
          Buscar
        </button>
      </form>
    </div>
  )
}

const permissionMsg =
  'No hay permiso para usar la cámara. Habilitalo en la configuración del navegador o ingresá el código a mano.'

function isPermissionError(e: unknown) {
  return e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
}
