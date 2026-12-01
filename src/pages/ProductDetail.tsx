import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { locationPath, stockOf, useStore } from '../lib/store'
import { formatDate, formatQty, relativeLabel, statusFor } from '../lib/dates'
import { Icon, PageHeader, StatusDot } from '../components/ui'
import { ExpiryFromPhoto } from '../components/PhotoInputs'
import { PriceInputs, PriceSection } from '../components/Prices'
import type { Lot } from '../lib/types'

export default function ProductDetail() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const store = useStore()
  const { products, lots, locations, shopping, adjustStock, addLot, addShoppingItem, addPrice } = store
  const p = products.find((x) => x.id === id)
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [qty, setQty] = useState('1')
  const [exp, setExp] = useState('')
  const [price, setPrice] = useState('')
  const [shop, setShop] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  if (!p)
    return (
      <div className="page">
        <PageHeader title="Producto" back />
        <p className="muted">{store.loading ? 'Cargando…' : 'Este producto no existe.'}</p>
      </div>
    )

  const pLots = lots
    .filter((l) => l.product_id === p.id)
    .sort((a, b) => (a.expires_on ?? '9999').localeCompare(b.expires_on ?? '9999'))
  const total = stockOf(lots, p.id)
  const inList = shopping.some((s) => s.product_id === p.id && !s.checked)

  const flash = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 2000)
  }

  return (
    <div className="page">
      <PageHeader
        title=""
        back
        action={
          <Link to={`/producto/${p.id}/editar`} className="icon-btn" aria-label="Editar">
            <Icon name="edit" />
          </Link>
        }
      />
      <div className="detail-head">
        {p.image_url ? <img className="hero-img" src={p.image_url} alt="" /> : null}
        <h1>{p.name}</h1>
        <p className="muted">{[p.brand, p.category].filter(Boolean).join(' · ')}</p>
        <Link to={p.location_id ? `/ubicaciones/${p.location_id}` : `/producto/${p.id}/editar`} className="loc-pill">
          📍 {p.location_id ? locationPath(locations, p.location_id) : 'Asignar ubicación'}
        </Link>
      </div>

      <div className="big-stepper card">
        <button className="step big" disabled={total <= 0} onClick={() => adjustStock(p.id, -1)} aria-label="Quitar 1">
          <Icon name="minus" />
        </button>
        <div className="big-qty">
          <strong>{formatQty(total)}</strong>
          <span>{p.unit} en total</span>
          {p.min_stock > 0 && <small className={total < p.min_stock ? 'warn' : 'muted'}>mínimo {formatQty(p.min_stock)}</small>}
        </div>
        <button className="step big" onClick={() => adjustStock(p.id, 1)} aria-label="Agregar 1">
          <Icon name="plus" />
        </button>
      </div>
      <p className="muted small center">Al restar, se descuenta primero lo que vence antes.</p>

      <section>
        <div className="section-head">
          <h2>Lotes y vencimientos</h2>
          {!adding && (
            <button className="btn btn-sm" onClick={() => setAdding(true)}>
              + Agregar
            </button>
          )}
        </div>

        {adding && (
          <form
            className="card form"
            onSubmit={async (e) => {
              e.preventDefault()
              const n = Number(qty)
              if (!n || n <= 0) return
              await addLot(p.id, n, exp || null)
              if (Number(price) > 0) await addPrice(p.id, Number(price), shop)
              setAdding(false)
              setQty('1')
              setExp('')
              setPrice('')
              setShop('')
              flash(`Agregado: ${formatQty(n)} ${p.unit}`)
            }}
          >
            <div className="row">
              <label>
                Cantidad
                <input autoFocus type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
              </label>
              <label className="grow">
                Vence
                <input type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
              </label>
            </div>
            <ExpiryFromPhoto onDate={setExp} />
            <PriceInputs price={price} setPrice={setPrice} store={shop} setStore={setShop} />
            <div className="row">
              <button type="button" className="btn grow" onClick={() => setAdding(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary grow">Agregar</button>
            </div>
          </form>
        )}

        {pLots.length === 0 ? (
          <p className="muted">Sin stock.</p>
        ) : (
          <ul className="list">
            {pLots.map((l) => (
              <LotRow key={l.id} lot={l} unit={p.unit} />
            ))}
          </ul>
        )}
      </section>

      <PriceSection productId={p.id} unit={p.unit} />

      <button
        className="btn wide"
        disabled={inList}
        onClick={async () => {
          await addShoppingItem(p.name, Math.max(1, p.min_stock - total) || 1, p.id)
          flash('Agregado a la lista de compras')
        }}
      >
        <Icon name="cart" size={18} /> {inList ? 'Ya está en la lista de compras' : 'Agregar a la lista de compras'}
      </button>

      {p.notes && <p className="card notes">{p.notes}</p>}
      {p.barcode && <p className="muted small center">Código: {p.barcode}</p>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function LotRow({ lot, unit }: { lot: Lot; unit: string }) {
  const { updateLot, deleteLot } = useStore()
  const [editing, setEditing] = useState(false)
  const [qty, setQty] = useState(String(lot.quantity))
  const [exp, setExp] = useState(lot.expires_on ?? '')
  const st = statusFor(lot.expires_on)

  if (editing)
    return (
      <li className="card form">
        <div className="row">
          <label>
            Cantidad
            <input type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
          <label className="grow">
            Vence
            <input type="date" value={exp} onChange={(e) => setExp(e.target.value)} />
          </label>
        </div>
        <div className="row">
          <button className="btn btn-danger" onClick={() => deleteLot(lot.id)} aria-label="Borrar lote">
            <Icon name="trash" size={18} />
          </button>
          <button className="btn grow" onClick={() => setEditing(false)}>
            Cancelar
          </button>
          <button
            className="btn btn-primary grow"
            onClick={async () => {
              const n = Number(qty)
              if (n <= 0) await deleteLot(lot.id)
              else await updateLot(lot.id, { quantity: n, expires_on: exp || null })
              setEditing(false)
            }}
          >
            Guardar
          </button>
        </div>
      </li>
    )

  return (
    <li>
      <button className="lrow lot" onClick={() => setEditing(true)}>
        <StatusDot status={st} />
        <div className="prow-text">
          <div className="prow-name">
            {formatQty(lot.quantity)} {unit}
          </div>
          <div className="prow-meta">
            {lot.expires_on ? (
              <span className={`exp exp-${st}`}>
                {formatDate(lot.expires_on)} · {relativeLabel(lot.expires_on)}
              </span>
            ) : (
              <span>Sin fecha de vencimiento</span>
            )}
          </div>
        </div>
        <Icon name="edit" size={16} />
      </button>
    </li>
  )
}
