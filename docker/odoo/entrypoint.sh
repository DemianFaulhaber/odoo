#!/usr/bin/env bash
# Genera odoo.conf desde variables de entorno, inicializa la base si hace falta
# y arranca Odoo.
set -euo pipefail

: "${DB_HOST:=db}" "${DB_PORT:=5432}" "${DB_USER:=odoo}" "${DB_PASSWORD:?Falta DB_PASSWORD}"
: "${ODOO_DB:=index}"
: "${ODOO_MASTER_PASSWORD:?Falta ODOO_MASTER_PASSWORD}"
: "${ODOO_WORKERS:=2}"
: "${ODOO_MODULES:=sale_extension,index_inventory,index_frontend_api}"  # módulos de Index (se instalan si faltan)
: "${ODOO_UPDATE:=}"                  # ej. "sale_extension": se actualizan al arrancar
: "${ODOO_LANG:=es_AR}"

cat > "$ODOO_RC" <<CONF
[options]
db_host = ${DB_HOST}
db_port = ${DB_PORT}
db_user = ${DB_USER}
db_password = ${DB_PASSWORD}
db_name = ${ODOO_DB}
dbfilter = ^${ODOO_DB}\$
list_db = False
admin_passwd = ${ODOO_MASTER_PASSWORD}
addons_path = /opt/odoo/addons,/opt/odoo/custom_addons
data_dir = /var/lib/odoo
sales_folder = /var/lib/odoo/sales
proxy_mode = True
workers = ${ODOO_WORKERS}
max_cron_threads = 1
limit_time_cpu = 600
limit_time_real = 1200
without_demo = all
CONF

export ODOO_LANG
odoo() { /opt/odoo/odoo-bin -c "$ODOO_RC" "$@"; }
odoo_shell() { /opt/odoo/odoo-bin shell -c "$ODOO_RC" "$@"; }

echo "Esperando a PostgreSQL en ${DB_HOST}:${DB_PORT}…"
until pg_isready -q -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER"; do sleep 1; done

export PGPASSWORD="$DB_PASSWORD"
initialized=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$ODOO_DB" -tAc \
    "SELECT 1 FROM information_schema.tables WHERE table_name = 'ir_module_module'" 2>/dev/null || true)

if [[ "$initialized" != "1" ]]; then
    echo "Base '${ODOO_DB}' vacía: inicializando (${ODOO_MODULES})…"
    # 1) base sola, para fijar país Argentina antes de instalar contabilidad
    #    (así se carga el plan de cuentas argentino con IVA 21%).
    odoo -d "$ODOO_DB" -i base --load-language="$ODOO_LANG" --stop-after-init --no-http
    odoo_shell -d "$ODOO_DB" --no-http < /opt/odoo/docker/init_db.py
    # 2) módulos de Index
    odoo -d "$ODOO_DB" -i "$ODOO_MODULES" --stop-after-init --no-http
    INIT_STAGE=post odoo_shell -d "$ODOO_DB" --no-http < /opt/odoo/docker/init_db.py
else
    # Módulos de la lista que todavía no están instalados (ej. uno nuevo después de un pull)
    wanted=$(printf "'%s'," ${ODOO_MODULES//,/ }); wanted=${wanted%,}
    missing=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$ODOO_DB" -tAc \
        "SELECT string_agg(m, ',') FROM unnest(ARRAY[${wanted}]) AS m
         WHERE m NOT IN (SELECT name FROM ir_module_module WHERE state = 'installed')")
    if [[ -n "$missing" ]]; then
        echo "Instalando módulos nuevos: ${missing}"
        odoo -d "$ODOO_DB" -i "$missing" --stop-after-init --no-http
    fi
    if [[ -n "$ODOO_UPDATE" ]]; then
        echo "Actualizando módulos: ${ODOO_UPDATE}"
        odoo -d "$ODOO_DB" -u "$ODOO_UPDATE" --stop-after-init --no-http
    fi
fi

# wkhtmltopdf baja el CSS de los reportes desde report.url: tiene que ser la
# dirección interna de Odoo, no la pública (que no existe dentro del contenedor).
psql -q -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$ODOO_DB" -c "
    INSERT INTO ir_config_parameter (key, value, create_date, write_date)
    VALUES ('report.url', 'http://localhost:8069', now(), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, write_date = now();"

exec /opt/odoo/odoo-bin -c "$ODOO_RC" "$@"
