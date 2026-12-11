# Index en Docker

Tres servicios (`docker-compose.yml` en la raíz del repo):

| Servicio | Qué es | Expuesto |
|---|---|---|
| `db` | PostgreSQL 16 | no |
| `odoo` | Odoo 18 + `custom_addons` (backend, JSON-RPC, PDFs) | no |
| `web` | nginx: frontend React (`/app/`: ventas, inventario, usuarios y explorador de Odoo) y proxy a Odoo para todo lo demás | `HTTP_PORT` (8080) |

```
navegador ──► web (nginx :80)
               ├── /app/…        → React (estático)
               ├── /websocket    → odoo:8072 (notificaciones en vivo)
               └── /…            → odoo:8069 (/web JSON-RPC, /report PDFs, /odoo backoffice)
```

Todo sale por el mismo origen, así que la cookie de sesión de Odoo sirve para React sin configurar CORS.

## Arranque

```bash
cp .env.example .env        # completar contraseñas
docker compose up -d --build
```

- App de ventas: http://localhost:8080/app/
- Backoffice Odoo (productos, clientes, usuarios, impuestos): http://localhost:8080/odoo
- Usuario `admin`, con la contraseña de `ODOO_ADMIN_PASSWORD`

La primera vez, `odoo` crea la base `ODOO_DB` y hace todo esto solo: configura la empresa en Argentina, instala `sale_extension` y carga el plan de cuentas `ar_ri` con IVA 21%. Tarda unos minutos. Para seguirlo: `docker compose logs -f odoo`.

## Migrar la base actual (la de `Index_DB`)

```bash
# 1. En la máquina actual: dump + filestore
pg_dump -Fc -h localhost -U <usuario> Index_DB > index.dump
#    El filestore está en <data_dir>/filestore/Index_DB
#    (por defecto ~/.local/share/Odoo/filestore/Index_DB)

# 2. En .env: ODOO_DB=Index_DB (así no hay que renombrar nada)

# 3. Restaurar la base ANTES de arrancar odoo
docker compose up -d db
docker compose cp index.dump db:/tmp/index.dump
docker compose exec db createdb -U odoo Index_DB
docker compose exec db pg_restore -U odoo -d Index_DB --no-owner /tmp/index.dump

# 4. Arrancar actualizando el módulo (corre la migración 18.0.1.1.0)
ODOO_UPDATE=sale_extension docker compose up -d --build

# 5. Copiar el filestore (adjuntos)
docker compose cp ~/.local/share/Odoo/filestore/Index_DB odoo:/var/lib/odoo/filestore/
docker compose exec -u root odoo chown -R odoo:odoo /var/lib/odoo/filestore
```

Como la base ya existe, el paso de inicialización no corre y las contraseñas de los usuarios siguen siendo las de siempre.

## Operación

```bash
# Después de un git pull que cambia módulos
ODOO_UPDATE=sale_extension docker compose up -d --build

# Backup
docker compose exec db pg_dump -Fc -U odoo index > backup-$(date +%F).dump
docker compose cp odoo:/var/lib/odoo/filestore ./filestore-backup

# Tests del módulo (en una base aparte)
docker compose exec odoo /opt/odoo/odoo-bin -c /etc/odoo/odoo.conf -d index_test \
    -i sale_extension --test-tags /sale_extension --stop-after-init --no-http
```

Los PDFs archivados (presupuestos y notas de pedido) quedan en el volumen `odoo-data`, en `/var/lib/odoo/sales`. También quedan adjuntos a cada venta.

## Detalles

- **Workers**: `ODOO_WORKERS=2` arranca en modo multiproceso. En ese modo el websocket va al puerto 8072, y nginx ya lo enruta.
- **PDFs**: la imagen trae wkhtmltopdf 0.12.6 (patched qt). Al arrancar, el entrypoint fija `report.url = http://localhost:8069`. Sin eso los PDFs salen sin estilos, porque wkhtmltopdf intentaría bajar el CSS desde la URL pública.
- **HTTPS**: poné un proxy con TLS delante de `web` (Caddy, Traefik o un nginx del host). Odoo corre con `proxy_mode` y respeta `X-Forwarded-Proto`.
- `list_db = False` y `dbfilter = ^ODOO_DB$`: el gestor de bases de Odoo no queda expuesto.

## Inventario

`ODOO_MODULES` (por defecto `sale_extension,index_inventory,index_frontend_api`) se instala en una base nueva, y en una
base existente se instalan solos los módulos de la lista que falten (por ejemplo después de un pull).
Para cargar el stock actual: en `/app/inventario` → *Importar planilla*, con los tres `.xlsx` de
`Deposito/` (vista previa primero; reimportar actualiza, no duplica).
