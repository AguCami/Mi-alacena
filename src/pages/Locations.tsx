import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { locationPath, locationSubtree, useStore } from '../lib/store'
import { Empty, Icon, PageHeader, ProductRow } from '../components/ui'

export default function Locations() {
  const { id } = useParams()
  const nav = useNavigate()
  const { locations, products, addLocation, renameLocation, deleteLocation } = useStore()
  const current = id ? locations.find((l) => l.id === id) : undefined
  const [newName, setNewName] = useState('')

  if (id && !current)
    return (
      <div className="page">
        <PageHeader title="Lugar" back />
        <Empty>Este lugar no existe.</Empty>
      </div>
    )

  const children = locations.filter((l) => l.parent_id === (id ?? null)).sort((a, b) => a.name.localeCompare(b.name))
  const countIn = (lid: string) => {
    const set = locationSubtree(locations, lid)
    return products.filter((p) => p.location_id && set.has(p.location_id)).length
  }
  const here = id ? products.filter((p) => p.location_id === id) : products.filter((p) => !p.location_id)

  return (
    <div className="page">
      <PageHeader
        title={current ? current.name : 'Lugares'}
        back={!!current}
        action={
          current && (
            <button
              className="icon-btn"
              aria-label="Renombrar"
              onClick={() => {
                const n = prompt('Nuevo nombre', current.name)
                if (n?.trim()) renameLocation(current.id, n.trim())
              }}
            >
              <Icon name="edit" />
            </button>
          )
        }
      />
      {current?.parent_id && <p className="muted small">{locationPath(locations, current.parent_id)} ›</p>}

      <section>
        {current && <h2>Adentro de {current.name}</h2>}
        <ul className="list">
          {children.map((l) => (
            <li key={l.id}>
              <Link to={`/ubicaciones/${l.id}`} className="lrow">
                <span className="loc-icon">📦</span>
                <div className="prow-text">
                  <div className="prow-name">{l.name}</div>
                  <div className="prow-meta">
                    <span>{countIn(l.id)} productos</span>
                    {locations.some((x) => x.parent_id === l.id) && <span>· tiene sub-lugares</span>}
                  </div>
                </div>
                <Icon name="chevron" size={18} />
              </Link>
            </li>
          ))}
        </ul>
        <form
          className="row add-row"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!newName.trim()) return
            await addLocation(newName.trim(), id ?? null)
            setNewName('')
          }}
        >
          <input
            placeholder={current ? `Ej: Estante de arriba` : 'Ej: Alacena, Heladera, Despensa…'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button className="btn btn-primary" aria-label="Agregar lugar">
            <Icon name="plus" size={18} />
          </button>
        </form>
      </section>

      {(current || here.length > 0) && (
        <section>
          <h2>{current ? `Productos en ${current.name}` : 'Productos sin lugar asignado'}</h2>
          {here.length === 0 ? (
            <p className="muted">No hay productos directamente acá.</p>
          ) : (
            <div className="list">
              {here.map((p) => (
                <ProductRow key={p.id} product={p} showLocation={false} />
              ))}
            </div>
          )}
        </section>
      )}

      {current && (
        <button
          className="btn btn-danger wide"
          onClick={async () => {
            const sub = locationSubtree(locations, current.id).size - 1
            const msg = sub
              ? `¿Borrar "${current.name}" y sus ${sub} sub-lugares? Los productos quedan sin ubicación.`
              : `¿Borrar "${current.name}"? Los productos quedan sin ubicación.`
            if (confirm(msg)) {
              await deleteLocation(current.id)
              nav(current.parent_id ? `/ubicaciones/${current.parent_id}` : '/ubicaciones', { replace: true })
            }
          }}
        >
          Borrar este lugar
        </button>
      )}
    </div>
  )
}
