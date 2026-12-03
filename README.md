# 🥫 Mi Alacena

Web app (PWA, pensada para el celular) para llevar el **stock** de la alacena, los **vencimientos** y **dónde está guardada** cada cosa. Se comparte entre las personas de la casa y se sincroniza en tiempo real.

## Qué hace

- **Stock** con botones rápidos `+1 / −1`. Al restar, se descuenta primero lo que vence antes.
- **Vencimientos por lote**: el mismo producto puede tener varias fechas. Semáforo 🔴 vencido · 🟠 vence en 7 días o menos · 🟢 en fecha.
- **Inicio** con "Usar primero": lo vencido y lo que vence esta semana, más lo de los próximos 30 días.
- **Lugares en niveles** (`Alacena › Estante 2`, `Heladera › Freezer`…), con todo lo que hay en cada uno.
- **Escáner de código de barras** con la cámara. Si el producto ya está cargado, vas directo a sumar stock. Si es nuevo, el nombre, la marca y la foto se completan solos desde [Open Food Facts](https://world.openfoodfacts.org).
- **Foto del frente**: si el código no está en la base (o no tiene código), sacás una foto del paquete y la app lee el texto y propone nombre, marca, tamaño y categoría. Lo que detectó aparece como botones para corregir con un toque. La foto queda como imagen del producto.
- **Fecha de vencimiento desde una foto**: 📷 junto al campo "Vence" lee la fecha impresa (`VTO 15/08/27`, `31 DIC 2027`, `08/2028`…).
  - Si configurás la **IA de Google (Gemini, nivel gratuito)**, la foto la interpreta la IA, que entiende el paquete completo. Si no está configurada, o falla, se usa la lectura de texto en el propio celular (Tesseract), que también es gratis.
- **Lista de compras**: los productos con *stock mínimo* aparecen solos cuando se están acabando. Al tildarlos, cargás cuánto compraste y la fecha, y se suma al stock.
- **Precios**: al registrar una compra cargás el precio por unidad y el comercio (opcional). En cada producto ves el último precio, cuánto subió y un gráfico de la evolución.
- **Perfil**: al crear la cuenta cada uno elige su nombre y una foto de perfil (se cambian en Ajustes).
- **Gastos** (formato chat): cada uno escribe lo que gastó (“3500 verdulería”), se ve quién lo cargó y abajo se suma el total del mes, cuánto puso cada uno y cuánto falta para quedar a mano.
- **Hogar compartido**: una persona lo crea y la otra se une con un código de 6 caracteres.
- Búsqueda por nombre, marca o lugar ("¿dónde está el arroz?"), filtros, copia de seguridad en JSON y modo oscuro.
- Se puede **instalar** en el celular: "Agregar a pantalla de inicio".

## Puesta en marcha (una sola vez, ~10 minutos)

### 1. Crear la base de datos en Supabase (gratis)

1. Creá una cuenta en <https://supabase.com> y un **New project**. Anotá la contraseña, aunque la app no la usa.
2. Andá a **SQL Editor → New query**, pegá todo el contenido de [`supabase/aplicar-todo.sql`](supabase/aplicar-todo.sql) y tocá **Run**. Se puede volver a correr cuando haya cambios: no duplica ni borra datos. ([`supabase/schema.sql`](supabase/schema.sql) es la misma estructura, comentada.)
3. En **Authentication → Sign In / Providers → Email**, desactivá **Confirm email**. Así pueden entrar directo sin confirmar el mail.
   - Si preferís dejarlo activado, en **Authentication → URL Configuration** poné como *Site URL* la dirección de la app (ver el paso 2).
4. En **Project Settings → API** copiá el **Project URL** y la clave **anon / publishable**. Esa clave es pública por diseño: los datos están protegidos por las reglas de seguridad (RLS) del esquema.

### 1b. (Opcional) IA gratis de Google para leer las fotos

1. Creá una clave gratis en <https://aistudio.google.com/apikey> (**Create API key**).
2. En Supabase: **Edge Functions → Deploy a new function → Via Editor**. Nombre: `leer-producto` (si quedó con otro nombre, por ejemplo `clever-service`, agregalo en `FUNCTION_NAMES` de `src/lib/ai.ts`). Pegá el contenido de [`supabase/functions/leer-producto/index.ts`](supabase/functions/leer-producto/index.ts) y tocá **Deploy**.
3. En **Edge Functions → Secrets**, agregá `GEMINI_API_KEY` con tu clave.
   - Opcional: `GEMINI_MODEL` para elegir otro modelo. Por defecto es `gemini-flash-latest` y, si se agota el cupo, prueba `gemini-flash-lite-latest`.

### 2. Publicar la app

La app se publica sola en GitHub Pages con cada push a `main`:

1. En el repo: **Settings → Pages → Source: GitHub Actions**.
2. (Opcional, recomendado) En **Settings → Secrets and variables → Actions → Variables** creá:
   - `VITE_SUPABASE_URL` = el Project URL
   - `VITE_SUPABASE_ANON_KEY` = la clave pública

   Así la app ya viene conectada. Si no las cargás, la app te pide esos dos datos la primera vez que la abrís en cada dispositivo.
3. Queda en `https://agucami.github.io/Mi-alacena/`.

### 3. Empezar a usarla

1. Vos: **Crear cuenta → Crear hogar**.
2. En **Ajustes** (⚙️ en Inicio) aparece el **código del hogar**. Compartilo con tu pareja.
3. Tu pareja: **Crear cuenta → Unirme al hogar de mi pareja** y pone el código.
4. En el celular, desde el navegador: **Compartir → Agregar a pantalla de inicio** (iPhone) o **⋮ → Instalar app** (Android).

## Desarrollo

```bash
cp .env.example .env.local   # completar con los datos de Supabase
npm install
npm run dev
```

Stack: React + TypeScript + Vite, PWA (vite-plugin-pwa), Supabase (Postgres + Auth + Realtime) y ZXing / BarcodeDetector para el escáner.

```
src/
  lib/        supabase.ts (conexión), store.tsx (datos + acciones + tiempo real), dates.ts, openfoodfacts.ts
  components/ Scanner.tsx, ui.tsx
  pages/      Home, Inventory, ProductDetail, ProductForm, Scan, Locations, Shopping, Settings, Onboarding
supabase/schema.sql   tablas, seguridad (RLS) y funciones para crear o unirse a un hogar
```
