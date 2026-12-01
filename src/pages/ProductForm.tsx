import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { locationOptions, useStore, type NewProduct } from '../lib/store'
import { CATEGORIES, UNITS } from '../lib/types'
import { PageHeader } from '../components/ui'
import { ExpiryFromPhoto, PhotoButton } from '../components/PhotoInputs'
import { PriceInputs } from '../components/Prices'
import { readLines, suggestFromFront, type FrontSuggestions } from '../lib/ocr'
import { deleteProductPhoto, resizeImage, uploadProductPhoto } from '../lib/photo'
import { aiRead, lastAiError } from '../lib/ai'

export default function ProductForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { products, locations, household, addProduct, updateProduct, deleteProduct, addPrice } = useStore()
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
  const [price, setPrice] = useState('')
  const [shop, setShop] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // foto del frente
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [sugg, setSugg] = useState<FrontSuggestions | null>(null)
  const [target, setTarget] = useState<'name' | 'brand'>('name')
  const [byAi, setByAi] = useState(false)
  // campos que escribió la persona: la foto nunca los pisa
  const [edited, setEdited] = useState<Set<string>>(() => new Set())
  const notFound = params.get('notfound') === '1'

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  if (id && !existing) return <div className="page"><PageHeader title="Producto" back /><p className="muted">Cargando…</p></div>

  const upd = <K extends keyof NewProduct>(k: K, v: NewProduct[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setEdited((e) => (e.has(k) ? e : new Set(e).add(k)))
  }
  /** En un producto nuevo, lo que lee la foto reemplaza lo que vino de la base (que suele estar en inglés o incompleto). */
  const replaceable = (k: string, current: string | null | undefined) => !current?.trim() || (!existing && !edited.has(k))
  const incomplete = !existing && !photo && (notFound || !form.brand?.trim() || !form.category?.trim())

  async function onFrontPhoto(file: File) {
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
    setReading(true)
    setSugg(null)
    setByAi(false)
    // 1) IA (Gemini): entiende el paquete completo
    const ai = await aiRead('front', file)
    if (ai && (ai.name || ai.brand)) {
      const aiName = [ai.name ?? ai.brand, ai.quantity].filter(Boolean).join(' ')
      setForm((f) => ({
        ...f,
        name: aiName && replaceable('name', f.name) ? aiName : f.name,
        brand: ai.brand && replaceable('brand', f.brand) ? ai.brand : f.brand,
        category: ai.category && replaceable('category', f.category) ? ai.category : f.category,
      }))
      if (ai.expires_on) setExpires((e) => e || ai.expires_on!)
      setByAi(true)
      setReading(false)
      return
    }
    // 2) Respaldo: lectura de texto en el celular
    try {
      const lines = await readLines(await resizeImage(file, 1600, 0.9))
      const s = suggestFromFront(lines)
      setSugg(s)
      // completa solo lo que está vacío
      setForm((f) => ({
        ...f,
        name: f.name.trim() ? f.name : [s.name, s.quantity].filter(Boolean).join(' '),
        brand: f.brand?.trim() ? f.brand : s.brand,
        category: f.category?.trim() ? f.category : s.category,
      }))
    } catch {
      setSugg({ chips: [], name: null, brand: null, quantity: null, category: null })
    } finally {
      setReading(false)
    }
  }

  function useChip(text: string) {
    const cur = (target === 'name' ? form.name : form.brand) ?? ''
    upd(target, cur.trim() && !cur.includes(text) ? `${cur.trim()} ${text}` : text)
  }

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
      if (photo && household) {
        // Si la foto no se puede subir, guardamos el producto igual (sin la foto nueva)
        try {
          clean.image_url = await uploadProductPhoto(household.id, photo)
          if (existing?.image_url && existing.image_url !== clean.image_url) deleteProductPhoto(existing.image_url)
        } catch (e) {
          alert(`El producto se guarda, pero la foto no: ${(e as Error).message}`)
        }
      }
      if (existing) {
        await updateProduct(existing.id, clean)
        nav(-1)
      } else {
        const p = await addProduct(clean, { quantity: Number(qty) || 0, expires_on: expires || null })
        if (Number(price) > 0) await addPrice(p.id, Number(price), shop).catch(() => {})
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
        {incomplete && (
          <p className="note">
            {notFound ? (
              <>
                No encontramos el código <b>{form.barcode}</b> en la base de productos.{' '}
              </>
            ) : (
              'Faltan datos (marca o categoría) o vinieron en otro idioma. '
            )}
            📷 Sacale una foto al frente del paquete y lo completamos.
          </p>
        )}
        <div className="front-photo">
          {(preview || form.image_url) && <img className="hero-img" src={preview ?? form.image_url!} alt="" />}
          <PhotoButton className={`btn ${incomplete ? 'btn-primary' : ''}`} onPhoto={onFrontPhoto} disabled={reading}>
            📷 {reading ? 'Leyendo la foto…' : preview || form.image_url ? 'Cambiar foto del frente' : 'Foto del frente (completa los datos)'}
          </PhotoButton>
          {reading && <p className="muted small">Leyendo el paquete…</p>}
          {byAi && !reading && <p className="ok-text small">✨ Datos completados con IA. Revisalos antes de guardar.</p>}
          {sugg && !reading && !byAi && lastAiError && (
            <p className="small warn">La IA no respondió ({lastAiError}). Usé la lectura del celular.</p>
          )}
          {sugg && !reading && (
            sugg.chips.length ? (
              <div className="ocr-box">
                <div className="ocr-head">
                  <span className="small muted">Tocá un texto para usarlo como</span>
                  <div className="seg seg-sm">
                    <button type="button" className={target === 'name' ? 'on' : ''} onClick={() => setTarget('name')}>
                      Nombre
                    </button>
                    <button type="button" className={target === 'brand' ? 'on' : ''} onClick={() => setTarget('brand')}>
                      Marca
                    </button>
                  </div>
                </div>
                <div className="chips wrap">
                  {[...sugg.chips, ...(sugg.quantity ? [sugg.quantity] : [])].map((c) => (
                    <button type="button" key={c} className="chip" onClick={() => useChip(c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="muted small">No pude leer texto en la foto, pero queda guardada como imagen. Completá los datos a mano.</p>
            )
          )}
        </div>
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
            <ExpiryFromPhoto onDate={setExpires} />
            <PriceInputs price={price} setPrice={setPrice} store={shop} setStore={setShop} />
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
                deleteProductPhoto(existing.image_url)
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
