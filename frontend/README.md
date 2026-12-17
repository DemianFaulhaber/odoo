# Index · Gestión (frontend React)

Frontend propio sobre el backend de Odoo 18: React 19 + TypeScript + Vite + TanStack Query + React Router.
Odoo sigue haciendo todo lo de negocio (datos, permisos, cálculos, PDFs); este proyecto solo dibuja.

- **Pantallas a medida** (`/app/ventas`, `/app/inventario`, `/app/usuarios`): las de uso diario.
- **Explorador** (`/app/odoo`): cualquier otra aplicación de Odoo instalada, con sus menús y permisos,
  en listas y formularios genéricos. Lo que no se puede mostrar (tableros, ajustes, asistentes) abre el backoffice.

Para entender cómo está armado y cómo agregar cosas, leé **[ARQUITECTURA.md](ARQUITECTURA.md)**.

## Desarrollo

Con el stack de Docker corriendo (`docker compose up -d` en la raíz):

```bash
npm install
npm run dev   # http://localhost:5173/app/
```

Los cambios en `src/` se ven al guardar. Vite reenvía a Odoo todo lo que no sea `/app` (por defecto a
`http://localhost:8080`). Contra un Odoo local sin Docker usá `ODOO_URL=http://localhost:8069 npm run dev`
y la base que corresponda en `public/config.js`.

```bash
npm run typecheck   # tipos
npm run build       # compila a dist/
```

## Backend que usa

| Módulo de Odoo        | Para qué                                                                 |
|-----------------------|--------------------------------------------------------------------------|
| `index_frontend_api`  | Explorador (acciones, listas, formularios ya interpretados) y permisos de usuario |
| `sale_extension`      | Ventas (`get_stage_rules`, campos de etapa)                              |
| `index_inventory`     | Inventario (`inventory_overview`, `inventory_import_xlsx`, …)            |

Los tres se instalan solos en Docker (`ODOO_MODULES` en `docker-compose.yml`).
