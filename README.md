# Comedor CCPA — Alejandra Serafini

App de gestión del comedor escolar, tortas, pizza napolitana y eventos.
Migrada desde el artifact de Claude a un proyecto independiente (Vite + React + Supabase + Vercel), con el mismo esquema que ya usás para la gestión del complejo.

## 1. Crear la base de datos en Supabase

1. Entrá a [supabase.com](https://supabase.com) → **New project** (plan gratis está bien).
2. Una vez creado, andá a **SQL Editor** → **New query**, pegá esto y ejecutalo:

```sql
create table app_storage (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);

alter table app_storage enable row level security;

create policy "Permitir todo con anon key"
on app_storage
for all
using (true)
with check (true);
```

   (Esto crea la misma tabla `key`/`value` que ya usás en el proyecto del complejo — es normal y seguro para este caso: la `anon key` solo la tiene quien tiene el link de la app, y no es un dato sensible como para restringirlo más por ahora.)

3. Andá a **Project Settings → API** y copiá:
   - **Project URL**
   - **anon public key**

## 2. Configurar el proyecto localmente

1. Abrí esta carpeta en tu computadora, y creá un archivo `.env` (copiando `.env.example`) con:

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

2. Instalá las dependencias y probá localmente:

```bash
npm install
npm run dev
```

   Abrí el link que te muestra (algo como `http://localhost:5173`) y probá que la app cargue bien.

## 3. Subir a GitHub

```bash
git init
git add .
git commit -m "Primera versión — Comedor CCPA"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/comedor-ccpa.git
git push -u origin main
```

(Si ya tenés el repo `gestion-complejo` en tu cuenta `juanledesma2584`, podés crear este como un repo nuevo aparte, por ejemplo `comedor-ccpa`.)

## 4. Desplegar en Vercel

1. Entrá a [vercel.com](https://vercel.com) → **Add New → Project** → elegí el repo `comedor-ccpa` que acabás de subir.
2. Vercel detecta automáticamente que es un proyecto Vite — no hace falta tocar nada de la configuración de build.
3. Antes de darle a **Deploy**, andá a **Environment Variables** y agregá las mismas dos que pusiste en tu `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. En un par de minutos te da el link público (`comedor-ccpa-xxxx.vercel.app` o similar).

## 5. Probar en el celular

Entrá al link desde el navegador del celular (Chrome), y de ahí podés "Agregar a pantalla de inicio" para que quede como un ícono más, similar a una app.

A partir de acá, el botón "Extracto" (y el de enviar el menú) van a funcionar directo, sin la limitación que tenía la vista previa dentro del chat de Claude.

## Notas

- Todos los datos (alumnos, menú por semana, cargos, pagos, tortas, eventos) se guardan en la tabla `app_storage` de Supabase — nada queda en el navegador ni se pierde al cerrar la app.
- Si en algún momento querés migrar los datos que ya cargaste durante las pruebas en el chat de Claude, avisame: se puede exportar e importar a mano si hace falta.
