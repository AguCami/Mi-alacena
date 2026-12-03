import { lazy, Suspense } from 'react'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { getSupabase } from './lib/supabase'
import { StoreProvider, useStore } from './lib/store'
import { HouseholdSetup, Login, ProfileSetup, SetupConfig } from './pages/Onboarding'
import Home from './pages/Home'
import Inventory from './pages/Inventory'
import ProductDetail from './pages/ProductDetail'
import ProductForm from './pages/ProductForm'
import Locations from './pages/Locations'
import Shopping from './pages/Shopping'
import Settings from './pages/Settings'
import Expenses from './pages/Expenses'
import { Icon } from './components/ui'

// el lector de códigos es pesado: se carga recién al abrir Escanear
const Scan = lazy(() => import('./pages/Scan'))

export default function App() {
  if (!getSupabase()) return <SetupConfig />
  return (
    <StoreProvider>
      <Gate />
    </StoreProvider>
  )
}

function Gate() {
  const { authReady, session, householdReady, household, profile, profileReady, profilesMissing } = useStore()
  if (!authReady) return <Splash />
  if (!session) return <Login />
  if (!profileReady) return <Splash />
  if (!profile && !profilesMissing) return <ProfileSetup />
  if (!householdReady) return <Splash />
  if (!household) return <HouseholdSetup />
  return (
    <HashRouter>
      <main className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/inventario" element={<Inventory />} />
          <Route path="/producto/nuevo" element={<ProductForm />} />
          <Route path="/producto/:id" element={<ProductDetail />} />
          <Route path="/producto/:id/editar" element={<ProductForm />} />
          <Route
            path="/escanear"
            element={
              <Suspense fallback={<div className="empty"><div className="spinner" /></div>}>
                <Scan />
              </Suspense>
            }
          />
          <Route path="/ubicaciones" element={<Locations />} />
          <Route path="/ubicaciones/:id" element={<Locations />} />
          <Route path="/compras" element={<Shopping />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="/gastos" element={<Expenses />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <BottomNav />
    </HashRouter>
  )
}

function BottomNav() {
  const { products, lots, shopping } = useStore()
  const toBuy =
    shopping.filter((s) => !s.checked).length +
    products.filter((p) => {
      if (p.min_stock <= 0 || shopping.some((s) => s.product_id === p.id)) return false
      const s = lots.filter((l) => l.product_id === p.id).reduce((a, l) => a + l.quantity, 0)
      return s < p.min_stock
    }).length

  return (
    <nav className="bottom-nav">
      <NavLink to="/" end>
        <Icon name="home" />
        <span>Inicio</span>
      </NavLink>
      <NavLink to="/inventario">
        <Icon name="box" />
        <span>Stock</span>
      </NavLink>
      <NavLink to="/ubicaciones">
        <Icon name="pin" />
        <span>Lugares</span>
      </NavLink>
      <NavLink to="/escanear" className="scan-btn" aria-label="Escanear">
        <Icon name="scan" size={28} />
      </NavLink>
      <NavLink to="/compras">
        <Icon name="cart" />
        <span>Compras</span>
        {toBuy > 0 && <b className="nav-badge">{toBuy}</b>}
      </NavLink>
      <NavLink to="/gastos">
        <Icon name="wallet" />
        <span>Gastos</span>
      </NavLink>
    </nav>
  )
}

function Splash() {
  return (
    <div className="onboard">
      <div className="logo">🥫</div>
      <div className="spinner" />
    </div>
  )
}
