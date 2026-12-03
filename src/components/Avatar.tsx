import { useState } from 'react'

/**
 * Fotos de perfil predeterminadas: las imágenes están en public/avatars/
 * (originales en alta en assets/avatares-originales/). Las de comida son opciones extra.
 */
const img = (file: string) => `${import.meta.env.BASE_URL}avatars/${file}`

export const AVATARS: { id: string; label: string; emoji: string; bg: string; src?: string }[] = [
  { id: 'persona-1', label: 'Avatar 1', emoji: '🙂', bg: '#ffffff', src: img('persona-1.jpg') },
  { id: 'persona-2', label: 'Avatar 2', emoji: '🙂', bg: '#ffffff', src: img('persona-2.jpg') },
  { id: 'palta', label: 'Palta', emoji: '🥑', bg: '#cfe6b8' },
  { id: 'tomate', label: 'Tomate', emoji: '🍅', bg: '#f7c9bd' },
  { id: 'queso', label: 'Queso', emoji: '🧀', bg: '#f6e2a3' },
  { id: 'pan', label: 'Pan', emoji: '🥖', bg: '#ecd3b0' },
  { id: 'limon', label: 'Limón', emoji: '🍋', bg: '#f3eda0' },
  { id: 'zanahoria', label: 'Zanahoria', emoji: '🥕', bg: '#f8d0a8' },
  { id: 'mate', label: 'Mate', emoji: '🧉', bg: '#c9dfcf' },
  { id: 'cafe', label: 'Café', emoji: '☕', bg: '#dcccbf' },
]

export function avatarById(id: string | null | undefined) {
  return AVATARS.find((a) => a.id === id)
}

/** Foto de perfil redonda. Sin foto elegida: la inicial del nombre. */
export function Avatar({ avatar, name, size = 36 }: { avatar?: string | null; name?: string | null; size?: number }) {
  const a = avatarById(avatar)
  const style = { width: size, height: size, fontSize: size * 0.55 }
  if (a?.src) return <img className="avatar" src={a.src} alt="" style={style} />
  if (a)
    return (
      <span className="avatar" style={{ ...style, background: a.bg }} aria-hidden="true">
        {a.emoji}
      </span>
    )
  return (
    <span className="avatar avatar-initial" style={{ ...style, fontSize: size * 0.45 }} aria-hidden="true">
      {(name ?? '?').trim().slice(0, 1).toUpperCase() || '?'}
    </span>
  )
}

/** Formulario de perfil: nombre + elegir foto. Se usa al crear la cuenta y en Ajustes. */
export function ProfileForm({
  initialName = '',
  initialAvatar = null,
  submitLabel,
  onSave,
}: {
  initialName?: string
  initialAvatar?: string | null
  submitLabel: string
  onSave: (name: string, avatar: string | null) => Promise<void>
}) {
  const [name, setName] = useState(initialName)
  const [avatar, setAvatar] = useState<string | null>(initialAvatar ?? AVATARS[0].id)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  return (
    <form
      className="form profile-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        setBusy(true)
        setErr(null)
        try {
          await onSave(name.trim(), avatar)
          setSaved(true)
        } catch (e) {
          setErr((e as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="profile-preview">
        <Avatar avatar={avatar} name={name} size={72} />
      </div>
      <label>
        Nombre de perfil
        <input
          id="profile-name"
          required
          maxLength={30}
          placeholder="Cómo te ve tu pareja"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setSaved(false)
          }}
        />
      </label>
      <fieldset className="avatar-grid">
        <legend>Foto de perfil</legend>
        {AVATARS.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`avatar-option ${avatar === a.id ? 'on' : ''}`}
            aria-pressed={avatar === a.id}
            aria-label={a.label}
            onClick={() => {
              setAvatar(a.id)
              setSaved(false)
            }}
          >
            <Avatar avatar={a.id} size={48} />
          </button>
        ))}
      </fieldset>
      {err && <p className="note">{err}</p>}
      <button className="btn btn-primary" disabled={busy || !name.trim()}>
        {busy ? 'Guardando…' : saved ? 'Guardado ✓' : submitLabel}
      </button>
    </form>
  )
}
