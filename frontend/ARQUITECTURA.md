# Arquitectura del frontend

La idea guía es **KISS**: cada archivo hace una cosa y se entiende leyéndolo de arriba abajo.
Odoo es el backend completo; acá no se repite ninguna regla de negocio.

## Mapa de carpetas

```
src/
├── main.tsx                 arranque: React Query + sesión + estilos
├── App.tsx                  login o app, según haya sesión
├── rutas.tsx                arma las rutas a partir de los módulos visibles para el usuario
│
├── odoo/                    ÚNICA capa que habla con Odoo (nada fuera de acá hace fetch)
│   ├── rpc.ts               transporte JSON-RPC + ErrorOdoo + aviso de sesión vencida
│   ├── orm.ts               llamarMetodo, buscarYLeer, leer, crear, escribir, Comando…
│   ├── sesion.ts            iniciar/cerrar sesión, datos del usuario
│   ├── menus.ts             menús de Odoo (las apps que ve el usuario)
│   ├── vistas.ts            acciones/listas/formularios ya interpretados (index_frontend_api)
│   ├── enlaces.ts           URLs de PDFs, backoffice e íconos
│   └── configuracion.ts     nombre de la base (lo genera Docker en config.js)
│
├── sesion/                  ProveedorSesion (useSesion) y PantallaLogin
├── disposicion/             marco común: encabezado, menú, tema, salir
├── componentes/             piezas visuales SIN lógica de negocio (Campo, Dialogo, Insignia,
│                            SelectorRegistro, Pestanas, Paginador, EncabezadoPagina…)
├── hooks/                   useTema (claro/oscuro, igual que el dashboard de Index)
├── utilidades/              formatos de fecha, moneda y cantidades
├── estilos/                 base (tokens del dashboard), disposicion, componentes, modulos
│
└── modulos/                 una carpeta por sección
    ├── tipos.ts             qué es un ModuloApp
    ├── registro.ts          la lista de módulos (menú, inicio y rutas salen de acá)
    ├── inicio/              página de inicio
    ├── ventas/              api.ts · borradorVenta.ts (lógica pura) · páginas · componentes/
    ├── inventario/          api.ts · configuracion.ts · filtros.ts · columnas.tsx · páginas · componentes/
    ├── usuarios/            api.ts · páginas · componentes/ (permisos, contraseña)
    └── explorador/          listas y formularios genéricos para cualquier app de Odoo
```

Cada módulo sigue el mismo patrón:

| Archivo            | Qué tiene                                                           |
|--------------------|---------------------------------------------------------------------|
| `index.tsx`        | el `ModuloApp`: título, descripción y rutas                         |
| `api.ts`           | tipos de datos y llamadas a Odoo de ese módulo (nada de React)      |
| `*.ts` sueltos     | lógica pura (filtros, cálculos, armado de valores): fácil de probar |
| `Pagina*.tsx` / `Lista*.tsx` / `Formulario*.tsx` | páginas (estado + composición) |
| `componentes/`     | partes de las páginas de ese módulo                                 |

## Cómo se aplican los principios SOLID

- **Responsabilidad única**: `rpc.ts` solo transporta, `orm.ts` solo conoce el protocolo del ORM,
  `api.ts` de cada módulo solo sabe qué pedir, las páginas solo componen. Ej.: el formulario de venta
  delega el cálculo en `borradorVenta.ts` y la tabla de productos en `componentes/TablaLineas.tsx`.
- **Abierto/cerrado**: para sumar una sección no se toca el menú ni el router: se agrega un
  `ModuloApp` a `modulos/registro.ts` (ver abajo).
- **Sustitución / interfaces chicas**: los componentes reciben solo lo que usan (`Campo` recibe
  etiqueta + control; `Dialogo` no sabe qué muestra adentro).
- **Inversión de dependencias**: las páginas dependen de funciones de `api.ts`, no de `fetch` ni de
  URLs de Odoo. Si mañana cambia cómo se habla con Odoo, se toca `odoo/` y nada más.

## Nombres

- Todo lo nuestro está en castellano y con nombres descriptivos (`idVenta`, `cantidadesPorEstado`,
  `alGuardar`). Las props de eventos empiezan con `al…` (`alCambiar`, `alCerrar`).
- Los nombres que vienen de Odoo **no se traducen**: modelos y campos (`sale.order`, `partner_id`,
  `qty_available`) quedan tal cual, para poder buscarlos en el código Python.
- El backend (Python) sigue la convención de Odoo, en inglés.

## Recetas

### Agregar una sección nueva (ej. Compras)

1. `src/modulos/compras/api.ts`: tipos y llamadas (`buscarYLeer('purchase.order', …)`).
2. `src/modulos/compras/ListaCompras.tsx` (y lo que haga falta).
3. `src/modulos/compras/index.tsx`:
   ```tsx
   export const moduloCompras: ModuloApp = {
     ruta: 'compras',
     titulo: 'Compras',
     descripcion: 'Órdenes de compra a proveedores.',
     rutas: [{ index: true, element: <ListaCompras /> }],
   }
   ```
4. Sumarlo a `MODULOS` en `src/modulos/registro.ts`. Aparece solo en el menú, el inicio y las rutas.
   Con `soloAdministradores: true` lo ven solo quienes gestionan permisos.

### Necesito lógica nueva

Va en Python, como método del modelo en un módulo de `custom_addons/`, y se llama por nombre:
`llamarMetodo('sale.order', 'mi_metodo', [[id]], { opcion: 1 })`. Así la regla vale igual para el
frontend, el backoffice y cualquier integración.

### Mostrar algo de Odoo sin hacer pantalla

No hace falta nada: el explorador (`/app/odoo`) ya muestra cualquier app con lista y formulario.
Hacé una pantalla a medida solo cuando la genérica quede corta para el uso diario.

## Cómo funciona el explorador

1. `ir.ui.menu.load_menus` da las apps y menús que el usuario tiene permitidos.
2. Al abrir un menú, `index.frontend.load_action` devuelve el modelo, el dominio y el contexto
   **ya evaluados en Python** (el frontend no interpreta Python).
3. `list_layout` / `form_layout` leen el XML de la vista en el servidor y devuelven columnas y secciones.
   En el formulario, lo invisible o de solo lectura ya viene resuelto para ese registro.
4. Los datos se leen con `web_search_read` / `web_read` (los relacionales vienen con su nombre).
5. Los botones del encabezado llaman al método del modelo (`call_button`); si abren otra pantalla de
   Odoo (asistentes), se ofrece seguir en el backoffice.

Límites a propósito (KISS): las reglas dinámicas de Odoo (onchange) se aplican al guardar, y las
líneas (one2many/many2many) se ven pero se editan en el backoffice o en una pantalla a medida.

## Sesión y permisos

- La sesión es la cookie de Odoo: por eso el frontend se sirve en el mismo origen (nginx en Docker,
  proxy de Vite en desarrollo).
- Cada llamada al ORM lleva el contexto del usuario (idioma, zona horaria): Odoo responde en
  castellano y con su hora.
- Esconder algo en el frontend es comodidad, no seguridad: quien manda es Odoo. Si alguien no tiene
  permiso, el `AccessError` se muestra tal cual.
