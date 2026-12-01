import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { locationPath, stockOf, useStore } from '../lib/store'
import { daysUntil, formatQty, relativeLabel, statusFor } from '../lib/dates'
import { Empty, Icon, ProductThumb, StatusDot } from '../components/ui'

export default function Home() {
  const { products, lots, locations, household, loading } = useStore()
  const nav = useNavigate()
  const [q, setQ] = useState('')

  const byId = new Map(products.map((p) => [p.id, p]))
  const dated = lots
    .filter((l) => l.expires_on && l.quantity > 0 && byId.has(l.product_id))
    .sort((a, b) => a.expires_on!.localeCompare(b.expires_on!))
  const expired = dated.filter((l) => statusFor(l.expires_on) === 'expired')
  const soon = dated.filter((l) => statusFor(l.expires_on) === 'soon')
  const upcoming = dated.filter((l) => {
    const d = daysUntil(l.expires_on!)
    return d > 7 && d <= 30
  })
  const low = products.filter((p) => p.min_stock > 0 && stockOf(lots, p.id) < p.min_stock)

  const attention = [...expired, ...soon]

  return (
    <div className="page">
      <header className="home-header">
        <div>
          <p className="muted small">{household?.name}</p>
          <h1>Mi Alacena</h1>
        </div>
        <Link to="/ajustes" className="icon-btn" aria-label="Ajustes">
          <Icon name="gear" />
        </Link>
      </header>

      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault()
          nav(`/inventario?q=${encodeURIComponent(q)}`)
        }}
      >
        <Icon name="search" size={18} />
        <input placeholder="¿Dónde está…? Buscá un producto" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>

      <div className="tiles">
        <Link to="/inventario?f=expired" className="tile tile-expired">
          <strong>{expired.length}</strong>
          <span>Vencidos</span>
        </Link>
        <Link to="/inventario?f=soon" className="tile tile-soon">
          <strong>{soon.length}</strong>
          <span>Vencen en 7 días</span>
        </Link>
        <Link to="/compras" className="tile tile-low">
          <strong>{low.length}</strong>
          <span>Stock bajo</span>
        </Link>
        <Link to="/inventario" className="tile">
          <strong>{products.length}</strong>
          <span>Productos</span>
        </Link>
      </div>

      <section>
        <h2>Usar primero</h2>
        {loading && products.length === 0 ? (
          <Empty>Cargando…</Empty>
        ) : attention.length === 0 ? (
          <Empty>
            {products.length === 0 ? (
              <>
                Todavía no cargaste productos.
                <br />
                <Link to="/escanear" className="btn btn-primary mt">
                  Escanear el primero
                </Link>
              </>
            ) : (
              '🎉 Nada vencido ni por vencer esta semana.'
            )}
          </Empty>
        ) : (
          <ul className="list">
            {attention.map((l) => {
              const p = byId.get(l.product_id)!
              const st = statusFor(l.expires_on)
              return (
                <li key={l.id}>
                  <Link to={`/producto/${p.id}`} className="lrow">
                    <ProductThumb product={p} />
                    <div className="prow-text">
                      <div className="prow-name">
                        <StatusDot status={st} />
                        <span>{p.name}</span>
                      </div>
                      <div className="prow-meta">
                        <span className={`exp exp-${st}`}>{relativeLabel(l.expires_on!)}</span>
                        {p.location_id && <span>📍 {locationPath(locations, p.location_id)}</span>}
                      </div>
                    </div>
                    <span className="qty">
                      {formatQty(l.quantity)}
                      <small>{p.unit}</small>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {upcoming.length > 0 && (
        <section>
          <h2>Próximos 30 días</h2>
          <ul className="list">
            {upcoming.map((l) => {
              const p = byId.get(l.product_id)!
              return (
                <li key={l.id}>
                  <Link to={`/producto/${p.id}`} className="lrow">
                    <ProductThumb product={p} />
                    <div className="prow-text">
                      <div className="prow-name">
                        <StatusDot status="ok" />
                        <span>{p.name}</span>
                      </div>
                      <div className="prow-meta">
                        <span>{relativeLabel(l.expires_on!)}</span>
                      </div>
                    </div>
                    <span className="qty">
                      {formatQty(l.quantity)}
                      <small>{p.unit}</small>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <p className="version-foot">Versión {__APP_VERSION__}</p>
    </div>
  )
}
