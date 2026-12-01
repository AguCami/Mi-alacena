import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Scanner from '../components/Scanner'
import { useStore } from '../lib/store'
import { lookupBarcode } from '../lib/openfoodfacts'
import { PageHeader } from '../components/ui'

export default function Scan() {
  const nav = useNavigate()
  const { products } = useStore()
  const [status, setStatus] = useState<string | null>(null)
  const [key, setKey] = useState(0)

  async function handle(code: string) {
    // ¿Ya lo tenemos? → directo a cargar un lote nuevo
    const known = products.find((p) => p.barcode === code)
    if (known) {
      nav(`/producto/${known.id}?add=1`, { replace: true })
      return
    }
    setStatus(`Buscando ${code}…`)
    const info = await lookupBarcode(code)
    const p = new URLSearchParams({ barcode: code })
    if (info) {
      p.set('name', info.quantityLabel ? `${info.name} ${info.quantityLabel}` : info.name)
      if (info.brand) p.set('brand', info.brand)
      if (info.image_url) p.set('image', info.image_url)
    } else {
      p.set('notfound', '1')
    }
    nav(`/producto/nuevo?${p}`, { replace: true })
  }

  return (
    <div className="page">
      <PageHeader title="Escanear" />
      {status ? (
        <div className="empty">
          <div className="spinner" />
          {status}
          <button
            className="link"
            onClick={() => {
              setStatus(null)
              setKey((k) => k + 1)
            }}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <Scanner key={key} onDetected={handle} />
      )}
      <p className="muted small center">
        Si el producto ya está cargado, vas directo a sumar stock. Si es nuevo, buscamos el nombre automáticamente.
      </p>
    </div>
  )
}
