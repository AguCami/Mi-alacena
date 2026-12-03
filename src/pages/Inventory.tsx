import { Link, useSearchParams } from 'react-router-dom'
import { locationOptions, locationPath, locationSubtree, stockOf, useStore } from '../lib/store'
import { nextExpiring, statusFor } from '../lib/dates'
import { Empty, Icon, PageHeader, ProductRow } from '../components/ui'

const FILTERS = [
  ['all', 'Todos'],
  ['expired', 'Vencidos'],
  ['soon', 'Por vencer'],
  ['low', 'Stock bajo'],
  ['out', 'Sin stock'],
] as const

function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export default function Inventory() {
  const { products, lots, locations } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const f = params.get('f') ?? 'all'
  const cat = params.get('cat') ?? ''
  const loc = params.get('loc') ?? ''

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    setParams(p, { replace: true })
  }

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))].sort() as string[]
  const locSet = loc ? locationSubtree(locations, loc) : null
  const nq = norm(q.trim())

  const list = products.filter((p) => {
    if (nq) {
      const hay = norm([p.name, p.brand, p.category, p.barcode, locationPath(locations, p.location_id)].join(' '))
      if (!nq.split(/\s+/).every((w) => hay.includes(w))) return false
    }
    if (cat && p.category !== cat) return false
    if (locSet && !(p.location_id && locSet.has(p.location_id))) return false
    const qty = stockOf(lots, p.id)
    const st = statusFor(nextExpiring(lots.filter((l) => l.product_id === p.id))?.expires_on)
    switch (f) {
      case 'expired':
        return st === 'expired'
      case 'soon':
        return st === 'soon'
      case 'low':
        return p.min_stock > 0 && qty < p.min_stock
      case 'out':
        return qty <= 0
    }
    return true
  })

  return (
    <div className="page">
      <PageHeader
        title="Stock"
        action={
          <div className="header-actions">
            <Link to="/ubicaciones" className="icon-btn" aria-label="Lugares">
              <Icon name="pin" />
            </Link>
            <Link to="/producto/nuevo" className="icon-btn" aria-label="Nuevo producto">
              <Icon name="plus" />
            </Link>
          </div>
        }
      />
      <div className="search">
        <Icon name="search" size={18} />
        <input placeholder="Buscar por nombre, marca, lugar…" value={q} onChange={(e) => set('q', e.target.value)} />
      </div>
      <div className="chips">
        {FILTERS.map(([k, label]) => (
          <button key={k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => set('f', k === 'all' ? '' : k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="row filters">
        <select value={cat} onChange={(e) => set('cat', e.target.value)} aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={loc} onChange={(e) => set('loc', e.target.value)} aria-label="Ubicación">
          <option value="">Todos los lugares</option>
          {locationOptions(locations).map((o) => (
            <option key={o.id} value={o.id}>
              {'  '.repeat(o.depth)}
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <Empty>
          {products.length === 0 ? (
            <>
              No hay productos todavía.
              <br />
              <Link to="/escanear" className="btn btn-primary mt">
                Escanear un producto
              </Link>
            </>
          ) : (
            'No hay productos que coincidan.'
          )}
        </Empty>
      ) : (
        <div className="list">
          {list.map((p) => (
            <ProductRow key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  )
}
