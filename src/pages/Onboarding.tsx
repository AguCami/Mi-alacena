import { useState } from 'react'
import { saveConfig } from '../lib/supabase'
import { sb } from '../lib/supabase'
import { useStore } from '../lib/store'
import { ProfileForm } from '../components/Avatar'

/** Paso 0: conectar con Supabase (solo si la app no se compiló con las claves). */
export function SetupConfig() {
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  return (
    <div className="onboard">
      <div className="logo">🥫</div>
      <h1>Mi Alacena</h1>
      <p className="muted">
        Para guardar los datos en la nube y compartirlos, pegá los datos de tu proyecto de Supabase (Project Settings → API).
      </p>
      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          saveConfig({ url: url.trim().replace(/\/$/, ''), key: key.trim() })
          location.reload()
        }}
      >
        <label>
          Project URL
          <input required type="url" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label>
          Clave pública (anon / publishable)
          <input required placeholder="eyJ… o sb_publishable_…" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">
          Conectar
        </button>
      </form>
    </div>
  )
}

/** Paso 1: ingresar o crear cuenta. */
export function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const auth = sb().auth
    const res =
      mode === 'login'
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
    setBusy(false)
    if (res.error) {
      setMsg(translateAuthError(res.error.message))
    } else if (mode === 'signup' && !res.data.session) {
      setMsg('¡Cuenta creada! Revisá tu mail para confirmarla y después ingresá.')
      setMode('login')
    }
  }

  return (
    <div className="onboard">
      <div className="logo">🥫</div>
      <h1>Mi Alacena</h1>
      <p className="muted">Stock, vencimientos y dónde está cada cosa.</p>
      <form className="card form" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>
            Ingresar
          </button>
          <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>
            Crear cuenta
          </button>
        </div>
        <label>
          Email
          <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input
            required
            type="password"
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {msg && <p className="note">{msg}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? '…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
        </button>
      </form>
    </div>
  )
}

function translateAuthError(m: string) {
  if (/invalid login/i.test(m)) return 'Email o contraseña incorrectos.'
  if (/not confirmed/i.test(m)) return 'Falta confirmar el email: revisá tu casilla.'
  if (/already registered/i.test(m)) return 'Ese email ya tiene cuenta. Probá ingresar.'
  if (/password/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.'
  return m
}

/** Paso 2: crear un hogar nuevo o unirse al de tu pareja con un código. */
export function HouseholdSetup() {
  const { reloadHousehold } = useStore()
  const [name, setName] = useState('Casa')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function call(fn: 'create_household' | 'join_household', args: object) {
    setBusy(true)
    setMsg(null)
    const { error } = await sb().rpc(fn, args)
    setBusy(false)
    if (error) setMsg(error.message.includes('inválido') ? 'Ese código no existe. Revisalo.' : error.message)
    else await reloadHousehold()
  }

  return (
    <div className="onboard">
      <div className="logo">🏠</div>
      <h1>Tu hogar</h1>
      <p className="muted">
        El hogar es lo que comparten. Uno de los dos lo crea y le pasa el código al otro.
      </p>
      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          call('create_household', { p_name: name })
        }}
      >
        <h2>Crear un hogar nuevo</h2>
        <label>
          Nombre
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          Crear hogar
        </button>
      </form>
      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          call('join_household', { p_code: code })
        }}
      >
        <h2>Unirme al hogar de mi pareja</h2>
        <label>
          Código de 6 caracteres
          <input
            required
            className="code-input"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </label>
        <button className="btn" disabled={busy}>
          Unirme
        </button>
      </form>
      {msg && <p className="note">{msg}</p>}
      <button className="link" onClick={() => sb().auth.signOut()}>
        Cerrar sesión
      </button>
    </div>
  )
}

/** Paso 1b: después de crear la cuenta, nombre de perfil y foto. */
export function ProfileSetup() {
  const { saveProfile, session } = useStore()
  return (
    <div className="onboard">
      <h1>Tu perfil</h1>
      <p className="muted">Elegí cómo te va a ver tu pareja en la app. Lo podés cambiar después en Ajustes.</p>
      <div className="card">
        <ProfileForm submitLabel="Continuar" onSave={saveProfile} />
      </div>
      <p className="muted small">{session?.user.email}</p>
      <button className="link" onClick={() => sb().auth.signOut()}>
        Cerrar sesión
      </button>
    </div>
  )
}
