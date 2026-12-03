import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from './supabase'
import type { Expense, Household, Location, Lot, Member, Price, Product, Profile, ShoppingItem } from './types'

interface Data {
  locations: Location[]
  products: Product[]
  lots: Lot[]
  shopping: ShoppingItem[]
  prices: Price[]
  /** true si falta crear la tabla de precios en Supabase */
  pricesMissing: boolean
  members: Member[]
  expenses: Expense[]
  /** true si falta crear la tabla de gastos en Supabase */
  expensesMissing: boolean
}

const EMPTY: Data = {
  locations: [], products: [], lots: [], shopping: [], prices: [], pricesMissing: false,
  members: [], expenses: [], expensesMissing: false,
}

export type NewProduct = Omit<Product, 'id' | 'household_id' | 'created_at'>

interface Store extends Data {
  session: Session | null
  authReady: boolean
  household: Household | null
  householdReady: boolean
  /** mi perfil (nombre + foto); null si todavía no lo completé */
  profile: Profile | null
  profileReady: boolean
  /** true si falta crear la tabla de perfiles en Supabase (entonces no se pide el perfil) */
  profilesMissing: boolean
  saveProfile: (name: string, avatar: string | null) => Promise<void>
  loading: boolean
  refresh: () => Promise<void>
  reloadHousehold: () => Promise<void>
  // productos
  addProduct: (p: NewProduct, lot?: { quantity: number; expires_on: string | null }) => Promise<Product>
  updateProduct: (id: string, patch: Partial<NewProduct>) => Promise<void>
  deleteProduct: (id: string) => Promise<void>
  adjustStock: (productId: string, delta: number) => Promise<void>
  // lotes
  addLot: (productId: string, quantity: number, expires_on: string | null) => Promise<void>
  updateLot: (id: string, patch: Partial<Pick<Lot, 'quantity' | 'expires_on'>>) => Promise<void>
  deleteLot: (id: string) => Promise<void>
  // ubicaciones
  addLocation: (name: string, parent_id: string | null) => Promise<void>
  renameLocation: (id: string, name: string) => Promise<void>
  deleteLocation: (id: string) => Promise<void>
  // compras
  addShoppingItem: (name: string, quantity: number, product_id?: string | null) => Promise<void>
  updateShoppingItem: (id: string, patch: Partial<Pick<ShoppingItem, 'checked' | 'quantity' | 'name'>>) => Promise<void>
  deleteShoppingItems: (ids: string[]) => Promise<void>
  // precios
  addPrice: (productId: string, price: number, store?: string | null, purchased_on?: string) => Promise<void>
  deletePrice: (id: string) => Promise<void>
  // gastos
  addExpense: (amount: number, description: string, category: string | null) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
}

const Ctx = createContext<Store | null>(null)

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [household, setHousehold] = useState<Household | null>(null)
  const [householdReady, setHouseholdReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileReady, setProfileReady] = useState(false)
  const [profilesMissing, setProfilesMissing] = useState(false)
  const [data, setData] = useState<Data>(EMPTY)
  const [loading, setLoading] = useState(false)
  const hid = household?.id

  // ---- sesión ----
  useEffect(() => {
    const client = sb()
    client.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: sub } = client.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // ---- hogar ----
  const userId = session?.user.id
  const reloadHousehold = useCallback(async () => {
    if (!userId) {
      setHousehold(null)
      setHouseholdReady(true)
      return
    }
    setHouseholdReady(false)
    const res = await sb()
      .from('household_members')
      .select('households(id, name, join_code)')
      .eq('user_id', userId)
      .limit(1)
    const row = res.data?.[0] as unknown as { households: Household } | undefined
    setHousehold(row?.households ?? null)
    setHouseholdReady(true)
  }, [userId])

  useEffect(() => {
    if (authReady) reloadHousehold()
  }, [authReady, reloadHousehold])

  // ---- mi perfil ----
  const reloadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setProfileReady(true)
      return
    }
    const res = await sb().from('profiles').select('user_id, display_name, avatar').eq('user_id', userId).maybeSingle()
    setProfilesMissing(Boolean(res.error))
    setProfile(res.error ? null : ((res.data as Profile | null) ?? null))
    setProfileReady(true)
  }, [userId])

  useEffect(() => {
    if (!authReady) return
    setProfileReady(false)
    reloadProfile()
  }, [authReady, reloadProfile])

  // ---- datos ----
  const refresh = useCallback(async () => {
    if (!hid) {
      setData(EMPTY)
      return
    }
    const c = sb()
    const [locations, products, lots, shopping, prices, members, expenses, profiles] = await Promise.all([
      c.from('locations').select('*').eq('household_id', hid).order('name'),
      c.from('products').select('*').eq('household_id', hid).order('name'),
      c.from('lots').select('*').eq('household_id', hid),
      c.from('shopping_items').select('*').eq('household_id', hid).order('created_at'),
      c.from('prices').select('*').eq('household_id', hid).order('purchased_on').order('created_at'),
      c.from('household_members').select('user_id').eq('household_id', hid),
      c.from('expenses').select('*').eq('household_id', hid).order('spent_at'),
      c.from('profiles').select('user_id, display_name, avatar'),
    ])
    const profById = new Map(((profiles.data ?? []) as Profile[]).map((p) => [p.user_id, p]))
    setData({
      locations: check(locations) ?? [],
      products: (check(products) ?? []).map((p: Product) => ({ ...p, min_stock: Number(p.min_stock) })),
      lots: (check(lots) ?? []).map((l: Lot) => ({
        ...l,
        quantity: Number(l.quantity),
        expires_on: l.expires_on ? l.expires_on.slice(0, 10) : null,
      })),
      shopping: (check(shopping) ?? []).map((s: ShoppingItem) => ({ ...s, quantity: Number(s.quantity) })),
      // los precios no bloquean la app si la tabla todavía no existe
      prices: prices.error
        ? []
        : (prices.data ?? []).map((p: Price) => ({ ...p, price: Number(p.price), purchased_on: p.purchased_on.slice(0, 10) })),
      pricesMissing: Boolean(prices.error),
      members: members.error
        ? []
        : (members.data ?? []).map((m: { user_id: string }): Member => ({
            user_id: m.user_id,
            display_name: profById.get(m.user_id)?.display_name ?? null,
            avatar: profById.get(m.user_id)?.avatar ?? null,
          })),
      expenses: expenses.error ? [] : (expenses.data ?? []).map((e: Expense) => ({ ...e, amount: Number(e.amount) })),
      expensesMissing: Boolean(expenses.error),
    })
  }, [hid])

  useEffect(() => {
    if (!hid) return
    setLoading(true)
    refresh().finally(() => setLoading(false))
  }, [hid, refresh])

  // ---- tiempo real: si tu pareja cambia algo, se actualiza solo ----
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!hid) return
    const c = sb()
    const schedule = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => refresh(), 400)
    }
    const ch = c.channel(`hogar-${hid}`)
    for (const table of ['locations', 'products', 'lots', 'shopping_items', 'prices', 'expenses', 'household_members']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `household_id=eq.${hid}` }, schedule)
    }
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, schedule)
    ch.subscribe()
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      c.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [hid, refresh])

  // ---- acciones ----
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      await fn()
      await refresh()
    },
    [refresh],
  )

  const store = useMemo<Store>(() => {
    const c = () => sb()
    const need = () => {
      if (!hid) throw new Error('Sin hogar')
      return hid
    }
    return {
      ...data,
      session,
      authReady,
      household,
      householdReady,
      profile,
      profileReady,
      profilesMissing,
      async saveProfile(name, avatar) {
        if (!userId) throw new Error('Sin sesión')
        check(
          await c()
            .from('profiles')
            .upsert({ user_id: userId, display_name: name, avatar, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }),
        )
        await reloadProfile()
        if (hid) await refresh()
      },
      loading,
      refresh,
      reloadHousehold,

      async addProduct(p, lot) {
        const h = need()
        const created = check(await c().from('products').insert({ ...p, household_id: h }).select().single()) as Product
        if (lot && lot.quantity > 0) {
          check(
            await c()
              .from('lots')
              .insert({ household_id: h, product_id: created.id, quantity: lot.quantity, expires_on: lot.expires_on }),
          )
        }
        await refresh()
        return created
      },
      updateProduct: (id, patch) => run(async () => check(await c().from('products').update(patch).eq('id', id))),
      deleteProduct: (id) => run(async () => check(await c().from('products').delete().eq('id', id))),

      adjustStock: (productId, delta) =>
        run(async () => {
          const h = need()
          const lots = data.lots.filter((l) => l.product_id === productId)
          if (delta > 0) {
            // suma al lote sin vencimiento; si no hay, al que vence más tarde
            const target =
              lots.find((l) => !l.expires_on) ??
              [...lots].sort((a, b) => (b.expires_on ?? '').localeCompare(a.expires_on ?? ''))[0]
            if (target) {
              check(await c().from('lots').update({ quantity: target.quantity + delta }).eq('id', target.id))
            } else {
              check(await c().from('lots').insert({ household_id: h, product_id: productId, quantity: delta }))
            }
            return
          }
          // consumir: primero lo que vence antes (los sin fecha al final)
          let remaining = -delta
          const ordered = [...lots]
            .filter((l) => l.quantity > 0)
            .sort((a, b) => (a.expires_on ?? '9999').localeCompare(b.expires_on ?? '9999'))
          for (const l of ordered) {
            if (remaining <= 0) break
            const take = Math.min(l.quantity, remaining)
            remaining -= take
            const left = +(l.quantity - take).toFixed(3)
            if (left <= 0) check(await c().from('lots').delete().eq('id', l.id))
            else check(await c().from('lots').update({ quantity: left }).eq('id', l.id))
          }
        }),

      addLot: (productId, quantity, expires_on) =>
        run(async () => {
          const h = need()
          // si ya hay un lote con la misma fecha, se suma
          const same = data.lots.find((l) => l.product_id === productId && l.expires_on === expires_on)
          if (same) check(await c().from('lots').update({ quantity: same.quantity + quantity }).eq('id', same.id))
          else check(await c().from('lots').insert({ household_id: h, product_id: productId, quantity, expires_on }))
        }),
      updateLot: (id, patch) => run(async () => check(await c().from('lots').update(patch).eq('id', id))),
      deleteLot: (id) => run(async () => check(await c().from('lots').delete().eq('id', id))),

      addLocation: (name, parent_id) =>
        run(async () => check(await c().from('locations').insert({ household_id: need(), name, parent_id }))),
      renameLocation: (id, name) => run(async () => check(await c().from('locations').update({ name }).eq('id', id))),
      deleteLocation: (id) => run(async () => check(await c().from('locations').delete().eq('id', id))),

      addShoppingItem: (name, quantity, product_id = null) =>
        run(async () =>
          check(await c().from('shopping_items').insert({ household_id: need(), name, quantity, product_id })),
        ),
      updateShoppingItem: (id, patch) =>
        run(async () => check(await c().from('shopping_items').update(patch).eq('id', id))),
      addPrice: (productId, price, store = null, purchased_on) =>
        run(async () => {
          const row: Record<string, unknown> = { household_id: need(), product_id: productId, price, store: store?.trim() || null }
          if (purchased_on) row.purchased_on = purchased_on
          check(await c().from('prices').insert(row))
        }),
      deletePrice: (id) => run(async () => check(await c().from('prices').delete().eq('id', id))),

      addExpense: (amount, description, category) =>
        run(async () =>
          check(await c().from('expenses').insert({ household_id: need(), amount, description, category })),
        ),
      deleteExpense: (id) => run(async () => check(await c().from('expenses').delete().eq('id', id))),

      deleteShoppingItems: (ids) =>
        run(async () => {
          if (ids.length) check(await c().from('shopping_items').delete().in('id', ids))
        }),
    }
  }, [data, session, authReady, household, householdReady, profile, profileReady, profilesMissing, reloadProfile, userId, loading, refresh, reloadHousehold, run, hid])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fuera de StoreProvider')
  return s
}

// ---------- helpers derivados ----------

export function stockOf(lots: Lot[], productId: string): number {
  return +lots
    .filter((l) => l.product_id === productId)
    .reduce((acc, l) => acc + l.quantity, 0)
    .toFixed(3)
}

/** "Cocina › Alacena › Estante 2" */
export function locationPath(locations: Location[], id: string | null | undefined): string {
  if (!id) return ''
  const byId = new Map(locations.map((l) => [l.id, l]))
  const parts: string[] = []
  let cur = byId.get(id)
  let guard = 0
  while (cur && guard++ < 20) {
    parts.unshift(cur.name)
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return parts.join(' › ')
}

/** IDs de una ubicación y todas sus sub-ubicaciones. */
export function locationSubtree(locations: Location[], id: string): Set<string> {
  const out = new Set([id])
  let added = true
  while (added) {
    added = false
    for (const l of locations) {
      if (l.parent_id && out.has(l.parent_id) && !out.has(l.id)) {
        out.add(l.id)
        added = true
      }
    }
  }
  return out
}

/** Ubicaciones ordenadas como árbol, con profundidad (para selects). */
export function locationOptions(locations: Location[]): { id: string; label: string; depth: number }[] {
  const out: { id: string; label: string; depth: number }[] = []
  const walk = (parent: string | null, depth: number) => {
    locations
      .filter((l) => l.parent_id === parent)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((l) => {
        out.push({ id: l.id, label: l.name, depth })
        walk(l.id, depth + 1)
      })
  }
  walk(null, 0)
  return out
}
