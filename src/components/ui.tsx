import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useStore, stockOf, locationPath } from '../lib/store'
import { formatQty, nextExpiring, relativeLabel, statusFor, type ExpiryStatus } from '../lib/dates'
import type { Product } from '../lib/types'

const paths: Record<string, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  box: (
    <>
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7" />
      <path d="M12 11v10" />
    </>
  ),
  scan: (
    <>
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
      <path d="M7 9v6M10 9v6M13 9v6M17 9v6" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </>
  ),
  cart: (
    <>
      <path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2" />
      <circle cx="9" cy="20" r="1.3" />
      <circle cx="17" cy="20" r="1.3" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </>
  ),
  back: <path d="M15 18l-6-6 6-6" />,
  chevron: <path d="M9 18l6-6-6-6" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4z" />,
  check: <path d="M5 12l5 5L20 7" />,
  wallet: (
    <>
      <path d="M4 7a2 2 0 0 1 2-2h11v4" />
      <path d="M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2z" />
      <circle cx="16" cy="14" r="1.2" />
    </>
  ),
}

export function Icon({ name, size = 22 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

export const STATUS_LABEL: Record<ExpiryStatus, string> = {
  expired: 'Vencido',
  soon: 'Vence pronto',
  ok: 'En fecha',
  none: 'Sin vencimiento',
}

export function StatusDot({ status }: { status: ExpiryStatus }) {
  return <span className={`dot dot-${status}`} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]} />
}

export function ProductThumb({ product }: { product: Product }) {
  return product.image_url ? (
    <img className="thumb" src={product.image_url} alt="" loading="lazy" />
  ) : (
    <div className="thumb thumb-empty">{product.name.slice(0, 1).toUpperCase()}</div>
  )
}

/** Fila de producto con semáforo y botones +/−. */
export function ProductRow({ product, showLocation = true }: { product: Product; showLocation?: boolean }) {
  const { lots, locations, adjustStock } = useStore()
  const pLots = lots.filter((l) => l.product_id === product.id)
  const qty = stockOf(lots, product.id)
  const next = nextExpiring(pLots)
  const status = statusFor(next?.expires_on)
  const low = product.min_stock > 0 && qty < product.min_stock
  const loc = showLocation ? locationPath(locations, product.location_id) : ''

  return (
    <div className="prow">
      <Link to={`/producto/${product.id}`} className="prow-main">
        <ProductThumb product={product} />
        <div className="prow-text">
          <div className="prow-name">
            <StatusDot status={status} />
            <span>{product.name}</span>
          </div>
          <div className="prow-meta">
            {next?.expires_on && <span className={`exp exp-${status}`}>{relativeLabel(next.expires_on)}</span>}
            {loc && <span>📍 {loc}</span>}
            {low && <span className="badge-low">Stock bajo</span>}
          </div>
        </div>
      </Link>
      <div className="stepper">
        <button
          className="step"
          aria-label={`Quitar 1 ${product.name}`}
          disabled={qty <= 0}
          onClick={() => adjustStock(product.id, -1)}
        >
          <Icon name="minus" size={18} />
        </button>
        <span className="qty">
          {formatQty(qty)}
          <small>{product.unit}</small>
        </span>
        <button className="step" aria-label={`Agregar 1 ${product.name}`} onClick={() => adjustStock(product.id, 1)}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  )
}

export function PageHeader({ title, back, action }: { title: string; back?: boolean; action?: ReactNode }) {
  return (
    <header className="page-header">
      {back && (
        <button className="icon-btn" onClick={() => history.back()} aria-label="Volver">
          <Icon name="back" />
        </button>
      )}
      <h1>{title}</h1>
      <div className="page-header-action">{action}</div>
    </header>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
