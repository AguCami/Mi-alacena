import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { locationOptions, useStore, type NewProduct } from '../lib/store'
import { CATEGORIES, UNITS } from '../lib/types'
import { PageHeader } from '../components/ui'

export default function ProductForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { products, locations, addProduct, updateProduct, deleteProduct } = useStore()
  const existing = id ? products.find((p) => p.id === id) : undefined

  const [form, setForm] = useState<NewProduct>(() => ({
    name: existing?.name ?? params.get('name') ?? '',
    brand: existing?.brand ?? params.get('brand') ?? '',
    category: existing?.category ?? '',
    unit: existing?.unit ?? 'u',
    barcode: existing?.barcode ?? params.get('barcode') ?? '',
    image_url: existing?.image_url ?? params.get('image') ?? null,
    min_stock: existing?.min_stock ?? 0,
    location_id: existing?.location_id ?? null,
    notes: existing?.notes ?? '',
  }))
  const [qty, setQty] = useState('1')
  const [expires, setExpires] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (id && !existing) return <div className="page"><PageHeader title="Producto" back /><p className="muted">Cargando…</p></div>

  const upd = <K extends keyof NewProduct>(k: K, v: NewProduct[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const clean: NewProduct = {
      ...form,
      name: form.name.trim(),
      brand: form.brand?.trim() || null,
      category: form.category?.trim() || null,
      barcode: form.barcode?.trim() || null,
      notes: form.notes?.trim() || null,
      min_stock: Number(form.min_stock) || 0,
    }
    try {
      if (existing) {
        await updateProduct(existing.id, clean)
        nav(-1)
      } else {
        const p = await addProduct(clean, { quantity: Number(qty) || 0, expires_on: expires || null })
        nav(`/producto/${p.id}`, { replace: true })
      }
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <PageHeader title={existing ? 'Editar producto' : 'Nuevo producto'} back />
      <form className="form" onSubmit={submit}>
        {form.image_url && <img className="hero-img" src={form.image_url} alt="" />}
        <label>
          Nombre *
          <input required value={form.name} onChange={(e) => upd('name', e.target.value)} placeholder="Ej: Arroz largo fino" />
        </label>
        <label>
          Marca
          <input value={form.brand ?? ''} onChange={(e) => upd('brand', e.target.value)} />
        </label>
        <div className="row">
          <label className="grow">
            Categoría
            <input list="cats" value={form.category ?? ''} onChange={(e) => upd('category', e.target.value)} />
            <datalist id="cats">
              {[...new Set([...CATEGORIES, ...products.map((p) => p.category ?? '')])].filter(Boolean).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label>
            Unidad
            <select value={form.unit} onChange={(e) => upd('unit', e.target.value)}>
              {[...new Set([...UNITS, form.unit])].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          ¿Dónde se guarda?
          <select value={form.location_id ?? ''} onChange={(e) => upd('location_id', e.target.value || null)}>
            <option value="">Sin ubicación</option>
            {locationOptions(locations).map((o) => (
              <option key={o.id} value={o.id}>
                {'   '.repeat(o.depth)}
                {o.depth ? '└ ' : ''}
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {!existing && (
          <fieldset className="card">
            <legend>Stock inicial</legend>
            <div className="row">
              <label>
                Cantidad
                <input type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
              </label>
              <label className="grow">
                Vence
                <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
              </label>
            </div>
          </fieldset>
        )}

        <label>
          Stock mínimo <span className="muted small">(si baja de esto, va a la lista de compras)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={form.min_stock}
            onChange={(e) => upd('min_stock', e.target.value as unknown as number)}
          />
        </label>
        <label>
          Código de barras
          <input inputMode="numeric" value={form.barcode ?? ''} onChange={(e) => upd('barcode', e.target.value)} />
        </label>
        <label>
          Notas
          <textarea rows={2} value={form.notes ?? ''} onChange={(e) => upd('notes', e.target.value)} />
        </label>
        {err && <p className="note">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
        {existing && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              if (confirm(`¿Borrar "${existing.name}" y todo su stock?`)) {
                await deleteProduct(existing.id)
                nav('/inventario', { replace: true })
              }
            }}
          >
            Borrar producto
          </button>
        )}
      </form>
    </div>
  )
}
