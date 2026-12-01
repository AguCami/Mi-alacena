import { useState } from 'react'
import { Link } from 'react-router-dom'
import { stockOf, useStore } from '../lib/store'
import { formatQty } from '../lib/dates'
import { Empty, Icon, PageHeader } from '../components/ui'
import { ExpiryFromPhoto } from '../components/PhotoInputs'
import { PriceInputs } from '../components/Prices'
import type { Product } from '../lib/types'

interface Row {
  key: string
  name: string
  quantity: number
  product?: Product
  itemId?: string // ítem manual
  checked: boolean
  hint?: string
}

export default function Shopping() {
  const { products, lots, shopping, addShoppingItem, updateShoppingItem, deleteShoppingItems } = useStore()
  const [name, setName] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const linked = new Set(shopping.map((s) => s.product_id).filter(Boolean))
  const auto: Row[] = products
    .filter((p) => p.min_stock > 0 && !linked.has(p.id))
    .map((p) => ({ p, s: stockOf(lots, p.id) }))
    .filter(({ p, s }) => s < p.min_stock)
    .map(({ p, s }) => ({
      key: 'auto-' + p.id,
      name: p.name,
      quantity: Math.ceil(p.min_stock - s),
      product: p,
      checked: false,
      hint: `Tenés ${formatQty(s)}, mínimo ${formatQty(p.min_stock)}`,
    }))
  const manual: Row[] = shopping.map((s) => {
    const p = s.product_id ? products.find((x) => x.id === s.product_id) : undefined
    return {
      key: s.id,
      itemId: s.id,
      name: s.name,
      quantity: s.quantity,
      product: p,
      checked: s.checked,
      hint: p ? `Tenés ${formatQty(stockOf(lots, p.id))} ${p.unit}` : undefined,
    }
  })
  const pending = [...auto, ...manual.filter((r) => !r.checked)]
  const done = manual.filter((r) => r.checked)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    const match = products.find((p) => p.name.toLowerCase() === n.toLowerCase())
    await addShoppingItem(match?.name ?? n, 1, match?.id ?? null)
    setName('')
  }

  return (
    <div className="page">
      <PageHeader title="Compras" />
      <form className="row add-row" onSubmit={add}>
        <input list="prods" placeholder="Agregar algo a la lista…" value={name} onChange={(e) => setName(e.target.value)} />
        <datalist id="prods">
          {products.map((p) => (
            <option key={p.id} value={p.name} />
          ))}
        </datalist>
        <button className="btn btn-primary" aria-label="Agregar">
          <Icon name="plus" size={18} />
        </button>
      </form>
      <p className="muted small">
        Los productos con stock mínimo aparecen solos cuando se están acabando. Al tildarlos, cargás lo que compraste y se suma al stock.
      </p>

      {pending.length === 0 && done.length === 0 ? (
        <Empty>🛒 La lista está vacía.</Empty>
      ) : (
        <ul className="list">
          {pending.map((r) => (
            <ShopRow
              key={r.key}
              row={r}
              open={open === r.key}
              onToggle={() => {
                if (r.product) setOpen(open === r.key ? null : r.key)
                else if (r.itemId) updateShoppingItem(r.itemId, { checked: true })
              }}
              onClose={() => setOpen(null)}
            />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Comprado</h2>
            <button className="btn btn-sm" onClick={() => deleteShoppingItems(done.map((d) => d.itemId!))}>
              Limpiar
            </button>
          </div>
          <ul className="list">
            {done.map((r) => (
              <li key={r.key}>
                <button className="lrow done" onClick={() => updateShoppingItem(r.itemId!, { checked: false })}>
                  <span className="checkbox on">
                    <Icon name="check" size={14} />
                  </span>
                  <span className="prow-name">{r.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function ShopRow({ row, open, onToggle, onClose }: { row: Row; open: boolean; onToggle: () => void; onClose: () => void }) {
  const { addLot, addPrice, deleteShoppingItems, updateShoppingItem } = useStore()
  const [qty, setQty] = useState(String(row.quantity))
  const [exp, setExp] = useState('')
  const [price, setPrice] = useState('')
  const [shop, setShop] = useState('')

  return (
    <li className={open ? 'card' : ''}>
      <div className="lrow">
        <button className="checkbox" onClick={onToggle} aria-label={`Marcar ${row.name} como comprado`} />
        <div className="prow-text">
          <div className="prow-name">
            {row.product ? <Link to={`/producto/${row.product.id}`}>{row.name}</Link> : row.name}
          </div>
          <div className="prow-meta">
            {row.hint && <span>{row.hint}</span>}
            {!row.itemId && <span className="badge-low">automático</span>}
          </div>
        </div>
        <span className="qty">
          ×{formatQty(row.quantity)}
          {row.product && <small>{row.product.unit}</small>}
        </span>
        {row.itemId && (
          <button className="icon-btn sm" aria-label="Quitar de la lista" onClick={() => deleteShoppingItems([row.itemId!])}>
            <Icon name="trash" size={16} />
          </button>
        )}
      </div>
      {open && row.product && (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            const n = Number(qty)
            if (n > 0) await addLot(row.product!.id, n, exp || null)
            if (Number(price) > 0) await addPrice(row.product!.id, Number(price), shop)
            if (row.itemId) await deleteShoppingItems([row.itemId])
            onClose()
          }}
        >
          <div className="row">
            <label>
              Compré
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
            {row.itemId && (
              <button
                type="button"
                className="btn grow"
                onClick={() => {
                  updateShoppingItem(row.itemId!, { checked: true })
                  onClose()
                }}
              >
                Solo tachar
              </button>
            )}
            <button className="btn btn-primary grow">Sumar al stock</button>
          </div>
        </form>
      )}
    </li>
  )
}
