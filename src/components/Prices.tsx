import { useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { formatDate } from '../lib/dates'
import type { Price } from '../lib/types'
import { Icon } from './ui'

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const money2 = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** $ 1.500 si es entero; $ 1.500,50 si tiene centavos */
export const formatMoney = (n: number) => (Number.isInteger(Math.round(n * 100) / 100) ? money : money2).format(n)

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function pct(from: number, to: number) {
  return ((to - from) / from) * 100
}

function Change({ from, to, label }: { from: number; to: number; label: string }) {
  const p = pct(from, to)
  const txt = Math.abs(p) < 0.05 ? 'sin cambios' : `${p > 0 ? '▲ +' : '▼ '}${p.toFixed(1).replace('.', ',')}%`
  return (
    <span className="price-change">
      <b>{txt}</b> {label}
    </span>
  )
}

/** Campos "Precio por unidad" + "Comercio" para los formularios de compra. */
export function PriceInputs({
  price,
  setPrice,
  store,
  setStore,
}: {
  price: string
  setPrice: (v: string) => void
  store: string
  setStore: (v: string) => void
}) {
  const { prices } = useStore()
  const stores = useMemo(() => [...new Set(prices.map((p) => p.store).filter(Boolean))].sort() as string[], [prices])
  return (
    <div className="row">
      <label>
        Precio c/u ($)
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="opcional"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      <label className="grow">
        Comercio
        <input list="stores" placeholder="opcional" value={store} onChange={(e) => setStore(e.target.value)} />
        <datalist id="stores">
          {stores.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
    </div>
  )
}

/** Sección "Precios" en la ficha del producto: último precio, variación, gráfico y lista. */
export function PriceSection({ productId, unit }: { productId: string; unit: string }) {
  const { prices, pricesMissing, addPrice, deletePrice } = useStore()
  const list = prices.filter((p) => p.product_id === productId)
  const [adding, setAdding] = useState(false)
  const [price, setPrice] = useState('')
  const [store, setStore] = useState('')
  const [date, setDate] = useState(todayISO())
  const [showAll, setShowAll] = useState(false)

  const last = list.at(-1)
  const prev = list.at(-2)
  const first = list[0]

  return (
    <section>
      <div className="section-head">
        <h2>Precios</h2>
        {!adding && !pricesMissing && (
          <button className="btn btn-sm" onClick={() => setAdding(true)}>
            + Precio
          </button>
        )}
      </div>

      {pricesMissing && (
        <p className="note">Para guardar precios falta crear la tabla en Supabase (ver el README, sección “Precios”).</p>
      )}

      {adding && (
        <form
          className="card form"
          onSubmit={async (e) => {
            e.preventDefault()
            const n = Number(price)
            if (!n || n <= 0) return
            await addPrice(productId, n, store, date)
            setAdding(false)
            setPrice('')
            setStore('')
            setDate(todayISO())
          }}
        >
          <PriceInputs price={price} setPrice={setPrice} store={store} setStore={setStore} />
          <label>
            Fecha
            <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="btn grow" onClick={() => setAdding(false)}>
              Cancelar
            </button>
            <button className="btn btn-primary grow">Guardar precio</button>
          </div>
        </form>
      )}

      {!last ? (
        !pricesMissing && <p className="muted">Todavía no cargaste precios. Se cargan solos al registrar una compra con precio.</p>
      ) : (
        <div className="card price-card">
          <div className="price-hero">
            <span className="muted small">Último precio · por {unit}</span>
            <strong>{formatMoney(last.price)}</strong>
            <span className="muted small">
              {formatDate(last.purchased_on)}
              {last.store ? ` · ${last.store}` : ''}
            </span>
            {prev && <Change from={prev.price} to={last.price} label="vs. la compra anterior" />}
            {first && first !== prev && first !== last && (
              <Change from={first.price} to={last.price} label={`desde el ${formatDate(first.purchased_on)}`} />
            )}
          </div>
          {list.length >= 2 && <PriceChart data={list} />}
        </div>
      )}

      {list.length > 0 && (
        <>
          <ul className="list price-table" aria-label="Historial de precios">
            {[...list]
              .reverse()
              .slice(0, showAll ? undefined : 5)
              .map((p) => (
                <li key={p.id} className="price-row">
                  <span className="price-date">{formatDate(p.purchased_on)}</span>
                  <span className="price-store">{p.store ?? '—'}</span>
                  <b>{formatMoney(p.price)}</b>
                  <button
                    className="icon-btn sm"
                    aria-label={`Borrar precio del ${formatDate(p.purchased_on)}`}
                    onClick={() => confirm(`¿Borrar el precio de ${formatMoney(p.price)} del ${formatDate(p.purchased_on)}?`) && deletePrice(p.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              ))}
          </ul>
          {list.length > 5 && (
            <button className="link" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Ver menos' : `Ver los ${list.length} precios`}
            </button>
          )}
        </>
      )}
    </section>
  )
}

// ---------- gráfico ----------

const W = 340
const H = 170
const PAD = { top: 14, right: 16, bottom: 26, left: 58 }

function niceTicks(min: number, max: number, count = 3): number[] {
  if (min === max) {
    min = min * 0.9
    max = max * 1.1
  }
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6))
  return ticks
}

const compact = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

function dayNum(d: string) {
  const [y, m, dd] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, dd) / 86400000
}

function PriceChart({ data }: { data: Price[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const { pts, ticks, y } = useMemo(() => {
    const xs = data.map((p) => dayNum(p.purchased_on))
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    const ticks = niceTicks(Math.min(...data.map((p) => p.price)), Math.max(...data.map((p) => p.price)))
    const lo = ticks[0]
    const hi = ticks.at(-1)!
    const iw = W - PAD.left - PAD.right
    const ih = H - PAD.top - PAD.bottom
    // misma fecha: repartimos los puntos para que no se encimen
    const x = (i: number) =>
      x1 === x0 ? PAD.left + (iw * i) / Math.max(1, data.length - 1) : PAD.left + ((xs[i] - x0) / (x1 - x0)) * iw
    const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo || 1)) * ih
    return { pts: data.map((p, i) => ({ x: x(i), y: y(p.price), p })), ticks, y }
  }, [data])

  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const lastPt = pts.at(-1)!
  const h = hover !== null ? pts[hover] : null

  function onMove(e: React.PointerEvent) {
    const svg = svgRef.current
    if (!svg) return
    const r = svg.getBoundingClientRect()
    const mx = ((e.clientX - r.left) / r.width) * W
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(p.x - mx) < Math.abs(pts[best].x - mx)) best = i
    })
    setHover(best)
  }

  return (
    <div className="chart-wrap">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="price-chart"
        role="img"
        aria-label={`Evolución del precio: de ${formatMoney(data[0].price)} el ${formatDate(data[0].purchased_on)} a ${formatMoney(lastPt.p.price)} el ${formatDate(lastPt.p.purchased_on)}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 8} y={y(t)} className="axis" textAnchor="end" dominantBaseline="middle">
              ${compact.format(t)}
            </text>
          </g>
        ))}
        <text x={pts[0].x} y={H - 6} className="axis" textAnchor="start">
          {formatDate(data[0].purchased_on)}
        </text>
        <text x={lastPt.x} y={H - 6} className="axis" textAnchor="end">
          {formatDate(lastPt.p.purchased_on)}
        </text>

        {h && <line x1={h.x} x2={h.x} y1={PAD.top} y2={H - PAD.bottom} className="crosshair" />}
        <path d={path} className="line" />
        {pts.map((p, i) => (
          <circle key={p.p.id} cx={p.x} cy={p.y} r={hover === i ? 6 : 4} className="dot" />
        ))}
      </svg>
      {h && (
        <div
          className="chart-tip"
          style={{ left: `${(h.x / W) * 100}%`, top: `${(h.y / H) * 100}%` }}
          data-side={h.x > W * 0.6 ? 'left' : 'right'}
        >
          <b>{formatMoney(h.p.price)}</b>
          <span>
            {formatDate(h.p.purchased_on)}
            {h.p.store ? ` · ${h.p.store}` : ''}
          </span>
        </div>
      )}
    </div>
  )
}
