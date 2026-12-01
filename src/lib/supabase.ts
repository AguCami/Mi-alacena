import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const LS_KEY = 'mi-alacena:supabase'

// Proyecto de Supabase de la casa. La clave "publishable" es pública por diseño:
// los datos los protegen las reglas RLS de supabase/schema.sql.
const DEFAULT_URL = 'https://msdmggfojqsudrjhgrsu.supabase.co'
const DEFAULT_KEY = 'sb_publishable_1hWk9V6jfuP87ejI37AlzQ_Brhnz_41'

export interface SupabaseConfig {
  url: string
  key: string
}

/** Config: primero la del build (variables de entorno), si no la guardada en el dispositivo. */
export function getConfig(): SupabaseConfig | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_URL
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_KEY
  if (url && key) return { url, key }
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) {
      const c = JSON.parse(raw) as SupabaseConfig
      if (c.url && c.key) return c
    }
  } catch {
    /* sin almacenamiento */
  }
  return null
}

export function saveConfig(c: SupabaseConfig) {
  localStorage.setItem(LS_KEY, JSON.stringify(c))
}

export function clearConfig() {
  try {
    localStorage.removeItem(LS_KEY)
  } catch {
    /* nada */
  }
}

export function isConfigFromBuild() {
  return Boolean(DEFAULT_URL && DEFAULT_KEY) || Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
}

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  if (client) return client
  const c = getConfig()
  if (!c) return null
  client = createClient(c.url, c.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  return client
}

/** Para usar dentro de la app, donde ya sabemos que hay config. */
export function sb(): SupabaseClient {
  const c = getSupabase()
  if (!c) throw new Error('Supabase no configurado')
  return c
}
