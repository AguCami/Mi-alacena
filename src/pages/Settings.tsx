import { useState } from 'react'
import { useStore } from '../lib/store'
import { clearConfig, isConfigFromBuild, sb } from '../lib/supabase'
import { PageHeader } from '../components/ui'
import { ProfileForm } from '../components/Avatar'

export default function Settings() {
  const { household, session, products, lots, locations, shopping, reloadHousehold, profile, profilesMissing, saveProfile } = useStore()
  const [copied, setCopied] = useState(false)
  const [checking, setChecking] = useState(false)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)

  function exportJSON() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), household, locations, products, lots, shopping }, null, 2)], {
      type: 'application/json',
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `mi-alacena-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="page">
      <PageHeader title="Ajustes" back />

      {!profilesMissing && (
        <section className="card form">
          <h2>Tu perfil</h2>
          <ProfileForm
            key={profile?.user_id ?? 'nuevo'}
            initialName={profile?.display_name ?? ''}
            initialAvatar={profile?.avatar ?? null}
            submitLabel="Guardar perfil"
            onSave={saveProfile}
          />
        </section>
      )}

      <section className="card form">
        <h2>Hogar</h2>
        <label>
          Nombre
          <input
            defaultValue={household?.name}
            onBlur={async (e) => {
              const v = e.target.value.trim()
              if (household && v && v !== household.name) {
                await sb().from('households').update({ name: v }).eq('id', household.id)
                reloadHousehold()
              }
            }}
          />
        </label>
        <div>
          <p className="muted small">Código para que tu pareja se una:</p>
          <div className="row">
            <span className="join-code">{household?.join_code}</span>
            <button
              className="btn"
              onClick={async () => {
                const text = `Sumate a nuestra alacena: ${location.origin}${location.pathname}\nCódigo: ${household?.join_code}`
                if (navigator.share) {
                  navigator.share({ text }).catch(() => {})
                } else {
                  await navigator.clipboard?.writeText(text)
                  setCopied(true)
                }
              }}
            >
              {copied ? '¡Copiado!' : 'Compartir'}
            </button>
          </div>
          <p className="muted small">Tu pareja crea su cuenta, elige “Unirme al hogar de mi pareja” y pone este código.</p>
        </div>
      </section>

      <section className="card form">
        <h2>Datos</h2>
        <p className="muted small">
          {products.length} productos · {locations.length} lugares
        </p>
        <button className="btn" onClick={exportJSON}>
          Descargar copia de seguridad (JSON)
        </button>
      </section>

      <section className="card form">
        <h2>Versión de la app</h2>
        <p className="version">{__APP_VERSION__}</p>
        <p className="muted small">Es la fecha y hora en que se publicó. Si te digo que hay una versión nueva y acá ves una más vieja, tocá el botón.</p>
        <button
          className="btn"
          onClick={async () => {
            setChecking(true)
            setUpdateMsg(null)
            let found = false
            try {
              found = (await (window as unknown as { checkForUpdate?: () => Promise<boolean> }).checkForUpdate?.()) ?? false
            } catch {
              /* sin conexión */
            }
            if (found) {
              setUpdateMsg('Versión nueva descargada. Recargando…')
              setTimeout(() => location.reload(), 800)
            } else {
              setUpdateMsg('Ya tenés la última versión.')
              setChecking(false)
            }
          }}
          disabled={checking}
        >
          {checking ? 'Buscando… (puede tardar unos segundos)' : 'Buscar actualización'}
        </button>
        {updateMsg && <p className="small muted">{updateMsg}</p>}
      </section>

      <section className="card form">
        <h2>Cuenta</h2>
        <p className="muted small">{session?.user.email}</p>

        <button className="btn" onClick={() => sb().auth.signOut()}>
          Cerrar sesión
        </button>
        {!isConfigFromBuild() && (
          <button
            className="link"
            onClick={() => {
              if (confirm('¿Desconectar este dispositivo del proyecto de Supabase?')) {
                clearConfig()
                sb().auth.signOut().finally(() => location.reload())
              }
            }}
          >
            Cambiar proyecto de Supabase
          </button>
        )}
      </section>
    </div>
  )
}
